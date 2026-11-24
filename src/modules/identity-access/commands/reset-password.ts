import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RateLimiter } from "@/shared/rate-limit";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { DEV_PASSWORD_POLICY, MAX_PASSWORD_LENGTH, isAcceptablePassword } from "../domain/account-rules";
import type { PasswordPolicy } from "../domain/account-rules";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { codeMatches, hashResetCode, isResetCodeShape } from "../domain/reset-rules";
import type { ResetPolicy } from "../domain/reset-rules";
import { normalizeCnic, staffIdentityLookupHash } from "../domain/staff-identity";
import type { StaffIdentityKeys } from "../domain/staff-identity";
import { USER_PASSWORD_RESET } from "../events";
import { applyPasswordReset, cancelPendingResets, findPendingReset, findResetUserByIdentityHash, setChallengeState } from "../repository/reset-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";

export interface ResetPasswordDeps {
  db: TxRunner;
  hasher: PasswordHasher;
  identityKeys: StaffIdentityKeys;
  policy: ResetPolicy;
  passwordPolicy?: PasswordPolicy;
  /** Optional per-client limit on code guesses (on top of the per-code attempt limit). */
  limiter?: RateLimiter;
  now?: () => Date;
}
export interface ResetPasswordInput {
  cnic: string;
  code: string;
  newPassword: string;
  clientKey?: string;
  correlationId: string;
}
/** Like login (D-23): every failure after the shape checks is one answer; the real reason is only in the audit event's reasonCode. */
export type ResetPasswordResult = { ok: true; userId: string } | { ok: false; code: "INVALID_INPUT" | "RESET_FAILED" };

const FAILED = { ok: false, code: "RESET_FAILED" } as const;
const anonymous = (correlationId: string): RequestContext => ({ principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId });

// Same hashing work when there is nothing to verify, so response time does not reveal whether a code is pending.
const decoys = new WeakMap<PasswordHasher, Promise<string>>();
async function decoyHash(h: PasswordHasher, secret: string) {
  let hashed = decoys.get(h);
  if (!hashed) decoys.set(h, (hashed = h.hash(randomUUID())));
  await h.verify(await hashed, secret);
}

/**
 * The person proves they hold the code sent to their email and chooses a new password (D-45, PROPOSED). No session exists, so this is not
 * permission-gated; the CNIC plus the one-time code is the proof. Rules: an open, unexpired challenge for an ACTIVE account; at most
 * `maxAttempts` wrong codes (then the challenge is LOCKED); success marks it VERIFIED (single use), sets the new Argon2id password, clears any
 * lock, moves `sessionVersion` on (every old session ends), and writes audit + outbox (`user.password.reset`, payload: user id only) in one
 * transaction. It does NOT sign the person in, and it does NOT satisfy MFA: privileged roles still need it at the next login (D-27).
 */
export async function resetPassword(deps: ResetPasswordDeps, input: ResetPasswordInput): Promise<ResetPasswordResult> {
  const cnic = normalizeCnic(input.cnic);
  const passwordPolicy = deps.passwordPolicy ?? DEV_PASSWORD_POLICY;
  if (!cnic || !isResetCodeShape(input.code)) return { ok: false, code: "INVALID_INPUT" };
  if (typeof input.newPassword !== "string" || input.newPassword.length > MAX_PASSWORD_LENGTH || !isAcceptablePassword(input.newPassword, passwordPolicy)) {
    return { ok: false, code: "INVALID_INPUT" };
  }
  const now = (deps.now ?? (() => new Date()))();
  const lookupHash = staffIdentityLookupHash(deps.identityKeys, cnic);

  return deps.db.transaction(async (tx: SqlDb) => {
    const deny = async (reasonCode: string, resourceId: string | null) => {
      await recordCommandEffects(tx, anonymous(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset", resourceType: "GlobalUser", resourceId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };

    if (deps.limiter && input.clientKey && !(await deps.limiter.allow(`reset-verify:client:${input.clientKey}`, deps.policy.maxAttempts * 4, deps.policy.requestWindowSeconds))) {
      return deny("RATE_LIMITED", null);
    }

    const user = await findResetUserByIdentityHash(tx, lookupHash);
    if (!user) {
      await decoyHash(deps.hasher, input.newPassword);
      return deny("UNKNOWN_IDENTIFIER", null);
    }
    if (user.accountStatus !== "ACTIVE" || !user.hasActivePassword) {
      await decoyHash(deps.hasher, input.newPassword);
      return deny("ACCOUNT_NOT_ELIGIBLE", user.userId);
    }
    const challenge = await findPendingReset(tx, user.userId);
    if (!challenge) {
      await decoyHash(deps.hasher, input.newPassword);
      return deny("NO_PENDING_CHALLENGE", user.userId);
    }
    if (new Date(challenge.expiresAt) <= now) {
      await setChallengeState(tx, challenge.oneTimeCodeChallengeId, "EXPIRED", challenge.attemptCount, null);
      await decoyHash(deps.hasher, input.newPassword);
      return deny("CODE_EXPIRED", user.userId);
    }
    if (challenge.attemptCount >= deps.policy.maxAttempts) {
      await setChallengeState(tx, challenge.oneTimeCodeChallengeId, "LOCKED", challenge.attemptCount, null);
      await decoyHash(deps.hasher, input.newPassword);
      return deny("CHALLENGE_LOCKED", user.userId);
    }

    const given = hashResetCode(deps.identityKeys, challenge.oneTimeCodeChallengeId, input.code);
    if (!codeMatches(challenge.codeHash, given)) {
      const attempts = challenge.attemptCount + 1;
      await setChallengeState(tx, challenge.oneTimeCodeChallengeId, attempts >= deps.policy.maxAttempts ? "LOCKED" : "PENDING", attempts, null);
      await decoyHash(deps.hasher, input.newPassword);
      return deny("BAD_CODE", user.userId);
    }

    const passwordHash = await deps.hasher.hash(input.newPassword);
    await setChallengeState(tx, challenge.oneTimeCodeChallengeId, "VERIFIED", challenge.attemptCount, now);
    await cancelPendingResets(tx, user.userId);
    await applyPasswordReset(tx, { userId: user.userId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    const ctx: RequestContext = { principal: { kind: "USER", userId: user.userId, sessionVersion: null }, activeHospitalId: null, correlationId: input.correlationId };
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "SYSTEM", actionCode: "iam.password.reset", resourceType: "GlobalUser", resourceId: user.userId, outcome: "SUCCESS", changeSummary: { sessionsEnded: true } },
      outbox: {
        scopeType: "PROVINCE",
        aggregateType: "GlobalUser",
        aggregateId: user.userId,
        eventType: USER_PASSWORD_RESET,
        idempotencyKey: deterministicUuid(`${USER_PASSWORD_RESET}:${challenge.oneTimeCodeChallengeId}`),
        payload: { userId: user.userId },
      },
    });
    return { ok: true, userId: user.userId } as const;
  });
}
