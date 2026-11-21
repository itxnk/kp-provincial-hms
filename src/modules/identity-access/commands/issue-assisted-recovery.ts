import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer } from "@/shared/authorization";
import { ForbiddenError, ValidationError } from "@/shared/errors";
import type { RateLimiter } from "@/shared/rate-limit";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic } from "@/modules/patient-identity";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import { PATIENT_RECOVERY_ISSUED } from "../events";
import { ISSUE_PER_STAFF_PER_HOUR, generateRecoveryCode, hashRecoveryCode, isAssistedRecoveryReason } from "../domain/assisted-recovery-rules";
import type { AssistedRecoveryReason } from "../domain/assisted-recovery-rules";
import type { PatientAuthPolicy } from "../domain/patient-auth-policy";
import { canAuthenticate } from "../domain/patient-password-rules";
import { insertRecovery, invalidateOpenRecoveries } from "../repository/assisted-recovery-repository";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";

export const ASSISTED_RECOVERY_PERMISSION = "patient.portal.recover";

export interface IssueAssistedRecoveryDeps {
  db: TxRunner;
  authorizer: Authorizer;
  keys: PatientProtectionKeys;
  policy: PatientAuthPolicy;
  limiter?: RateLimiter;
  now?: () => Date;
}
export interface IssueAssistedRecoveryInput {
  cnic: unknown;
  reasonCode: unknown;
  /** The staff member must confirm they checked the original identity document in person. Anything but `true` is refused. */
  identityChecked: unknown;
}
/** NOT_ELIGIBLE: no ACTIVE portal account with a password for this CNIC (a hospital patient with no account uses "Claim your account"). */
export type IssueAssistedRecoveryResult =
  | { ok: true; recoveryId: string; code: string; expiresAt: Date }
  | { ok: false; code: "NOT_ELIGIBLE" | "RATE_LIMITED" };

/**
 * Hospital-assisted recovery (PM report 3.1, C-4). Order: shape checks -> `patient.portal.recover` at the staff member's ACTIVE hospital -> per-staff
 * ceiling -> one transaction: find the ACTIVE account with a password, close older open codes, store the keyed hash of a new 8-digit code, audit + outbox.
 * The code is returned ONCE to the caller to hand to the patient; it is never stored, audited or put in an event. The patient then enters CNIC + code
 * (`verifyAssistedRecovery`) and sets a new password with the normal reset step, which ends every session.
 */
export async function issueAssistedRecovery(deps: IssueAssistedRecoveryDeps, ctx: RequestContext, input: IssueAssistedRecoveryInput): Promise<IssueAssistedRecoveryResult> {
  const now = (deps.now ?? (() => new Date()))();
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic) throw new ValidationError("Enter the 13-digit CNIC", { field: "cnic" });
  if (!isAssistedRecoveryReason(input.reasonCode)) throw new ValidationError("Choose a reason", { field: "reasonCode" });
  if (input.identityChecked !== true) throw new ValidationError("Confirm that you checked the original identity document", { field: "identityChecked" });
  const reason: AssistedRecoveryReason = input.reasonCode;

  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const staffId = ctx.principal.userId;
  const hospitalId = ctx.activeHospitalId;
  if (!hospitalId) throw new ForbiddenError("Not permitted", { reason: "NO_ACTIVE_HOSPITAL" });
  await deps.authorizer.require(ctx, ASSISTED_RECOVERY_PERMISSION, { type: "HOSPITAL", hospitalId });

  const audit = (tx: SqlDb, outcome: "SUCCESS" | "DENIED", reasonCode: string | null, patientId: string | null, changeSummary?: Record<string, unknown>) =>
    recordCommandEffects(tx, ctx, {
      audit: { scopeType: "HOSPITAL", hospitalId, actionCode: "patient.recovery.assisted.issue", resourceType: "Patient", resourceId: patientId, outcome, ...(reasonCode ? { reasonCode } : {}), ...(changeSummary ? { changeSummary } : {}) },
    });

  if (deps.limiter && !(await deps.limiter.allow(`pa:assisted:issue:${staffId}`, ISSUE_PER_STAFF_PER_HOUR, 3600))) {
    await deps.db.transaction((tx: SqlDb) => audit(tx, "DENIED", "RATE_LIMITED", null));
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<IssueAssistedRecoveryResult> => {
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient || !canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) {
      await audit(tx, "DENIED", patient ? `PORTAL_${patient.portalStatus ?? "NONE"}` : "UNKNOWN_IDENTIFIER", patient?.patientId ?? null);
      return { ok: false, code: "NOT_ELIGIBLE" };
    }
    const closed = await invalidateOpenRecoveries(tx, patient.patientId, now);
    const recoveryId = randomUUID();
    const code = generateRecoveryCode();
    const expiresAt = new Date(now.getTime() + deps.policy.assistedRecoveryValidSeconds * 1000);
    await insertRecovery(tx, { recoveryId, patientId: patient.patientId, hospitalId, issuedByUserId: staffId, reasonCode: reason, codeHash: hashRecoveryCode(deps.keys, recoveryId, code), createdAt: now, expiresAt });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL", hospitalId, actionCode: "patient.recovery.assisted.issue", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", reasonCode: reason,
        changeSummary: { recoveryId, identityChecked: true, expiresAt: expiresAt.toISOString(), earlierCodesClosed: closed },
      },
      outbox: {
        scopeType: "HOSPITAL", hospitalId, aggregateType: "Patient", aggregateId: patient.patientId, eventType: PATIENT_RECOVERY_ISSUED,
        idempotencyKey: deterministicUuid(`${PATIENT_RECOVERY_ISSUED}:${recoveryId}`),
        payload: { patientId: patient.patientId, recoveryId, hospitalId },
      },
    });
    return { ok: true, recoveryId, code, expiresAt };
  });
}
