import type { SqlDb } from "@/shared/sql";
import { decryptPatientField, patientIdentityLookupHash } from "../domain/patient-protection";
import type { PatientProtectionKeys } from "../domain/patient-protection";
import { findClaimRow, findPatientByIdentityHash, findPatientById, startPortalClaimRow, transitionPortalStatus } from "../repository/patient-repository";

/** What the portal login side may know about a patient. Phone and CNIC are decrypted only where a caller must USE them; never logged. */
export interface PatientPortalView {
  patientId: string;
  portalStatus: "PENDING" | "ACTIVE" | "DISABLED" | null;
  phoneLookupHash: Buffer | null;
  /** The phone ON FILE (decrypted), the only destination an OTP may go to (report 3.1). */
  phoneE164: string | null;
  cnic13: string;
}

const view = (keys: PatientProtectionKeys, r: NonNullable<Awaited<ReturnType<typeof findPatientById>>>): PatientPortalView => ({
  patientId: r.patientId,
  portalStatus: r.portalStatus as PatientPortalView["portalStatus"],
  phoneLookupHash: r.phoneLookupHash,
  phoneE164: r.phoneEncrypted ? decryptPatientField(keys, r.phoneEncrypted) : null,
  cnic13: decryptPatientField(keys, r.identityNumberEncrypted),
});

export async function findPortalPatientByCnic(tx: SqlDb, keys: PatientProtectionKeys, cnic13: string): Promise<PatientPortalView | null> {
  const r = await findPatientByIdentityHash(tx, patientIdentityLookupHash(keys, "CNIC", cnic13));
  return r ? view(keys, r) : null;
}
export async function findPortalPatientById(tx: SqlDb, keys: PatientProtectionKeys, patientId: string): Promise<PatientPortalView | null> {
  const r = await findPatientById(tx, patientId);
  return r ? view(keys, r) : null;
}

/** PENDING -> ACTIVE (report 3.5 step 13). False when the patient is not PENDING any more. Runs in the caller's transaction. */
export const activatePortalPatient = (tx: SqlDb, patientId: string, at: Date): Promise<boolean> => transitionPortalStatus(tx, patientId, "PENDING", "ACTIVE", at);

/** What a claim may see of a hospital record. The phone is decrypted only to be the one destination of the code, never returned to a caller. */
export interface ClaimCandidate {
  patientId: string;
  portalStatus: "PENDING" | "ACTIVE" | "DISABLED" | null;
  phoneE164: string | null;
  phoneLookupHash: Buffer | null;
  dateOfBirth: string | null;
  /** true for a record the patient registered themselves (never claimable: they register and sign in the normal way). */
  selfRegistered: boolean;
}
export async function findClaimCandidate(tx: SqlDb, keys: PatientProtectionKeys, cnic13: string): Promise<ClaimCandidate | null> {
  const r = await findClaimRow(tx, patientIdentityLookupHash(keys, "CNIC", cnic13));
  if (!r) return null;
  return {
    patientId: r.patientId,
    portalStatus: r.portalStatus as ClaimCandidate["portalStatus"],
    phoneE164: r.phoneEncrypted ? decryptPatientField(keys, r.phoneEncrypted) : null,
    phoneLookupHash: r.phoneLookupHash,
    dateOfBirth: r.dateOfBirth,
    selfRegistered: r.verificationSource === "SELF_DECLARED",
  };
}
/** NULL -> PENDING (the claim has started). Runs in the caller's transaction. */
export const startPortalClaim = (tx: SqlDb, patientId: string, at: Date): Promise<boolean> => startPortalClaimRow(tx, patientId, at);
