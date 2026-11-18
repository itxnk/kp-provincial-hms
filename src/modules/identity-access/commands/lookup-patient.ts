import type { RateLimiter } from "@/shared/rate-limit";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import { DEV_PATIENT_REQUEST_LIMITS } from "../domain/patient-request-limits";
import type { PatientRequestLimits } from "../domain/patient-request-limits";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys } from "./patient-auth-support";

export interface LookupPatientDeps {
  keys: PatientProtectionKeys;
  limits?: PatientRequestLimits;
  limiter?: RateLimiter;
  /** When given, a CNIC that already has an account is refused here, at the first step, instead of after the person typed every detail. */
  db?: TxRunner;
}
export interface LookupPatientInput {
  cnic: unknown;
  /** Server-side caller key (address); never client-supplied text. */
  clientKey?: string;
}
/** `proceed` is the ONLY success answer, for any well-formed CNIC (D-50). */
export type LookupPatientResult = { ok: true; proceed: true } | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "CNIC_ALREADY_REGISTERED" | "HOSPITAL_RECORD_EXISTS" };

/**
 * Report 3.1, step 2: format check plus rate limit for POST /patients/lookup. It deliberately does NOT read the database and always says "proceed":
 * the report forbids confirming whether a CNIC exists, so duplicate detection happens in `registerPatient` (UNIQUE CNIC hash) and a taken CNIC is
 * answered there exactly like a new one (D-50, PROPOSED). Nothing is audited or logged here (no CNIC in any record).
 */
export async function lookupPatient(deps: LookupPatientDeps, input: LookupPatientInput): Promise<LookupPatientResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic) return { ok: false, code: "INVALID_INPUT" };
  const l = deps.limits ?? DEV_PATIENT_REQUEST_LIMITS;
  const hash = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");
  const ok = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:lookup:client:${input.clientKey}`, l.lookupPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:lookup:cnic:${hash}`, l.lookupPerClient, l.windowSeconds],
  ]);
  if (!ok) return { ok: false, code: "RATE_LIMITED" };
  if (deps.db) {
    // One CNIC = one account. Only an unfinished registration (PENDING, no password) may continue; the details step then also checks the phone on file.
    const state = await deps.db.transaction(async (tx: SqlDb) => {
      const p = await findPortalPatientByCnic(tx, deps.keys, cnic);
      if (!p) return "FREE" as const;
      // A hospital-created record (no portal account yet) is claimed, not registered a second time.
      if (p.portalStatus === null) return "HOSPITAL" as const;
      return p.portalStatus !== "PENDING" || (await patientHasCredential(tx, p.patientId)) ? ("TAKEN" as const) : ("FREE" as const);
    });
    if (state === "HOSPITAL") return { ok: false, code: "HOSPITAL_RECORD_EXISTS" };
    if (state === "TAKEN") return { ok: false, code: "CNIC_ALREADY_REGISTERED" };
  }
  return { ok: true, proceed: true };
}
