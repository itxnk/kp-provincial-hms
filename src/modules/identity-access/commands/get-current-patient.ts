import type { SqlDb } from "@/shared/sql";
import { findPortalPatientById } from "@/modules/patient-identity";
import { canAuthenticate } from "../domain/patient-password-rules";
import { sessionIsLive } from "../domain/patient-session-rules";
import { verifyPatientAccessToken } from "../domain/patient-token-rules";
import { findPatientSession, patientHasCredential } from "../repository/patient-auth-repository";
import { nowOf } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface GetCurrentPatientDeps extends PatientAuthDeps {
  sessionSecret: string;
}
export type GetCurrentPatientResult =
  | { ok: true; patientId: string; patientSessionId: string; authMethod: "PASSWORD" | "OTP" }
  | { ok: false; code: "UNAUTHENTICATED" };

/**
 * The server-side gate every patient-facing route and API must call (report 5, 6: frontend route protection is never enough). It accepts a request
 * only when ALL hold: the access token is well formed, correctly signed and unexpired; its PatientSession row exists and is neither revoked nor past
 * its end (so logout, reuse detection and password reset end access immediately, not when the token runs out); and the patient is still ACTIVE
 * with a credential (so a disabled account is cut off at once). One answer for every failure. Reads only: nothing is written.
 */
export async function getCurrentPatient(deps: GetCurrentPatientDeps, input: { accessToken: unknown }): Promise<GetCurrentPatientResult> {
  const FAILED = { ok: false, code: "UNAUTHENTICATED" } as const;
  if (typeof input.accessToken !== "string" || input.accessToken.length === 0 || input.accessToken.length > 2048) return FAILED;
  const now = nowOf(deps);
  const v = verifyPatientAccessToken(input.accessToken, deps.sessionSecret, now);
  if (!v.ok) return FAILED;
  return deps.db.transaction(async (tx: SqlDb): Promise<GetCurrentPatientResult> => {
    const session = await findPatientSession(tx, v.claims.patientSessionId);
    if (!session || !sessionIsLive(session, now)) return FAILED;
    const patient = await findPortalPatientById(tx, deps.keys, session.patientId);
    if (!patient || !canAuthenticate(patient.portalStatus, await patientHasCredential(tx, session.patientId))) return FAILED;
    return { ok: true, patientId: session.patientId, patientSessionId: session.sessionId, authMethod: session.authMethod };
  });
}
