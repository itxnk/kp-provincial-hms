import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { DEV_INVITE_POLICY, DEV_PASSWORD_POLICY, MAX_PASSWORD_LENGTH, isAcceptablePassword, isInviteExpired } from "../domain/account-rules";
import type { InvitePolicy, PasswordPolicy } from "../domain/account-rules";
import type { LoginPolicy } from "../domain/login-policy";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { USER_ACCOUNT_ACTIVATED } from "../events";
import { normalizeCnic, staffIdentityLookupHash } from "../domain/staff-identity";
import type { StaffIdentityKeys } from "../domain/staff-identity";
import { completeActivation, findInviteByIdentityHash } from "../repository/account-repository";
import { setAttemptState } from "../repository/staff-auth-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";

export interface ActivateStaffAccountDeps {
  db: TxRunner;
  hasher: PasswordHasher;
  /** Same lockout settings as login (D-29): a wrong temporary password counts as a failed attempt. */
  loginPolicy: LoginPolicy;
  /** Keys for the keyed CNIC lookup hash (D-44, D-46). */
  identityKeys: StaffIdentityKeys;
  invitePolicy?: InvitePolicy;
  passwordPolicy?: PasswordPolicy;
  now?: () => Date;
}
export interface ActivateStaffAccountInput {
  /** The CNIC the person signs in with (D-46). */
  cnic: string;
  /** The temporary password the admin generated for the account (D-44). */
  temporaryPassword: string;
  newPassword: string;
  correlationId: string;
}
/** Like login (D-23): the caller never learns why this failed. The real reason is in the audit event's reasonCode. */
export type ActivateStaffAccountResult = { ok: true; userId: string } | { ok: false; code: "INVALID_INPUT" | "ACTIVATION_FAILED" };

const FAILED = { ok: false, code: "ACTIVATION_FAILED" } as const;
const anonymous = (correlationId: string): RequestContext => ({ principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId });

// Same decoy work as login: an unknown, expired or locked account costs the same hashing time as a real check.
const decoys = new WeakMap<PasswordHasher, Promise<string>>();
async function decoyVerify(h: PasswordHasher, secret: string) {
  let hashed = decoys.get(h);
  if (!hashed) decoys.set(h, (hashed = h.hash(randomUUID())));
  await h.verify(await hashed, secret);
}

/**
 * The new person replaces their temporary password with their own (D-44, PROPOSED; D-41 used an invite code here). No session
 * exists yet, so this is not permission-gated; the temporary password is the proof. Allowed only while the account is INVITED and
 * its credential is RESET_REQUIRED, unlocked and inside the temporary-password window. Success hashes the new password with Argon2id,
 * makes the credential and the account ACTIVE, moves `sessionVersion` on, and writes audit + outbox (`user.account.activated`, payload:
 * user id only) in one transaction. It does not sign the person in: they log in next. Roles still come from `assignRole`;
 * privileged roles still cannot finish login until MFA exists (D-27).
 */
export async function activateStaffAccount(deps: ActivateStaffAccountDeps, input: ActivateStaffAccountInput): Promise<ActivateStaffAccountResult> {
  const cnic = normalizeCnic(input.cnic);
  const invitePolicy = deps.invitePolicy ?? DEV_INVITE_POLICY;
  const passwordPolicy = deps.passwordPolicy ?? DEV_PASSWORD_POLICY;
  const secret = input.temporaryPassword;
  if (!cnic || typeof secret !== "string" || !secret || secret.length > MAX_PASSWORD_LENGTH) return { ok: false, code: "INVALID_INPUT" };
  if (!isAcceptablePassword(input.newPassword, passwordPolicy) || input.newPassword === secret) return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();

  return deps.db.transaction(async (tx: SqlDb) => {
    const deny = async (reasonCode: string, resourceId: string | null) => {
      await recordCommandEffects(tx, anonymous(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "iam.account.activate", resourceType: "GlobalUser", resourceId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };

    const row = await findInviteByIdentityHash(tx, staffIdentityLookupHash(deps.identityKeys, cnic));
    if (!row) {
      await decoyVerify(deps.hasher, secret);
      return deny("UNKNOWN_IDENTIFIER", null);
    }
    if (row.accountStatus !== "INVITED" || row.credentialStatus !== "RESET_REQUIRED" || !row.passwordHash || row.passwordChangedAt) {
      await decoyVerify(deps.hasher, secret);
      return deny("TEMPORARY_PASSWORD_NOT_OPEN", row.userId);
    }
    if (isInviteExpired(row.issuedAt, now, invitePolicy)) {
      await decoyVerify(deps.hasher, secret);
      return deny("TEMPORARY_PASSWORD_EXPIRED", row.userId);
    }
    const lockedUntil = row.lockedUntil ? new Date(row.lockedUntil) : null;
    if (lockedUntil !== null && lockedUntil > now) {
      await decoyVerify(deps.hasher, secret);
      return deny("CREDENTIAL_LOCKED", row.userId);
    }

    if (!(await deps.hasher.verify(row.passwordHash, secret))) {
      const previous = lockedUntil !== null ? 0 : row.failedAttemptCount; // an expired lock starts a fresh count
      const failedAttemptCount = previous + 1;
      const locks = failedAttemptCount >= deps.loginPolicy.maxFailedAttempts;
      await setAttemptState(tx, row.userCredentialId, failedAttemptCount, locks ? new Date(now.getTime() + deps.loginPolicy.lockoutSeconds * 1000) : null);
      return deny("BAD_TEMPORARY_PASSWORD", row.userId);
    }

    const passwordHash = await deps.hasher.hash(input.newPassword);
    await completeActivation(tx, { userId: row.userId, userCredentialId: row.userCredentialId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    const ctx: RequestContext = { principal: { kind: "USER", userId: row.userId, sessionVersion: null }, activeHospitalId: null, correlationId: input.correlationId };
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "SYSTEM", actionCode: "iam.account.activate", resourceType: "GlobalUser", resourceId: row.userId, outcome: "SUCCESS", changeSummary: { accountStatus: "ACTIVE" } },
      outbox: {
        scopeType: "PROVINCE",
        aggregateType: "GlobalUser",
        aggregateId: row.userId,
        eventType: USER_ACCOUNT_ACTIVATED,
        idempotencyKey: deterministicUuid(`${USER_ACCOUNT_ACTIVATED}:${row.userId}`),
        payload: { userId: row.userId },
      },
    });
    return { ok: true, userId: row.userId } as const;
  });
}
