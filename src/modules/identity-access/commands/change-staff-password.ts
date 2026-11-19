import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { DEV_PASSWORD_POLICY, MAX_PASSWORD_LENGTH, isAcceptablePassword } from "../domain/account-rules";
import type { PasswordPolicy } from "../domain/account-rules";
import type { LoginPolicy } from "../domain/login-policy";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { applyPasswordReset } from "../repository/reset-repository";
import { setAttemptState } from "../repository/staff-auth-repository";

export interface ChangeStaffPasswordDeps {
  db: TxRunner;
  hasher: PasswordHasher;
  /** Same lockout settings as sign-in: wrong current passwords count towards the same lock. */
  loginPolicy: LoginPolicy;
  passwordPolicy?: PasswordPolicy;
  now?: () => Date;
}
export interface ChangeStaffPasswordInput {
  /** From the verified session, never from the form. */
  userId: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  correlationId: string;
}
export type ChangeStaffPasswordResult =
  | { ok: true; sessionVersion: bigint }
  | { ok: false; code: "WRONG_CURRENT_PASSWORD" | "WEAK_PASSWORD" | "MISMATCH" | "SAME_PASSWORD" | "ACCOUNT_LOCKED" | "NOT_AVAILABLE" };

interface Row {
  userCredentialId: string;
  passwordHash: string | null;
  failedAttemptCount: number;
  lockedUntil: Date | string | null;
  accountStatus: string;
}

/**
 * A signed-in staff member changes their own password. The CURRENT password is required, wrong guesses count towards the sign-in lock, the new
 * password follows the same policy as activation and must differ from the old one. Success moves `sessionVersion` on (every other session ends);
 * the caller starts a fresh session cookie with the returned version so the person stays signed in here.
 */
export async function changeStaffPassword(deps: ChangeStaffPasswordDeps, input: ChangeStaffPasswordInput): Promise<ChangeStaffPasswordResult> {
  const policy = deps.passwordPolicy ?? DEV_PASSWORD_POLICY;
  const now = (deps.now ?? (() => new Date()))();
  if (typeof input.currentPassword !== "string" || !input.currentPassword || input.currentPassword.length > MAX_PASSWORD_LENGTH) return { ok: false, code: "WRONG_CURRENT_PASSWORD" };
  if (typeof input.newPassword !== "string" || input.newPassword.length > MAX_PASSWORD_LENGTH || !isAcceptablePassword(input.newPassword, policy)) return { ok: false, code: "WEAK_PASSWORD" };
  if (input.newPassword !== input.confirmPassword) return { ok: false, code: "MISMATCH" };
  if (input.newPassword === input.currentPassword) return { ok: false, code: "SAME_PASSWORD" };

  return deps.db.transaction(async (tx: SqlDb): Promise<ChangeStaffPasswordResult> => {
    const ctx: RequestContext = { principal: { kind: "USER", userId: input.userId, sessionVersion: null }, activeHospitalId: null, correlationId: input.correlationId };
    const audit = (outcome: "SUCCESS" | "DENIED", reasonCode?: string) =>
      recordCommandEffects(tx, ctx, {
        audit: { scopeType: "SYSTEM", actionCode: "iam.password.change", resourceType: "GlobalUser", resourceId: input.userId, outcome, ...(reasonCode ? { reasonCode } : {}) },
      });

    const rows = await tx.$queryRawUnsafe<Row[]>(
      `SELECT c."userCredentialId", c."passwordHash", c."failedAttemptCount", c."lockedUntil", u."accountStatus"
         FROM "GlobalUser" u JOIN "UserCredential" c ON c."userId" = u."userId" AND c."credentialType" = 'PASSWORD'
        WHERE u."userId" = $1::uuid ORDER BY c."createdAt" DESC LIMIT 1 FOR UPDATE OF c`,
      input.userId,
    );
    const row = rows[0];
    if (!row || row.accountStatus !== "ACTIVE" || !row.passwordHash) {
      await audit("DENIED", "NOT_ELIGIBLE");
      return { ok: false, code: "NOT_AVAILABLE" };
    }
    const lockedUntil = row.lockedUntil ? new Date(row.lockedUntil) : null;
    if (lockedUntil && lockedUntil > now) {
      await audit("DENIED", "CREDENTIAL_LOCKED");
      return { ok: false, code: "ACCOUNT_LOCKED" };
    }
    if (!(await deps.hasher.verify(row.passwordHash, input.currentPassword))) {
      const failed = (lockedUntil ? 0 : row.failedAttemptCount) + 1;
      const locks = failed >= deps.loginPolicy.maxFailedAttempts;
      await setAttemptState(tx, row.userCredentialId, failed, locks ? new Date(now.getTime() + deps.loginPolicy.lockoutSeconds * 1000) : null);
      await audit("DENIED", "WRONG_CURRENT_PASSWORD");
      return { ok: false, code: "WRONG_CURRENT_PASSWORD" };
    }

    const passwordHash = await deps.hasher.hash(input.newPassword);
    await applyPasswordReset(tx, { userId: input.userId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    const v = await tx.$queryRawUnsafe<Array<{ sessionVersion: bigint | number | string }>>(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId" = $1::uuid`, input.userId);
    await audit("SUCCESS");
    return { ok: true, sessionVersion: BigInt(v[0]!.sessionVersion) };
  });
}
