// C-5 (D-78): the ONE write of a patient's phone after a code was proved. Runs in the CALLER's transaction (M01's verify command), because the code
// is spent and the phone changes in the same commit. M03 owns Patient, so the UPDATE lives here; M03 does not know about codes.
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb } from "@/shared/sql";
import { PATIENT_CONTACT_UPDATED } from "../events";
import { decryptPatientField, encryptPatientField, normalizePkMobile, patientPhoneLookupHash } from "../domain/patient-protection";
import type { PatientProtectionKeys } from "../domain/patient-protection";
import { findPatientProfileRow, lockPatientForUpdate, updatePatientContactRow } from "../repository/patient-repository";

export interface ChangePatientPhoneInput {
  /** From the verified session ONLY. */
  patientId: string;
  /** Standard form +923XXXXXXXXX; anything else is refused. */
  newPhoneE164: string;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  now: Date;
}
export type ChangePatientPhoneResult =
  | { ok: true; changed: boolean; previousPhoneE164: string | null }
  | { ok: false; code: "NOT_FOUND" | "INVALID_PHONE" };

export async function changePatientPhone(tx: SqlDb, keys: PatientProtectionKeys, input: ChangePatientPhoneInput): Promise<ChangePatientPhoneResult> {
  if (normalizePkMobile(input.newPhoneE164) !== input.newPhoneE164) return { ok: false, code: "INVALID_PHONE" };
  if (!(await lockPatientForUpdate(tx, input.patientId))) return { ok: false, code: "NOT_FOUND" };
  const current = await findPatientProfileRow(tx, input.patientId);
  if (!current) return { ok: false, code: "NOT_FOUND" };
  const previous = current.phoneEncrypted ? decryptPatientField(keys, current.phoneEncrypted) : null;
  const changed = previous !== input.newPhoneE164;
  if (changed) {
    await updatePatientContactRow(tx, input.patientId, { phoneEncrypted: encryptPatientField(keys, input.newPhoneE164), phoneLookupHash: patientPhoneLookupHash(keys, input.newPhoneE164) }, input.now);
  }
  const ctx: RequestContext = {
    principal: { kind: "PATIENT", userId: null, sessionVersion: null },
    activeHospitalId: null,
    correlationId: input.correlationId,
    client: { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null },
  };
  // Field NAMES only: never a phone number (old or new) in an audit row or an event.
  await recordCommandEffects(tx, ctx, {
    audit: { scopeType: "PATIENT", actionCode: "patient.phone.change", resourceType: "profile", resourceId: input.patientId, outcome: "SUCCESS", actorPatientId: input.patientId, changeSummary: { changedFields: changed ? ["phone"] : [] } },
    ...(changed ? { outbox: { scopeType: "PROVINCE" as const, aggregateType: "Patient", aggregateId: input.patientId, eventType: PATIENT_CONTACT_UPDATED, payload: { patientId: input.patientId, changedFields: ["phone"] } } } : {}),
  });
  return { ok: true, changed, previousPhoneE164: previous };
}
