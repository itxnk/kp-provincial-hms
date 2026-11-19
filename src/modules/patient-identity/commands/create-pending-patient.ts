import { randomUUID } from "node:crypto";
import type { SqlDb } from "@/shared/sql";
import { encryptPatientField, patientIdentityLookupHash, protectPatientCnic, protectPatientPhone } from "../domain/patient-protection";
import type { PatientProtectionKeys } from "../domain/patient-protection";
import type { ValidRegistration } from "../domain/registration-rules";
import { findPatientByIdentityHash, insertPendingPatient, lockIdentity } from "../repository/patient-repository";

export type CreatePendingPatientResult = { created: true; patientId: string } | { created: false };

/**
 * Creates the pending patient and its CNIC identity (report 3.5 step 6). MUST run inside the caller's transaction: the caller
 * (M01 `registerPatient`) writes the OTP, the audit event and commits everything together, so a failed step leaves no half-registered patient.
 * Concurrent requests for one CNIC are serialised on the CNIC hash; the UNIQUE `identityLookupHash` index is the backstop. An existing CNIC
 * creates nothing and returns `created: false` (D-50). The caller must give the same answer either way.
 */
export async function createPendingPatient(tx: SqlDb, keys: PatientProtectionKeys, input: ValidRegistration, now: Date): Promise<CreatePendingPatientResult> {
  const lookup = patientIdentityLookupHash(keys, "CNIC", input.cnic13);
  await lockIdentity(tx, lookup);
  if (await findPatientByIdentityHash(tx, lookup)) return { created: false };
  const cnic = protectPatientCnic(keys, input.cnic13);
  const phone = protectPatientPhone(keys, input.phoneE164);
  const patientId = randomUUID();
  await insertPendingPatient(tx, {
    patientId,
    patientIdentityId: randomUUID(),
    fullName: input.fullName,
    dateOfBirth: input.dateOfBirth,
    genderCode: input.genderCode,
    phoneEncrypted: phone.phoneEncrypted,
    phoneLookupHash: phone.phoneLookupHash,
    addressEncrypted: input.address ? encryptPatientField(keys, input.address) : null,
    identityNumberEncrypted: cnic.identityNumberEncrypted,
    identityLookupHash: cnic.identityLookupHash,
    at: now,
  });
  return { created: true, patientId };
}
