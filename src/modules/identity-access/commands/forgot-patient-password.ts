import { timingSafeEqual } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, normalizePkMobile, patientIdentityLookupHash, patientPhoneLookupHash } from "@/modules/patient-identity";
import { canAuthenticate } from "../domain/patient-password-rules";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, deliverOtp, devOtpNote, issueOtp, limitsOf, nowOf, otpSendKeys, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface ForgotPatientPasswordDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
}
export interface ForgotPatientPasswordInput {
  cnic: unknown;
  phone: unknown;
  clientKey?: string;
  correlationId: string;
}
/** Same answer whether or not the CNIC and phone match anything (report 3.8 step 4). INVALID_INPUT is about the SHAPE of the two values only. */
export type ForgotPatientPasswordResult =
  | { ok: true; otpValidSeconds: number; resendCooldownSeconds: number }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" };

const sameHash = (a: Buffer | null, b: Buffer): boolean => !!a && a.length === b.length && timingSafeEqual(a, b);

/**
 * Report 3.8 steps 1-4. The patient enters CNIC and phone. A FORGOT_PASSWORD code is sent ONLY when the CNIC belongs to an ACTIVE patient with a
 * credential AND the phone typed is the phone already on file; and it goes to the phone ON FILE, never to what was typed. Pending, disabled,
 * hospital-created and unknown records, and a wrong phone, all get the same answer and no message. Limits (by client, and the 60 s cooldown and
 * hourly send limit by CNIC hash) depend only on the request, so reaching one reveals nothing. Sent AFTER commit; a delivery failure is audited, not shown.
 */
export async function forgotPatientPassword(deps: ForgotPatientPasswordDeps, input: ForgotPatientPasswordInput): Promise<ForgotPatientPasswordResult> {
  const cnic = normalizePatientCnic(input.cnic);
  const phone = normalizePkMobile(input.phone);
  if (!cnic || !phone) return { ok: false, code: "INVALID_INPUT" };
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");
  const answer = { ok: true, otpValidSeconds: deps.policy.otpValidSeconds, resendCooldownSeconds: deps.policy.otpResendCooldownSeconds } as const;

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:forgot:client:${input.clientKey}`, l.forgotPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    ...otpSendKeys(deps.policy, "FORGOT_PASSWORD", hashHex),
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.password.forgot", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  const toSend = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      devOtpNote(`code NOT sent: ${reasonCode}`);
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.password.forgot", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return null;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (!canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) return deny(`PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);
    if (!patient.phoneE164) return deny("NO_PHONE_ON_FILE", patient.patientId);
    if (!sameHash(patient.phoneLookupHash, patientPhoneLookupHash(deps.keys, phone))) return deny("PHONE_MISMATCH", patient.patientId);
    const issued = await issueOtp(tx, deps, { patientId: patient.patientId, phoneE164: patient.phoneE164, purpose: "FORGOT_PASSWORD", now });
    if (!issued.sent) return deny(issued.reason, patient.patientId);
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.password.forgot", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { purpose: "FORGOT_PASSWORD" } },
    });
    return { patientId: patient.patientId, message: issued.message };
  });

  // A delivery failure is audited and logged inside deliverOtp but NEVER shown: an error that appears only when an account matched would tell the caller
  // the account exists (report 3.1, 3.7, 3.8). The caller always gets the same answer.
  if (toSend) await deliverOtp(deps, toSend.message, toSend.patientId, input.correlationId);
  return answer;
}
