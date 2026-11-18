// PD-2 (API-03): a patient changes their own phone and/or address. validate -> transaction (row lock) -> write -> audit -> outbox, all in one commit.
// Only M03 writes Patient (one write path). The patient id comes from the verified session; nothing else in the request names a row.
// G-10 / D-66: V1.2 lets the session alone change the phone, so that is what is built; the OTP-to-the-new-number change request is NOT implemented until approved.
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { PATIENT_CONTACT_UPDATED } from "../events";
import { validateContactUpdate } from "../domain/profile-rules";
import type { ProfileFieldError } from "../domain/profile-rules";
import { decryptPatientField, encryptPatientField, patientPhoneLookupHash } from "../domain/patient-protection";
import type { PatientProtectionKeys } from "../domain/patient-protection";
import { findPatientProfileRow, lockPatientForUpdate, updatePatientContactRow } from "../repository/patient-repository";
import { getPatientProfile } from "../queries/get-patient-profile";
import type { PatientProfile } from "../queries/get-patient-profile";

export interface UpdatePatientContactDeps {
  db: TxRunner;
  keys: PatientProtectionKeys;
  now?: () => Date;
}
export interface UpdatePatientContactInput {
  /** From the verified session ONLY. */
  patientId: string;
  /** The parsed JSON body, exactly as received (unknown fields are reported, not dropped). */
  body: Record<string, unknown>;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export type UpdatePatientContactResult =
  | { ok: true; profile: PatientProfile; changedFields: Array<"phone" | "address"> }
  | { ok: false; code: "VALIDATION"; errors: ProfileFieldError[] }
  | { ok: false; code: "NOT_FOUND" };

export async function updatePatientContact(deps: UpdatePatientContactDeps, input: UpdatePatientContactInput): Promise<UpdatePatientContactResult> {
  const v = validateContactUpdate(input.body);
  if (!v.ok) return { ok: false, code: "VALIDATION", errors: v.errors };
  const now = (deps.now ?? (() => new Date()))();
  const ctx: RequestContext = {
    principal: { kind: "PATIENT", userId: null, sessionVersion: null },
    activeHospitalId: null,
    correlationId: input.correlationId,
    client: { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null },
  };

  return deps.db.transaction(async (tx: SqlDb): Promise<UpdatePatientContactResult> => {
    if (!(await lockPatientForUpdate(tx, input.patientId))) return { ok: false, code: "NOT_FOUND" };
    const current = await findPatientProfileRow(tx, input.patientId);
    if (!current) return { ok: false, code: "NOT_FOUND" };

    const currentPhone = current.phoneEncrypted ? decryptPatientField(deps.keys, current.phoneEncrypted) : null;
    const currentAddress = current.addressEncrypted ? decryptPatientField(deps.keys, current.addressEncrypted) : null;
    const changedFields: Array<"phone" | "address"> = [];
    const change: { phoneEncrypted?: Buffer; phoneLookupHash?: Buffer; addressEncrypted?: Buffer } = {};
    if (v.value.phoneE164 !== undefined && v.value.phoneE164 !== currentPhone) {
      changedFields.push("phone");
      change.phoneEncrypted = encryptPatientField(deps.keys, v.value.phoneE164);
      change.phoneLookupHash = patientPhoneLookupHash(deps.keys, v.value.phoneE164);
    }
    if (v.value.address !== undefined && v.value.address !== currentAddress) {
      changedFields.push("address");
      change.addressEncrypted = encryptPatientField(deps.keys, v.value.address);
    }
    if (changedFields.length > 0) await updatePatientContactRow(tx, input.patientId, change, now);

    // V1.2 s.9: every profile update request is audited (also one that changed nothing). Field NAMES only: never a phone, an address or a CNIC.
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.profile.update", resourceType: "profile", resourceId: input.patientId, outcome: "SUCCESS", actorPatientId: input.patientId, changeSummary: { changedFields } },
      ...(changedFields.length > 0
        ? { outbox: { scopeType: "PROVINCE" as const, aggregateType: "Patient", aggregateId: input.patientId, eventType: PATIENT_CONTACT_UPDATED, payload: { patientId: input.patientId, changedFields } } }
        : {}),
    });
    const profile = await getPatientProfile(tx, deps.keys, input.patientId);
    if (!profile) return { ok: false, code: "NOT_FOUND" };
    return { ok: true, profile, changedFields };
  });
}
