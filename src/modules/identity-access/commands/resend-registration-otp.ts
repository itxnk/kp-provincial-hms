import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, deliverOtp, devOtpNote, issueOtp, limitsOf, nowOf, otpSendKeys, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface ResendRegistrationOtpDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
}
export interface ResendRegistrationOtpInput {
  cnic: unknown;
  clientKey?: string;
  correlationId: string;
}
/** Same answer whether or not a pending registration exists, and whether or not a code was really sent (report 3.1). */
export type ResendRegistrationOtpResult =
  | { ok: true; otpValidSeconds: number; resendCooldownSeconds: number }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" };

/**
 * POST /otp/resend for a registration. Only a PENDING patient without a password gets a new code, and ONLY at the phone on file: the caller cannot
 * name another number (report 3.1). Cooldown 60 s, 3 per hour per phone (decided in the database, so it holds without a limiter) plus the same
 * limits by CNIC hash and client (uniform for unknown CNICs). Older open codes are spent when the new one is issued.
 */
export async function resendRegistrationOtp(deps: ResendRegistrationOtpDeps, input: ResendRegistrationOtpInput): Promise<ResendRegistrationOtpResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic) return { ok: false, code: "INVALID_INPUT" };
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");
  const answer = { ok: true, otpValidSeconds: deps.policy.otpValidSeconds, resendCooldownSeconds: deps.policy.otpResendCooldownSeconds } as const;

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:resend:client:${input.clientKey}`, l.registerPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    ...otpSendKeys(deps.policy, "REGISTRATION", hashHex),
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.otp.resend", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  const toSend = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      devOtpNote(`code NOT sent: ${reasonCode}`);
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.otp.resend", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return null;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (patient.portalStatus !== "PENDING" || (await patientHasCredential(tx, patient.patientId))) return deny("NOT_PENDING", patient.patientId);
    if (!patient.phoneE164) return deny("NO_PHONE_ON_FILE", patient.patientId);
    const issued = await issueOtp(tx, deps, { patientId: patient.patientId, phoneE164: patient.phoneE164, purpose: "REGISTRATION", now });
    if (!issued.sent) return deny(issued.reason, patient.patientId);
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.otp.resend", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { purpose: "REGISTRATION" } },
    });
    return { patientId: patient.patientId, message: issued.message };
  });

  // A delivery failure is audited and logged inside deliverOtp but NEVER shown: an error that appears only when an account matched would tell the caller
  // the account exists (report 3.1, 3.7, 3.8). The caller always gets the same answer.
  if (toSend) await deliverOtp(deps, toSend.message, toSend.patientId, input.correlationId);
  return answer;
}
