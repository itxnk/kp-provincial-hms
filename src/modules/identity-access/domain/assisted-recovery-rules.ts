// Hospital-assisted recovery rules (C-4, D-77). Pure, no database. A staff member verifies the patient in person and hands over a one-time code;
// only a keyed hash of it is stored. The code is bound to its own row, so a hash copied to another row cannot verify.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import type { PatientAuthPolicy } from "./patient-auth-policy";

/** Reasons the staff member picks from. The list is a PROPOSAL (D-77); the owner confirms it. */
export const ASSISTED_RECOVERY_REASONS = ["PHONE_LOST", "PHONE_CHANGED", "PHONE_NOT_RECEIVING", "OTHER"] as const;
export type AssistedRecoveryReason = (typeof ASSISTED_RECOVERY_REASONS)[number];
export const isAssistedRecoveryReason = (v: unknown): v is AssistedRecoveryReason => typeof v === "string" && (ASSISTED_RECOVERY_REASONS as readonly string[]).includes(v);

/** Eight digits: longer than a phone OTP because it is valid for longer and has no sender-side cooldown. */
export const isRecoveryCodeShape = (v: unknown): v is string => typeof v === "string" && /^\d{8}$/.test(v);
export const generateRecoveryCode = (): string => String(randomInt(0, 100_000_000)).padStart(8, "0");

export const hashRecoveryCode = (keys: PatientProtectionKeys, recoveryId: string, code: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`patient-assisted-recovery:v1:${recoveryId}:${code}`).digest();
export const recoveryHashMatches = (expected: Buffer, actual: Buffer): boolean => expected.length === actual.length && timingSafeEqual(expected, actual);

/** Staff may issue at most this many codes per hour each (a ceiling against misuse, not a patient limit). */
export const ISSUE_PER_STAFF_PER_HOUR = 30;

export interface RecoveryRow {
  codeHash: Buffer;
  attempts: number;
  expiresAt: Date;
  usedAt: Date | null;
  invalidatedAt: Date | null;
}
export type RecoveryOutcome =
  | { result: "OK" }
  | { result: "EXPIRED" | "USED" | "INVALIDATED" | "TOO_MANY_ATTEMPTS" }
  | { result: "WRONG"; attempts: number; invalidate: boolean };

/** One attempt. Same shape as the phone OTP: the third wrong try (policy.otpMaxAttempts) invalidates the code. */
export function evaluateRecoveryAttempt(row: RecoveryRow, submittedHash: Buffer, now: Date, policy: PatientAuthPolicy): RecoveryOutcome {
  if (row.usedAt) return { result: "USED" };
  if (row.invalidatedAt) return { result: "INVALIDATED" };
  if (row.expiresAt.getTime() <= now.getTime()) return { result: "EXPIRED" };
  if (row.attempts >= policy.otpMaxAttempts) return { result: "TOO_MANY_ATTEMPTS" };
  if (recoveryHashMatches(row.codeHash, submittedHash)) return { result: "OK" };
  const attempts = row.attempts + 1;
  return { result: "WRONG", attempts, invalidate: attempts >= policy.otpMaxAttempts };
}
