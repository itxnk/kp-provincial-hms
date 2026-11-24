import { randomUUID } from "node:crypto";
import { ConflictError, ForbiddenError, NotFoundError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { DEV_INVITE_POLICY, generateTemporaryPassword, inviteExpiresAt, validateCreateInput } from "../domain/account-rules";
import type { CreateStaffAccountInput, InvitePolicy } from "../domain/account-rules";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { encryptStaffIdentity, staffIdentityLookupHash } from "../domain/staff-identity";
import type { StaffIdentityKeys } from "../domain/staff-identity";
import { emailTaken, insertInviteCredential, insertInvitedUser, staffIdentityTaken } from "../repository/account-repository";
import { hospitalExists } from "../repository/assignment-repository";

export interface CreateStaffAccountDeps {
  db: TxRunner;
  authorizer: Authorizer;
  hasher: PasswordHasher;
  /** Required, so production can never fall back to placeholder keys by forgetting to pass them (see loadStaffIdentityKeys). */
  identityKeys: StaffIdentityKeys;
  /** How long the temporary password works. Same type as before (D-41); the name is kept. */
  policy?: InvitePolicy;
  now?: () => Date;
}

export interface CreateStaffAccountResult {
  userId: string;
  /**
   * The system-generated temporary password, returned ONCE to the admin who created the account (D-44). It is not stored
   * (only its Argon2id hash is), cannot be shown again, and must never be logged, audited or put in an outbox payload.
   */
  temporaryPassword: string;
  temporaryPasswordExpiresAt: Date;
}

/**
 * Creates a staff account in status INVITED with no role (D-44, PROPOSED; replaces the invite-code flow of D-41). The admin
 * supplies name, email (the sign-in name, D-26) and CNIC; the system generates the temporary password. Order: validate ->
 * authorize `user.account.manage` at the scope the account is created for (PROVINCE: Super Admin; HOSPITAL: that hospital's admin
 * only, through the D-32 tenant guard) -> encrypt the CNIC, hash the temporary password -> one transaction (insert, audit).
 * Nothing is sent anywhere. The first time the person signs in with the temporary password they must choose their own
 * (`authenticateStaff` answers PASSWORD_CHANGE_REQUIRED, `activateStaffAccount` completes it). A duplicate email or CNIC is a
 * CONFLICT and writes nothing. Creating an account grants nothing: roles come from `assignRole`.
 */
export async function createStaffAccount(deps: CreateStaffAccountDeps, ctx: RequestContext, input: CreateStaffAccountInput): Promise<CreateStaffAccountResult> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEV_INVITE_POLICY;
  const v = validateCreateInput(input);

  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const scope: ScopeRef = v.scope.type === "HOSPITAL" ? { type: "HOSPITAL", hospitalId: v.scope.hospitalId } : { type: "PROVINCE" };
  await deps.authorizer.require(ctx, "user.account.manage", scope);

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await deps.hasher.hash(temporaryPassword);
  const identityEncrypted = encryptStaffIdentity(deps.identityKeys, v.cnic);
  const identityHash = staffIdentityLookupHash(deps.identityKeys, v.cnic);
  const userId = randomUUID();
  const expiresAt = inviteExpiresAt(now, policy);
  const hospitalId = v.scope.type === "HOSPITAL" ? v.scope.hospitalId : null;

  await deps.db.transaction(async (tx) => {
    if (hospitalId && !(await hospitalExists(tx, hospitalId))) throw new NotFoundError("Hospital not found");
    // One CNIC = one account. Say which detail is already used so the admin can fix it (shown under the field, see toActionFailure).
    const cnicTaken = await staffIdentityTaken(tx, identityHash);
    const mailTaken = await emailTaken(tx, v.email);
    if (cnicTaken || mailTaken) throw duplicateAccount(cnicTaken, mailTaken);
    const inserted = await insertInvitedUser(tx, { userId, fullName: v.fullName, email: v.email, staffIdentityEncrypted: identityEncrypted, staffIdentityLookupHash: identityHash });
    if (!inserted) throw duplicateAccount(true, true); // lost a race with a concurrent create: the database unique rule caught it
    await insertInviteCredential(tx, { userCredentialId: randomUUID(), userId, secretHash: passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, createdAt: now });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: v.scope.type,
        hospitalId,
        actionCode: "iam.account.create",
        resourceType: "GlobalUser",
        resourceId: userId,
        outcome: "SUCCESS",
        reasonCode: v.reasonCode,
        // No email, name, CNIC, hash or temporary password: the audit row names the account by id only.
        changeSummary: { accountStatus: "INVITED", scopeType: v.scope.type, hospitalId, validUntil: expiresAt.toISOString() },
      },
    });
  });

  return { userId, temporaryPassword, temporaryPasswordExpiresAt: expiresAt };
}

const CNIC_TAKEN = "An account with this CNIC already exists. One person can have only one account.";
const EMAIL_TAKEN = "An account with this email already exists. Use a different email.";
function duplicateAccount(cnic: boolean, email: boolean): ConflictError {
  const fieldErrors: Record<string, string[]> = {};
  if (cnic) fieldErrors.cnic = [CNIC_TAKEN];
  if (email) fieldErrors.email = [EMAIL_TAKEN];
  return new ConflictError("An account with these details already exists", { fieldErrors });
}
