// Patient password and lockout rules (PA-2, report 3.5/3.7, D-51). Pure. Hashing itself is the injected PasswordHasher (Argon2id, D-29).
import { ValidationError } from "@/shared/errors";
import type { PatientAuthPolicy } from "./patient-auth-policy";

const MAX_PASSWORD = 128; // bounds Argon2 work per request

/**
 * Length rules only (the approved patient password policy is open): at least `passwordMinLength`, at most 128, password and confirmation
 * equal, and not the patient's own CNIC digits. Never trimmed, never logged; messages never repeat the password.
 */
export function validateNewPassword(password: unknown, confirmation: unknown, policy: PatientAuthPolicy, cnic13?: string): string {
  if (typeof password !== "string" || password.length < policy.passwordMinLength || password.length > MAX_PASSWORD) {
    throw new ValidationError(`Password must be ${policy.passwordMinLength} to ${MAX_PASSWORD} characters`, { field: "password" });
  }
  if (password !== confirmation) throw new ValidationError("Password and confirmation do not match", { field: "confirmPassword" });
  if (cnic13 && password.replace(/[\s-]/g, "") === cnic13) throw new ValidationError("Password must not be your CNIC", { field: "password" });
  return password;
}

export interface LockState {
  failedAttemptCount: number;
  lockedUntil: Date | null;
}
export const isLocked = (s: LockState, now: Date): boolean => !!s.lockedUntil && s.lockedUntil.getTime() > now.getTime();

/** State after one wrong password. An expired lock starts a fresh count; reaching the limit sets the lock and resets the counter. */
export function afterFailure(s: LockState, now: Date, policy: PatientAuthPolicy): LockState {
  const base = s.lockedUntil && s.lockedUntil.getTime() <= now.getTime() ? 0 : s.failedAttemptCount;
  const count = base + 1;
  if (count >= policy.maxFailedAttempts) return { failedAttemptCount: 0, lockedUntil: new Date(now.getTime() + policy.lockoutSeconds * 1000) };
  return { failedAttemptCount: count, lockedUntil: s.lockedUntil && s.lockedUntil.getTime() > now.getTime() ? s.lockedUntil : null };
}

/** Success, a completed OTP login or a password reset clears the counter and the lock (report 3.8 step 10). */
export const afterSuccess = (): LockState => ({ failedAttemptCount: 0, lockedUntil: null });

/** The account may sign in with a password only when ACTIVE (report 3.6): pending, disabled or never-registered records cannot. */
export const canAuthenticate = (portalStatus: string | null, hasCredential: boolean): boolean => portalStatus === "ACTIVE" && hasCredential;
