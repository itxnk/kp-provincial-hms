import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RateLimiter } from "@/shared/rate-limit";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { cancelPendingResets, findResetUserByIdentityHash, insertResetChallenge } from "../repository/reset-repository";
import { generateResetCode, hashResetCode, hashResetDestination } from "../domain/reset-rules";
import type { ResetCodeSender, ResetPolicy } from "../domain/reset-rules";
import { normalizeCnic, staffIdentityLookupHash } from "../domain/staff-identity";
import type { StaffIdentityKeys } from "../domain/staff-identity";
import { randomUUID } from "node:crypto";

export interface RequestPasswordResetDeps {
  db: TxRunner;
  identityKeys: StaffIdentityKeys;
  policy: ResetPolicy;
  sender: ResetCodeSender;
  /** Without a limiter nothing is rate limited: production must pass one (shared store when there is more than one instance). */
  limiter?: RateLimiter;
  now?: () => Date;
}
export interface RequestPasswordResetInput {
  /** The CNIC the person signs in with (D-44). */
  cnic: string;
  /** The caller's address (or another stable client key) for the per-client limit. Server-side value, never client-supplied text. */
  clientKey?: string;
  correlationId: string;
}
/**
 * `ok: true` means only "the request was accepted": it is the SAME answer whether or not an account exists, is eligible, has an email,
 * or the code was actually sent (D-45), so the screen can say "if an account matches, a code was sent to its email".
 * INVALID_INPUT is only a shape error on the CNIC (public knowledge). RATE_LIMITED depends on the attempts for that CNIC and client,
 * never on whether the account exists.
 */
export type RequestPasswordResetResult = { ok: true } | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" };

const anonymous = (correlationId: string): RequestContext => ({ principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId });

/**
 * Staff forgot their password (D-45, PROPOSED). Finds the account by the CNIC lookup hash; only an ACTIVE account with an email and an
 * active password gets a code. The 8-digit code is stored only as a keyed hash bound to its challenge, expires, and allows a few wrong
 * tries. A new request cancels the older open one. The code goes to the email on file through the sender AFTER the transaction commits.
 * Known limit: sending only for real accounts makes response time slightly different; a queue through the outbox (M18) would remove it.
 */
export async function requestPasswordReset(deps: RequestPasswordResetDeps, input: RequestPasswordResetInput): Promise<RequestPasswordResetResult> {
  const cnic = normalizeCnic(input.cnic);
  if (!cnic) return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();
  const lookupHash = staffIdentityLookupHash(deps.identityKeys, cnic);

  if (deps.limiter) {
    const { maxRequestsPerCnic, maxRequestsPerClient, requestWindowSeconds } = deps.policy;
    const okCnic = await deps.limiter.allow(`reset:cnic:${lookupHash.toString("hex")}`, maxRequestsPerCnic, requestWindowSeconds);
    const okClient = input.clientKey ? await deps.limiter.allow(`reset:client:${input.clientKey}`, maxRequestsPerClient, requestWindowSeconds) : true;
    if (!okCnic || !okClient) {
      await deps.db.transaction(async (tx: SqlDb) => {
        await recordCommandEffects(tx, anonymous(input.correlationId), {
          audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset.request", resourceType: "GlobalUser", resourceId: null, outcome: "DENIED", reasonCode: "RATE_LIMITED" },
        });
      });
      return { ok: false, code: "RATE_LIMITED" };
    }
  }

  const toSend = await deps.db.transaction(async (tx: SqlDb) => {
    const deny = async (reasonCode: string, resourceId: string | null) => {
      if (process.env.NODE_ENV !== "production") console.log(`[DEV reset] code NOT sent: ${reasonCode}`); // dev only: say why no code was printed (reason code only)
      await recordCommandEffects(tx, anonymous(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset.request", resourceType: "GlobalUser", resourceId, outcome: "DENIED", reasonCode },
      });
      return null;
    };
    const user = await findResetUserByIdentityHash(tx, lookupHash);
    if (!user) return deny("UNKNOWN_IDENTIFIER", null);
    if (user.accountStatus !== "ACTIVE" || !user.hasActivePassword) return deny("ACCOUNT_NOT_ELIGIBLE", user.userId);
    if (!user.email) return deny("NO_EMAIL_ON_FILE", user.userId);

    const challengeId = randomUUID();
    const code = generateResetCode();
    const expiresAt = new Date(now.getTime() + deps.policy.codeValidSeconds * 1000);
    await cancelPendingResets(tx, user.userId);
    await insertResetChallenge(tx, {
      challengeId,
      userId: user.userId,
      destinationLookupHash: hashResetDestination(deps.identityKeys, user.email),
      codeHash: hashResetCode(deps.identityKeys, challengeId, code),
      expiresAt,
    });
    await recordCommandEffects(tx, anonymous(input.correlationId), {
      audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset.request", resourceType: "GlobalUser", resourceId: user.userId, outcome: "SUCCESS", changeSummary: { expiresAt: expiresAt.toISOString() } },
    });
    return { userId: user.userId, message: { email: user.email, fullName: user.fullName, code, expiresAt } };
  });

  if (toSend) {
    try {
      await deps.sender.send(toSend.message);
    } catch {
      // Same answer to the caller; the failure is only recorded (no code, no address in the record).
      await deps.db.transaction(async (tx: SqlDb) => {
        await recordCommandEffects(tx, anonymous(input.correlationId), {
          audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset.delivery", resourceType: "GlobalUser", resourceId: toSend.userId, outcome: "DENIED", reasonCode: "DELIVERY_FAILED" },
        });
      });
    }
  }
  return { ok: true };
}
