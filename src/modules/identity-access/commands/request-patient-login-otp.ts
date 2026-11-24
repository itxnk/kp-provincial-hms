import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import { canAuthenticate } from "../domain/patient-password-rules";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, deliverOtp, devOtpNote, issueOtp, limitsOf, nowOf, otpSendKeys, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface RequestPatientLoginOtpDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
}
export interface RequestPatientLoginOtpInput {
  cnic: unknown;
  clientKey?: string;
  correlationId: string;
}
/** Same answer whether or not an account exists, is active, or a code was really sent (report 3.1, 3.7). */
export type RequestPatientLoginOtpResult =
  | { ok: true; otpValidSeconds: number; resendCooldownSeconds: number }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" };

/**
 * Report 3.7 option 2, step 1: the patient enters the CNIC; a LOGIN code goes ONLY to the phone already on file for an ACTIVE patient with a credential
 * (pending, disabled and never-registered records get nothing). Cooldown 60 s and 3 per hour per phone are decided in the database; the same limits by
 * CNIC hash and client apply to unknown CNICs too. Older open LOGIN codes are spent when the new one is issued. Sent AFTER commit.
 */
export async function requestPatientLoginOtp(deps: RequestPatientLoginOtpDeps, input: RequestPatientLoginOtpInput): Promise<RequestPatientLoginOtpResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic) return { ok: false, code: "INVALID_INPUT" };
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");
  const answer = { ok: true, otpValidSeconds: deps.policy.otpValidSeconds, resendCooldownSeconds: deps.policy.otpResendCooldownSeconds } as const;

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:loginotp:client:${input.clientKey}`, l.loginOtpRequestPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    ...otpSendKeys(deps.policy, "LOGIN", hashHex),
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.login.otp.request", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  const toSend = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      devOtpNote(`code NOT sent: ${reasonCode}`);
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.login.otp.request", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return null;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (!canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) return deny(`PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);
    if (!patient.phoneE164) return deny("NO_PHONE_ON_FILE", patient.patientId);
    const issued = await issueOtp(tx, deps, { patientId: patient.patientId, phoneE164: patient.phoneE164, purpose: "LOGIN", now });
    if (!issued.sent) return deny(issued.reason, patient.patientId);
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.login.otp.request", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { purpose: "LOGIN" } },
    });
    return { patientId: patient.patientId, message: issued.message };
  });

  // A delivery failure is audited and logged inside deliverOtp but NEVER shown: an error that appears only when an account matched would tell the caller
  // the account exists (report 3.1, 3.7, 3.8). The caller always gets the same answer.
  if (toSend) await deliverOtp(deps, toSend.message, toSend.patientId, input.correlationId);
  return answer;
}
