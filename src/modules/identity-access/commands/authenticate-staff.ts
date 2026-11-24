import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { RateLimiter } from "@/shared/rate-limit";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { isInviteExpired } from "../domain/account-rules";
import type { InvitePolicy } from "../domain/account-rules";
import type { LoginPolicy } from "../domain/login-policy";
import type { PasswordHasher } from "../domain/password-hasher";
import { normalizeCnic, staffIdentityLookupHash } from "../domain/staff-identity";
import type { StaffIdentityKeys } from "../domain/staff-identity";
import { issueMfaChallengeToken } from "../domain/mfa-challenge-token";
import { findMfaFactor } from "../repository/mfa-repository";
import { findStaffCredentialByIdentityHash, markLoggedIn, setAttemptState } from "../repository/staff-auth-repository";
import type { StaffCredentialRow } from "../repository/staff-auth-repository";

export interface AuthenticateStaffDeps {
  db: TxRunner;
  hasher: PasswordHasher;
  policy: LoginPolicy;
  /**
   * How long a temporary password works (D-44). Without it a first sign-in is refused like any other failure (fail closed), so a
   * missing production setting cannot let an expired temporary password through.
   */
  invitePolicy?: InvitePolicy;
  /** Keys for the keyed CNIC lookup hash (D-44). The CNIC is the sign-in name (D-46); the raw value is never stored or queried. */
  identityKeys: StaffIdentityKeys;
  /** Optional per-client limit on sign-in attempts, on top of the per-account lockout. Production must pass one. */
  limiter?: RateLimiter;
  /** Attempts per client key inside the window. Defaults to a labelled dev placeholder, not an approved value. */
  clientLimit?: { max: number; windowSeconds: number };
  /**
   * C-8 (D-85): when given, a correct password for an account with `mfaRequired` returns MFA_REQUIRED and a short-lived challenge token (the second step is
   * `verifyStaffMfa` or the enrolment commands) instead of being refused. Without it the old rule holds: such accounts cannot sign in (D-27).
   */
  mfa?: { sessionSecret: string; challengeSeconds?: number };
  now?: () => Date;
}
export interface AuthenticateStaffInput {
  identifier: string; // staff CNIC, 13 digits with or without dashes (D-46)
  password: string;
  /** The caller's address or another server-side client key, for the per-client limit. Never client-supplied text. */
  clientKey?: string;
  correlationId: string;
}
/**
 * Callers get no reason for a failure (D-23): wrong password, unknown user, locked, suspended and MFA-required
 * accounts all look the same. The real reason is only in the audit event's reasonCode.
 *
 * PASSWORD_CHANGE_REQUIRED (D-44) is NOT a failure of the password: it is returned only when the correct temporary password
 * of a new account was given (so it reveals nothing to someone who does not already hold that password). No session is issued.
 * The caller must collect the person's own new password and call `activateStaffAccount`.
 */
export type AuthenticateStaffResult =
  | { ok: true; userId: string; sessionVersion: bigint }
  | { ok: false; code: "INVALID_INPUT" | "AUTHENTICATION_FAILED" | "PASSWORD_CHANGE_REQUIRED" }
  /** Returned only after the CORRECT password (so it reveals nothing to someone without it). No session yet: `mode` says which second step comes next. */
  | { ok: false; code: "MFA_REQUIRED"; mode: "verify" | "enrol"; challengeToken: string };

/** Technical guard against huge inputs being hashed. Not a password policy. */
const MAX_PASSWORD_LENGTH = 1024;
const FAILED = { ok: false, code: "AUTHENTICATION_FAILED" } as const;
/** DEV ONLY placeholder for the per-client sign-in limit. */
export const DEV_CLIENT_LOGIN_LIMIT = { max: 20, windowSeconds: 600 };
const CHANGE_REQUIRED = { ok: false, code: "PASSWORD_CHANGE_REQUIRED" } as const;

// Spend the same hashing time when there is nothing to verify, so response time does not reveal which emails exist.
const decoys = new WeakMap<PasswordHasher, Promise<string>>();
async function decoyVerify(h: PasswordHasher, password: string) {
  let hashed = decoys.get(h);
  if (!hashed) decoys.set(h, (hashed = h.hash(randomUUID())));
  await h.verify(await hashed, password);
}

const anonymous = (correlationId: string): RequestContext => ({
  principal: { kind: "SYSTEM", userId: null, sessionVersion: null },
  activeHospitalId: null,
  correlationId,
});

/** A new account whose temporary password has not been replaced yet (same state `activateStaffAccount` accepts). */
const isOpenTemporaryPassword = (row: StaffCredentialRow): boolean =>
  row.accountStatus === "INVITED" && row.credentialStatus === "RESET_REQUIRED" && !!row.passwordHash && !row.passwordChangedAt;

export async function authenticateStaff(deps: AuthenticateStaffDeps, input: AuthenticateStaffInput): Promise<AuthenticateStaffResult> {
  const cnic = normalizeCnic(input.identifier);
  if (!cnic || !input.password || input.password.length > MAX_PASSWORD_LENGTH) return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();
  const lookupHash = staffIdentityLookupHash(deps.identityKeys, cnic);

  // Per-client limit first: it depends only on the caller, never on whether the account exists, so it reveals nothing about accounts.
  if (deps.limiter && input.clientKey) {
    const limit = deps.clientLimit ?? DEV_CLIENT_LOGIN_LIMIT;
    if (!(await deps.limiter.allow(`login:client:${input.clientKey}`, limit.max, limit.windowSeconds))) {
      await deps.db.transaction(async (tx: SqlDb) => {
        await recordCommandEffects(tx, anonymous(input.correlationId), {
          audit: { scopeType: "SYSTEM", actionCode: "iam.staff.login", resourceType: "GlobalUser", resourceId: null, outcome: "DENIED", reasonCode: "RATE_LIMITED" },
        });
      });
      return FAILED;
    }
  }

  return deps.db.transaction(async (tx: SqlDb) => {
    const deny = async (reasonCode: string, resourceId: string | null, changeSummary?: Record<string, unknown>, result: AuthenticateStaffResult = FAILED) => {
      await recordCommandEffects(tx, anonymous(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "iam.staff.login", resourceType: "GlobalUser", resourceId, outcome: "DENIED", reasonCode, changeSummary: changeSummary ?? null },
      });
      return result;
    };

    // One wrong password: count it, and lock at the configured number (same rule for a normal password and a temporary one).
    const wrongPassword = async (row: StaffCredentialRow, lockedUntil: Date | null) => {
      // An expired lock starts a fresh count, so one wrong guess after the lock ends does not re-lock at once.
      const previous = lockedUntil !== null ? 0 : row.failedAttemptCount;
      const failedAttemptCount = previous + 1;
      const locks = failedAttemptCount >= deps.policy.maxFailedAttempts;
      const until = locks ? new Date(now.getTime() + deps.policy.lockoutSeconds * 1000) : null;
      await setAttemptState(tx, row.userCredentialId, failedAttemptCount, until);
      if (locks) {
        await recordCommandEffects(tx, anonymous(input.correlationId), {
          audit: {
            scopeType: "SYSTEM", actionCode: "iam.credential.locked", resourceType: "UserCredential", resourceId: row.userCredentialId,
            outcome: "SUCCESS", changeSummary: { failedAttemptCount, lockedUntil: until!.toISOString() },
          },
        });
      }
      return deny("BAD_CREDENTIALS", row.userId, { failedAttemptCount });
    };

    const row = await findStaffCredentialByIdentityHash(tx, lookupHash);
    if (!row) {
      await decoyVerify(deps.hasher, input.password);
      return deny("UNKNOWN_IDENTIFIER", null);
    }
    const lockedUntil = row.lockedUntil ? new Date(row.lockedUntil) : null;
    const lockActive = lockedUntil !== null && lockedUntil > now;

    // First sign-in of a new account with its temporary password (D-44).
    if (isOpenTemporaryPassword(row)) {
      if (!deps.invitePolicy || isInviteExpired(row.issuedAt, now, deps.invitePolicy)) {
        await decoyVerify(deps.hasher, input.password);
        return deny("TEMPORARY_PASSWORD_EXPIRED", row.userId);
      }
      if (lockActive) {
        await decoyVerify(deps.hasher, input.password);
        return deny("CREDENTIAL_LOCKED", row.userId);
      }
      if (!(await deps.hasher.verify(row.passwordHash!, input.password))) return wrongPassword(row, lockedUntil);
      await setAttemptState(tx, row.userCredentialId, 0, null);
      return deny("PASSWORD_CHANGE_REQUIRED", row.userId, undefined, CHANGE_REQUIRED);
    }

    if (row.accountStatus !== "ACTIVE") {
      await decoyVerify(deps.hasher, input.password);
      return deny("ACCOUNT_NOT_ACTIVE", row.userId, { accountStatus: row.accountStatus });
    }
    if (row.credentialStatus !== "ACTIVE" || !row.passwordHash) {
      await decoyVerify(deps.hasher, input.password);
      return deny("CREDENTIAL_NOT_ACTIVE", row.userId, { authStatus: row.credentialStatus });
    }
    if (lockActive) {
      await decoyVerify(deps.hasher, input.password);
      return deny("CREDENTIAL_LOCKED", row.userId);
    }

    const valid = await deps.hasher.verify(row.passwordHash, input.password);
    if (!valid) return wrongPassword(row, lockedUntil);

    // Correct password: clear the counter (even if MFA then blocks sign-in).
    await setAttemptState(tx, row.userCredentialId, 0, null);
    if (row.mfaRequired) {
      if (!deps.mfa) return deny("MFA_REQUIRED_UNAVAILABLE", row.userId); // D-27: the caller did not turn the second step on
      const factor = await findMfaFactor(tx, row.userId);
      const challengeToken = issueMfaChallengeToken({ userId: row.userId, sessionVersion: BigInt(row.sessionVersion) }, deps.mfa.sessionSecret, now, deps.mfa.challengeSeconds);
      return deny("MFA_CHALLENGE_ISSUED", row.userId, undefined, { ok: false, code: "MFA_REQUIRED", mode: factor?.status === "ACTIVE" ? "verify" : "enrol", challengeToken });
    }

    await markLoggedIn(tx, row.userId, now);
    const sessionVersion = BigInt(row.sessionVersion);
    const ctx: RequestContext = { principal: { kind: "USER", userId: row.userId, sessionVersion }, activeHospitalId: null, correlationId: input.correlationId };
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "SYSTEM", actionCode: "iam.staff.login", resourceType: "GlobalUser", resourceId: row.userId, outcome: "SUCCESS" },
    });
    return { ok: true, userId: row.userId, sessionVersion } as const;
  });
}
