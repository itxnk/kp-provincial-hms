// C-8 (D-85, PROPOSED): the second step of a staff sign-in. Three commands, all started by the challenge token that `authenticateStaff` returns
// after a correct password for an account with `mfaRequired`:
//   beginStaffMfaEnrolment    first time: makes a secret (stored encrypted, PENDING) and shows it once
//   confirmStaffMfaEnrolment  the person proves the app works with a first code: factor becomes ACTIVE, backup codes are made, sign-in completes
//   verifyStaffMfa            every later sign-in: an authenticator code or a one-time backup code, then sign-in completes
// Callers get no reason for a refusal (same stance as D-23). A wrong code counts against the same lockout as a wrong password.
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RateLimiter } from "@/shared/rate-limit";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import type { LoginPolicy } from "../domain/login-policy";
import { generateBackupCodes, normaliseBackupCode, parseMfaCodeInput } from "../domain/mfa-rules";
import { verifyMfaChallengeToken } from "../domain/mfa-challenge-token";
import { decryptMfaSecret, encryptMfaSecret, hashBackupCode, type StaffMfaKeys } from "../domain/staff-mfa-keys";
import { base32Encode, generateTotpSecret, otpauthUri, totpCodeForStep, totpStepAt, verifyTotp } from "../domain/totp";
import { USER_MFA_ENROLLED } from "../events";
import {
  activateFactor, advanceLastUsedStep, consumeBackupCode, countUnusedBackupCodes, findMfaFactor, lockMfaUser, replaceBackupCodes, upsertPendingFactor,
  type MfaUserRow,
} from "../repository/mfa-repository";
import { markLoggedIn, setAttemptState } from "../repository/staff-auth-repository";

export interface StaffMfaDeps {
  db: TxRunner;
  keys: StaffMfaKeys;
  /** The session secret: the challenge token is checked with a key derived from it. */
  sessionSecret: string;
  policy: LoginPolicy;
  limiter?: RateLimiter;
  clientLimit?: { max: number; windowSeconds: number };
  /** Name shown in the authenticator app. */
  issuer?: string;
  now?: () => Date;
}
export interface StaffMfaInput {
  challengeToken: string;
  /** The caller's address (server side), for the per-client limit. */
  clientKey?: string;
  correlationId: string;
}
export type StaffMfaFailure = { ok: false; code: "INVALID_INPUT" | "CHALLENGE_INVALID" | "AUTHENTICATION_FAILED" };

/** DEV placeholder for the per-client limit on second-step attempts. */
export const DEV_CLIENT_MFA_LIMIT = { max: 20, windowSeconds: 600 };
const FAILED: StaffMfaFailure = { ok: false, code: "AUTHENTICATION_FAILED" };
const INVALID_CHALLENGE: StaffMfaFailure = { ok: false, code: "CHALLENGE_INVALID" };

const anonymous = (correlationId: string): RequestContext => ({ principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId });

async function audit(tx: SqlDb, correlationId: string, actionCode: string, outcome: "SUCCESS" | "DENIED", reasonCode: string, userId: string | null, changeSummary?: Record<string, unknown>) {
  await recordCommandEffects(tx, anonymous(correlationId), { audit: { scopeType: "SYSTEM", actionCode, resourceType: "GlobalUser", resourceId: userId, outcome, reasonCode, changeSummary: changeSummary ?? null } });
}

/** Checks the per-client limit and the token. Returns the person's id and the token's session version, or a failure. */
async function openChallenge(deps: StaffMfaDeps, input: StaffMfaInput, now: Date): Promise<StaffMfaFailure | { userId: string; sessionVersion: bigint }> {
  if (deps.limiter && input.clientKey) {
    const limit = deps.clientLimit ?? DEV_CLIENT_MFA_LIMIT;
    if (!(await deps.limiter.allow(`mfa:client:${input.clientKey}`, limit.max, limit.windowSeconds))) {
      await deps.db.transaction((tx) => audit(tx, input.correlationId, "iam.mfa.verify", "DENIED", "RATE_LIMITED", null));
      return FAILED;
    }
  }
  const t = verifyMfaChallengeToken(input.challengeToken, deps.sessionSecret, now);
  return t.ok ? { userId: t.claims.userId, sessionVersion: t.claims.sessionVersion } : INVALID_CHALLENGE;
}

/** The person must still be ACTIVE, still need MFA, still hold the session version the token was issued for, and not be locked. */
function usable(row: MfaUserRow | undefined, sessionVersion: bigint, now: Date): row is MfaUserRow {
  if (!row || row.accountStatus !== "ACTIVE" || !row.mfaRequired || BigInt(row.sessionVersion) !== sessionVersion) return false;
  return !(row.lockedUntil && new Date(row.lockedUntil) > now);
}

/** One wrong code: counted with the SAME counter and lock as a wrong password (login policy). */
async function wrongCode(tx: SqlDb, deps: StaffMfaDeps, row: MfaUserRow, now: Date, correlationId: string, action: string, reason: string): Promise<StaffMfaFailure> {
  const lockedUntil = row.lockedUntil ? new Date(row.lockedUntil) : null;
  const failedAttemptCount = (lockedUntil !== null ? 0 : row.failedAttemptCount) + 1;
  const locks = failedAttemptCount >= deps.policy.maxFailedAttempts;
  const until = locks ? new Date(now.getTime() + deps.policy.lockoutSeconds * 1000) : null;
  await setAttemptState(tx, row.userCredentialId, failedAttemptCount, until);
  if (locks) {
    await recordCommandEffects(tx, anonymous(correlationId), {
      audit: { scopeType: "SYSTEM", actionCode: "iam.credential.locked", resourceType: "UserCredential", resourceId: row.userCredentialId, outcome: "SUCCESS", changeSummary: { failedAttemptCount, lockedUntil: until!.toISOString(), via: "MFA" } },
    });
  }
  await audit(tx, correlationId, action, "DENIED", reason, row.userId, { failedAttemptCount });
  return FAILED;
}

async function completeLogin(tx: SqlDb, row: MfaUserRow, now: Date, correlationId: string, reasonCode: string) {
  await setAttemptState(tx, row.userCredentialId, 0, null);
  await markLoggedIn(tx, row.userId, now);
  const sessionVersion = BigInt(row.sessionVersion);
  const ctx: RequestContext = { principal: { kind: "USER", userId: row.userId, sessionVersion }, activeHospitalId: null, correlationId };
  await recordCommandEffects(tx, ctx, { audit: { scopeType: "SYSTEM", actionCode: "iam.staff.login", resourceType: "GlobalUser", resourceId: row.userId, outcome: "SUCCESS", reasonCode } });
  return { userId: row.userId, sessionVersion, ctx };
}

// ---------- enrolment ----------

export type BeginEnrolmentResult = { ok: true; secret: string; otpauthUri: string } | StaffMfaFailure;
export async function beginStaffMfaEnrolment(deps: StaffMfaDeps, input: StaffMfaInput): Promise<BeginEnrolmentResult> {
  const now = (deps.now ?? (() => new Date()))();
  const opened = await openChallenge(deps, input, now);
  if ("ok" in opened) return opened;
  return deps.db.transaction(async (tx: SqlDb): Promise<BeginEnrolmentResult> => {
    const row = await lockMfaUser(tx, opened.userId);
    if (!usable(row, opened.sessionVersion, now)) return FAILED;
    const factor = await findMfaFactor(tx, row.userId);
    if (factor?.status === "ACTIVE") {
      await audit(tx, input.correlationId, "iam.mfa.enrol_started", "DENIED", "ALREADY_ENROLLED", row.userId);
      return FAILED;
    }
    const secret = generateTotpSecret();
    if (!(await upsertPendingFactor(tx, { id: randomUUID(), userId: row.userId, secretEncrypted: encryptMfaSecret(deps.keys, row.userId, secret) }))) return FAILED;
    await audit(tx, input.correlationId, "iam.mfa.enrol_started", "SUCCESS", "SECRET_ISSUED", row.userId);
    return { ok: true, secret: base32Encode(secret), otpauthUri: otpauthUri({ issuer: deps.issuer ?? "KP HMS", account: row.email ?? row.fullName, secret }) };
  });
}

export type ConfirmEnrolmentResult = { ok: true; userId: string; sessionVersion: bigint; backupCodes: string[] } | StaffMfaFailure;
export async function confirmStaffMfaEnrolment(deps: StaffMfaDeps, input: StaffMfaInput & { code: string }): Promise<ConfirmEnrolmentResult> {
  const parsed = parseMfaCodeInput(input.code);
  if (!parsed || parsed.kind !== "TOTP") return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();
  const opened = await openChallenge(deps, input, now);
  if ("ok" in opened) return opened;
  return deps.db.transaction(async (tx: SqlDb): Promise<ConfirmEnrolmentResult> => {
    const row = await lockMfaUser(tx, opened.userId);
    if (!usable(row, opened.sessionVersion, now)) return FAILED;
    const factor = await findMfaFactor(tx, row.userId);
    if (!factor || factor.status !== "PENDING") return FAILED;
    let secret: Buffer;
    try {
      secret = decryptMfaSecret(deps.keys, row.userId, factor.secretEncrypted);
    } catch {
      await audit(tx, input.correlationId, "iam.mfa.enrol_confirm", "DENIED", "SECRET_UNREADABLE", row.userId);
      return FAILED;
    }
    const check = verifyTotp(secret, parsed.code, now.getTime(), null);
    if (!check.ok) return wrongCode(tx, deps, row, now, input.correlationId, "iam.mfa.enrol_confirm", "BAD_CODE");
    if (!(await activateFactor(tx, row.userId, check.step, now))) return FAILED;
    const backupCodes = generateBackupCodes();
    await replaceBackupCodes(tx, row.userId, backupCodes.map((c) => hashBackupCode(deps.keys, row.userId, normaliseBackupCode(c)!)));
    const done = await completeLogin(tx, row, now, input.correlationId, "MFA_ENROLLED");
    await recordCommandEffects(tx, done.ctx, {
      audit: { scopeType: "SYSTEM", actionCode: "iam.mfa.enrolled", resourceType: "GlobalUser", resourceId: row.userId, outcome: "SUCCESS", changeSummary: { backupCodes: backupCodes.length } },
      outbox: { scopeType: "PROVINCE", hospitalId: null, aggregateType: "GlobalUser", aggregateId: row.userId, eventType: USER_MFA_ENROLLED, idempotencyKey: randomUUID(), payload: { userId: row.userId } },
    });
    return { ok: true, userId: done.userId, sessionVersion: done.sessionVersion, backupCodes };
  });
}

// ---------- every later sign-in ----------

export type VerifyMfaResult = { ok: true; userId: string; sessionVersion: bigint; usedBackupCode: boolean; backupCodesLeft: number } | StaffMfaFailure;
export async function verifyStaffMfa(deps: StaffMfaDeps, input: StaffMfaInput & { code: string }): Promise<VerifyMfaResult> {
  const parsed = parseMfaCodeInput(input.code);
  if (!parsed) return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();
  const opened = await openChallenge(deps, input, now);
  if ("ok" in opened) return opened;
  return deps.db.transaction(async (tx: SqlDb): Promise<VerifyMfaResult> => {
    const row = await lockMfaUser(tx, opened.userId);
    if (!usable(row, opened.sessionVersion, now)) return FAILED;
    const factor = await findMfaFactor(tx, row.userId);
    if (!factor || factor.status !== "ACTIVE") return FAILED;

    if (parsed.kind === "TOTP") {
      let secret: Buffer;
      try {
        secret = decryptMfaSecret(deps.keys, row.userId, factor.secretEncrypted);
      } catch {
        await audit(tx, input.correlationId, "iam.mfa.verify", "DENIED", "SECRET_UNREADABLE", row.userId);
        return FAILED;
      }
      const check = verifyTotp(secret, parsed.code, now.getTime(), factor.lastUsedStep);
      if (!check.ok || !(await advanceLastUsedStep(tx, row.userId, check.step))) return wrongCode(tx, deps, row, now, input.correlationId, "iam.mfa.verify", "BAD_CODE");
      const done = await completeLogin(tx, row, now, input.correlationId, "MFA_VERIFIED");
      return { ok: true, userId: done.userId, sessionVersion: done.sessionVersion, usedBackupCode: false, backupCodesLeft: await countUnusedBackupCodes(tx, row.userId) };
    }

    if (!(await consumeBackupCode(tx, row.userId, hashBackupCode(deps.keys, row.userId, parsed.code)))) return wrongCode(tx, deps, row, now, input.correlationId, "iam.mfa.verify", "BAD_BACKUP_CODE");
    const left = await countUnusedBackupCodes(tx, row.userId);
    const done = await completeLogin(tx, row, now, input.correlationId, "MFA_BACKUP_CODE");
    await audit(tx, input.correlationId, "iam.mfa.backup_used", "SUCCESS", "BACKUP_CODE_USED", row.userId, { backupCodesLeft: left });
    return { ok: true, userId: done.userId, sessionVersion: done.sessionVersion, usedBackupCode: true, backupCodesLeft: left };
  });
}

/**
 * DEVELOPMENT ONLY: the 6-digit code an authenticator app would show right now for the person this challenge belongs to, so a developer without a phone can
 * read it from the server terminal (like the patient OTP echo). Returns null in production, for a bad or expired challenge, or when no secret exists yet.
 * It changes nothing (no attempt is counted, no step is marked used) and the caller must print it only to the server log, never to the page or the audit.
 */
export async function devStaffMfaCode(deps: StaffMfaDeps, challengeToken: string): Promise<string | null> {
  if (process.env.NODE_ENV === "production") return null;
  const now = (deps.now ?? (() => new Date()))();
  const t = verifyMfaChallengeToken(challengeToken, deps.sessionSecret, now);
  if (!t.ok) return null;
  return deps.db.transaction(async (tx: SqlDb) => {
    const factor = await findMfaFactor(tx, t.claims.userId);
    if (!factor) return null;
    try {
      return totpCodeForStep(decryptMfaSecret(deps.keys, t.claims.userId, factor.secretEncrypted), totpStepAt(now.getTime()));
    } catch {
      return null;
    }
  });
}
