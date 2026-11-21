// C-5 (D-78, closes G-10): step 1 of changing the mobile number. The code goes ONLY to the NEW number; the number on the account does not change
// until verifyPatientPhoneChange succeeds. Calling this again is the resend (a new code replaces the pending one, the 60 s cooldown applies).
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientById, normalizePkMobile, patientPhoneLookupHash } from "@/modules/patient-identity";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { deliverOtp, devOtpNote, issueOtp, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { timingSafeEqual } from "node:crypto";

export interface RequestPatientPhoneChangeDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
}
export interface RequestPatientPhoneChangeInput {
  /** From the verified session, never from the request body. */
  patientId: string;
  phone: unknown;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export type RequestPatientPhoneChangeResult =
  | { ok: true; validSeconds: number; cooldownSeconds: number }
  | { ok: false; code: "INVALID_PHONE" | "SAME_PHONE" | "NOT_AVAILABLE" | "OTP_SEND_FAILED" }
  | { ok: false; code: "RATE_LIMITED"; retryAfterSeconds: number };

const sameHash = (a: Buffer | null, b: Buffer): boolean => !!a && a.length === b.length && timingSafeEqual(a, b);

export async function requestPatientPhoneChange(deps: RequestPatientPhoneChangeDeps, input: RequestPatientPhoneChangeInput): Promise<RequestPatientPhoneChangeResult> {
  const phone = normalizePkMobile(input.phone);
  if (!phone) return { ok: false, code: "INVALID_PHONE" };
  const now = nowOf(deps);
  const client = { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null };

  const outcome = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId, client);
    const audit = (outcome: "SUCCESS" | "DENIED", reasonCode?: string) =>
      recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.phone.change.request", resourceType: "profile", resourceId: input.patientId, outcome, actorPatientId: input.patientId, ...(reasonCode ? { reasonCode } : {}) },
      });
    const patient = await findPortalPatientById(tx, deps.keys, input.patientId);
    if (!patient || patient.portalStatus !== "ACTIVE") {
      await audit("DENIED", "NOT_ELIGIBLE");
      return { kind: "refused" as const, result: { ok: false, code: "NOT_AVAILABLE" } as const };
    }
    if (sameHash(patient.phoneLookupHash, patientPhoneLookupHash(deps.keys, phone))) {
      await audit("DENIED", "SAME_PHONE");
      return { kind: "refused" as const, result: { ok: false, code: "SAME_PHONE" } as const };
    }
    // The destination is the NEW number typed by the signed-in patient; the account's own number is not used here at all.
    const issued = await issueOtp(tx, deps, { patientId: patient.patientId, phoneE164: phone, purpose: "PHONE_CHANGE", now });
    if (!issued.sent) {
      devOtpNote(`phone change code NOT sent: ${issued.reason}`);
      await audit("DENIED", issued.reason);
      return { kind: "refused" as const, result: { ok: false, code: "RATE_LIMITED", retryAfterSeconds: issued.retryAfterSeconds } as const };
    }
    await audit("SUCCESS");
    return { kind: "send" as const, message: issued.message };
  });

  if (outcome.kind === "refused") return outcome.result;
  if (!(await deliverOtp(deps, outcome.message, input.patientId, input.correlationId))) return { ok: false, code: "OTP_SEND_FAILED" };
  return { ok: true, validSeconds: deps.policy.otpValidSeconds, cooldownSeconds: deps.policy.otpResendCooldownSeconds };
}
