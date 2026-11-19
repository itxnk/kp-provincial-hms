// PD-2 (API-02): the patient's own profile for the dashboard. Reads only. The CNIC is masked; phone and address are decrypted because they are the
// patient's own data and are shown to that patient only (the caller passes the patient id from the verified session, never from the request).
import type { SqlDb } from "@/shared/sql";
import { maskCnic } from "../domain/profile-rules";
import { decryptPatientField } from "../domain/patient-protection";
import type { PatientProtectionKeys } from "../domain/patient-protection";
import { findPatientProfileRow } from "../repository/patient-repository";

export interface PatientProfile {
  patientId: string;
  fullName: string;
  /** YYYY-MM-DD or null. */
  dateOfBirth: string | null;
  genderCode: string | null;
  cnicMasked: string;
  phone: string | null;
  address: string | null;
}

export async function getPatientProfile(tx: SqlDb, keys: PatientProtectionKeys, patientId: string): Promise<PatientProfile | null> {
  const r = await findPatientProfileRow(tx, patientId);
  if (!r) return null;
  return {
    patientId: r.patientId,
    fullName: r.fullName,
    dateOfBirth: r.dateOfBirth,
    genderCode: r.genderCode,
    cnicMasked: maskCnic(decryptPatientField(keys, r.identityNumberEncrypted)),
    phone: r.phoneEncrypted ? decryptPatientField(keys, r.phoneEncrypted) : null,
    address: r.addressEncrypted ? decryptPatientField(keys, r.addressEncrypted) : null,
  };
}
