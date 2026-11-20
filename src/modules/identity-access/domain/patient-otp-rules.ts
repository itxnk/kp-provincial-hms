// Patient OTP rules (PA-2, report 3.4, D-51): generation, purpose-bound keyed hashing, send limits, attempt decisions. Pure, no database.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import type { PatientAuthPolicy } from "./patient-auth-policy";

export type OtpPurpose = "REGISTRATION" | "LOGIN" | "FORGOT_PASSWORD" | "PHONE_CHANGE";
export const OTP_PURPOSES: readonly OtpPurpose[] = ["REGISTRATION", "LOGIN", "FORGOT_PASSWORD", "PHONE_CHANGE"];

/** Exactly six digits (report 3.4). */
export const isOtpShape = (v: unknown): v is string => typeof v === "string" && /^\d{6}$/.test(v);

/** A fresh six-digit code from the system random source. Leading zeros kept. */
export const generateOtp = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

/**
 * Keyed hash of a code, bound to its own row AND its purpose: a hash copied to another row, or a code issued for registration
 * replayed as a login code, cannot verify. Same key family as the CNIC lookup, separate context label. The code is never stored.
 */
export const hashOtp = (keys: PatientProtectionKeys, otpId: string, purpose: OtpPurpose, code: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`patient-otp:v1:${otpId}:${purpose}:${code}`).digest();

export const otpHashMatches = (expected: Buffer, actual: Buffer): boolean => expected.length === actual.length && timingSafeEqual(expected, actual);

export type SendDecision = { ok: true } | { ok: false; reason: "COOLDOWN" | "HOURLY_LIMIT"; retryAfterSeconds: number };

/**
 * Whether a new OTP may be sent to a phone for a purpose. `recentSends` are the createdAt times of the OTP rows already sent to that phone
 * (any patient sharing it) in the last hour. Cooldown 60 s after the latest; at most `otpMaxSendsPerHour` per rolling hour.
 */
export function decideSend(recentSends: readonly Date[], now: Date, policy: PatientAuthPolicy): SendDecision {
  const hourAgo = now.getTime() - 3600_000;
  const inHour = recentSends.map((d) => d.getTime()).filter((t) => t > hourAgo).sort((a, b) => a - b);
  if (inHour.length) {
    const last = inHour[inHour.length - 1]!;
    const wait = last + policy.otpResendCooldownSeconds * 1000 - now.getTime();
    if (wait > 0) return { ok: false, reason: "COOLDOWN", retryAfterSeconds: Math.ceil(wait / 1000) };
  }
  if (inHour.length >= policy.otpMaxSendsPerHour) {
    const oldest = inHour[inHour.length - policy.otpMaxSendsPerHour]!;
    return { ok: false, reason: "HOURLY_LIMIT", retryAfterSeconds: Math.max(1, Math.ceil((oldest + 3600_000 - now.getTime()) / 1000)) };
  }
  return { ok: true };
}

export interface OtpRow {
  purpose: OtpPurpose;
  otpHash: Buffer;
  attempts: number;
  expiresAt: Date;
  isUsed: boolean;
}
export type OtpOutcome =
  | { result: "OK" }
  /** EXPIRED / USED / WRONG_PURPOSE / TOO_MANY_ATTEMPTS: nothing is counted, the code can never work. */
  | { result: "EXPIRED" | "USED" | "WRONG_PURPOSE" | "TOO_MANY_ATTEMPTS" }
  /** WRONG: one more failure. `invalidate` is true when this failure used up the last allowed try (report: OTP invalidated). */
  | { result: "WRONG"; attempts: number; invalidate: boolean };

/**
 * One verification attempt. Order matters: purpose first (a code for another purpose is refused and not counted against this one),
 * then used, expired, attempts already exhausted, and only then the comparison.
 */
export function evaluateOtpAttempt(row: OtpRow, expectedPurpose: OtpPurpose, submittedHash: Buffer, now: Date, policy: PatientAuthPolicy): OtpOutcome {
  if (row.purpose !== expectedPurpose) return { result: "WRONG_PURPOSE" };
  if (row.isUsed) return { result: "USED" };
  if (row.expiresAt.getTime() <= now.getTime()) return { result: "EXPIRED" };
  if (row.attempts >= policy.otpMaxAttempts) return { result: "TOO_MANY_ATTEMPTS" };
  if (otpHashMatches(row.otpHash, submittedHash)) return { result: "OK" };
  const attempts = row.attempts + 1;
  return { result: "WRONG", attempts, invalidate: attempts >= policy.otpMaxAttempts };
}
