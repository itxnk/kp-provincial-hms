// Shared pieces of the patient registration commands (PA-3). Internal to M01: not exported from the module's public API.
import { randomUUID } from "node:crypto";
import type { RateLimiter } from "@/shared/rate-limit";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { patientPhoneLookupHash } from "@/modules/patient-identity";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import type { PatientAuthPolicy } from "../domain/patient-auth-policy";
import { decideSend, generateOtp, hashOtp } from "../domain/patient-otp-rules";
import type { OtpPurpose } from "../domain/patient-otp-rules";
import type { PatientOtpMessage } from "../domain/patient-otp-sender";
import { DEV_PATIENT_REQUEST_LIMITS } from "../domain/patient-request-limits";
import type { PatientRequestLimits } from "../domain/patient-request-limits";
import { insertOtp, invalidateOpenOtps, otpSendTimesForPhone } from "../repository/patient-auth-repository";
import { protectPatientPhone } from "@/modules/patient-identity";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { PatientOtpSender } from "../domain/patient-otp-sender";

export interface PatientAuthDeps {
  db: TxRunner;
  keys: PatientProtectionKeys;
  policy: PatientAuthPolicy;
  limits?: PatientRequestLimits;
  /** Without a limiter nothing is rate limited by key: production must pass one (shared store when there is more than one instance). */
  limiter?: RateLimiter;
  now?: () => Date;
}
export const nowOf = (d: PatientAuthDeps): Date => (d.now ?? (() => new Date()))();
export const limitsOf = (d: PatientAuthDeps): PatientRequestLimits => d.limits ?? DEV_PATIENT_REQUEST_LIMITS;

/** An acting patient (D-48): no GlobalUser, so userId is null; the audit resourceId names the patient where one is known. */
export const patientContext = (correlationId: string, client?: { ipAddress?: string | null; userAgent?: string | null }): RequestContext => ({
  principal: { kind: "PATIENT", userId: null, sessionVersion: null },
  activeHospitalId: null,
  correlationId,
  ...(client ? { client } : {}),
});

/**
 * Limits that depend ONLY on the request (the CNIC hash and the client), never on whether a patient exists, so hitting one cannot reveal anything (report 3.1).
 * Returns false as soon as one is exceeded.
 */
export async function allowByKeys(limiter: RateLimiter | undefined, checks: Array<[key: string, max: number, windowSeconds: number]>): Promise<boolean> {
  if (!limiter) return true;
  let ok = true;
  for (const [key, max, windowSeconds] of checks) if (!(await limiter.allow(key, max, windowSeconds))) ok = false;
  return ok;
}
/** The OTP cooldown and the per-hour send limit by CNIC hash, identical for an existing and an unknown CNIC. */
export const otpSendKeys = (policy: PatientAuthPolicy, purpose: OtpPurpose, cnicHashHex: string): Array<[string, number, number]> => [
  [`pa:otp-cooldown:${purpose}:${cnicHashHex}`, 1, policy.otpResendCooldownSeconds],
  [`pa:otp-hour:${purpose}:${cnicHashHex}`, policy.otpMaxSendsPerHour, 3600],
];

export type IssueOtpResult = { sent: false; reason: "COOLDOWN" | "HOURLY_LIMIT"; retryAfterSeconds: number } | { sent: true; message: PatientOtpMessage };

/**
 * Issues one OTP inside the caller's transaction: the phone-level cooldown and hourly limit (report 3.4, any patient sharing the phone counts),
 * the older open OTPs of this patient and purpose are spent, and only a purpose-bound keyed hash of the new code is stored. The message
 * (with the code) is returned so the caller sends it AFTER commit; the code is never stored, audited or logged.
 */
export async function issueOtp(tx: SqlDb, deps: PatientAuthDeps, a: { patientId: string; phoneE164: string; purpose: OtpPurpose; now: Date }): Promise<IssueOtpResult> {
  const phone = protectPatientPhone(deps.keys, a.phoneE164);
  const recent = await otpSendTimesForPhone(tx, patientPhoneLookupHash(deps.keys, a.phoneE164), new Date(a.now.getTime() - 3600_000));
  const decision = decideSend(recent, a.now, deps.policy);
  if (!decision.ok) return { sent: false, reason: decision.reason, retryAfterSeconds: decision.retryAfterSeconds };
  await invalidateOpenOtps(tx, a.patientId, a.purpose);
  const otpId = randomUUID();
  const code = generateOtp();
  const expiresAt = new Date(a.now.getTime() + deps.policy.otpValidSeconds * 1000);
  await insertOtp(tx, {
    otpId,
    patientId: a.patientId,
    phoneEncrypted: phone.phoneEncrypted,
    phoneLookupHash: phone.phoneLookupHash,
    otpHash: hashOtp(deps.keys, otpId, a.purpose, code),
    purpose: a.purpose,
    createdAt: a.now,
    expiresAt,
  });
  return { sent: true, message: { phone: a.phoneE164, code, purpose: a.purpose, expiresAt } };
}

/**
 * DEV ONLY terminal echo. On by default outside production (set PATIENT_OTP_DEV_ECHO=false to silence it). Prints reason codes only: never a CNIC or phone.
 * It exists so a developer can always see WHY no code was printed (cooldown, no account, wrong phone...) instead of guessing.
 */
export const devEchoEnabled = (): boolean => process.env.NODE_ENV !== "production" && (process.env.PATIENT_OTP_DEV_ECHO ?? "true").trim().toLowerCase() !== "false";
export function devOtpNote(line: string): void {
  if (devEchoEnabled()) console.log(`[DEV patient OTP] ${line}`);
}

/**
 * Sends the code AFTER commit. Returns false when the sender failed: the failure is audited AND written to the server log (error name and message only,
 * never the code), so a missing OTP is never silent for the operator. Commands that answer about an EXISTING account (login OTP, forgot password, claim, resend)
 * ignore the result and give the caller the same answer either way, so a delivery failure cannot reveal that an account exists.
 */
export async function deliverOtp(deps: { db: TxRunner; sender: PatientOtpSender }, message: PatientOtpMessage, patientId: string, correlationId: string): Promise<boolean> {
  try {
    await deps.sender.send(message);
    return true;
  } catch (e) {
    console.error(`[patient OTP] delivery failed (${message.purpose}): ${e instanceof Error ? e.message : "unknown error"}`);
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(correlationId), {
        audit: { scopeType: "PATIENT", actionCode: "patient.otp.delivery", resourceType: "Patient", resourceId: patientId, outcome: "FAILURE", reasonCode: "DELIVERY_FAILED" },
      }),
    );
    return false;
  }
}
