// Patient authentication settings (PA-2, D-47..D-52). Numbers the PM report FIXES are the defaults (marked REPORT); numbers the report leaves open
// are dev placeholders and production must supply them (marked OPEN). Injected into commands, never hard-coded inside one.
export interface PatientAuthPolicy {
  // OTP (report 3.4). REPORT: 6 digits, 5 minutes, 3 wrong tries, 60 s cooldown. "3 per hour" is "subject to approved configuration".
  otpLength: 6;
  otpValidSeconds: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
  otpMaxSendsPerHour: number;
  // Lockout (report 3.7): REPORT default 5 failures / 15 minutes, "subject to final security configuration".
  maxFailedAttempts: number;
  lockoutSeconds: number;
  // Tokens and sessions: OPEN (the report asks for "short-lived", gives no numbers).
  setupTokenValidSeconds: number;
  resetTokenValidSeconds: number;
  accessTokenValidSeconds: number;
  refreshTokenValidSeconds: number;
  /** Absolute cap on a session, however often it is refreshed. OPEN. */
  sessionMaxSeconds: number;
  // Pending registration cleanup (report 3.6): REPORT 24 hours, "subject to the approved retention policy".
  pendingRetentionSeconds: number;
  /** C-4 (D-77): how long a staff-issued recovery code works. Dev placeholder; env PATIENT_ASSISTED_RECOVERY_SECONDS. */
  assistedRecoveryValidSeconds: number;
  // Password (OPEN: the report names only Argon2id).
  passwordMinLength: number;
}

/** DEV ONLY placeholders for the OPEN values. Not approved policy. */
export const DEV_PATIENT_AUTH_POLICY: PatientAuthPolicy = {
  otpLength: 6,
  otpValidSeconds: 300,
  otpMaxAttempts: 3,
  otpResendCooldownSeconds: 60,
  otpMaxSendsPerHour: 3,
  maxFailedAttempts: 5,
  lockoutSeconds: 900,
  setupTokenValidSeconds: 600,
  resetTokenValidSeconds: 600,
  accessTokenValidSeconds: 600,
  refreshTokenValidSeconds: 7 * 86400,
  sessionMaxSeconds: 30 * 86400,
  pendingRetentionSeconds: 24 * 3600,
  assistedRecoveryValidSeconds: 1800,
  passwordMinLength: 12,
};

const OPEN_VALUES = [
  ["PATIENT_SETUP_TOKEN_SECONDS", "setupTokenValidSeconds"],
  ["PATIENT_RESET_TOKEN_SECONDS", "resetTokenValidSeconds"],
  ["PATIENT_ACCESS_TOKEN_SECONDS", "accessTokenValidSeconds"],
  ["PATIENT_REFRESH_TOKEN_SECONDS", "refreshTokenValidSeconds"],
  ["PATIENT_SESSION_MAX_SECONDS", "sessionMaxSeconds"],
  ["PATIENT_PASSWORD_MIN_LENGTH", "passwordMinLength"],
] as const;
const REPORT_VALUES = [
  ["PATIENT_OTP_VALID_SECONDS", "otpValidSeconds"],
  ["PATIENT_OTP_MAX_ATTEMPTS", "otpMaxAttempts"],
  ["PATIENT_OTP_RESEND_COOLDOWN_SECONDS", "otpResendCooldownSeconds"],
  ["PATIENT_OTP_MAX_SENDS_PER_HOUR", "otpMaxSendsPerHour"],
  ["PATIENT_LOGIN_MAX_FAILED_ATTEMPTS", "maxFailedAttempts"],
  ["PATIENT_LOGIN_LOCKOUT_SECONDS", "lockoutSeconds"],
  ["PATIENT_PENDING_RETENTION_SECONDS", "pendingRetentionSeconds"],
  ["PATIENT_ASSISTED_RECOVERY_SECONDS", "assistedRecoveryValidSeconds"],
] as const;

const positiveInt = (name: string, v: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} must be a positive whole number`);
  return n;
};

/** Environment override per value. In production every OPEN value must be set; REPORT values fall back to the report's numbers. */
export function loadPatientAuthPolicy(env: Record<string, string | undefined> = process.env): PatientAuthPolicy {
  const out: Record<string, number> = { ...DEV_PATIENT_AUTH_POLICY };
  const missing: string[] = [];
  for (const [envName, key] of OPEN_VALUES) {
    const v = env[envName];
    if (v) out[key] = positiveInt(envName, v);
    else if (env.NODE_ENV === "production") missing.push(envName);
  }
  for (const [envName, key] of REPORT_VALUES) {
    const v = env[envName];
    if (v) out[key] = positiveInt(envName, v);
  }
  if (missing.length) throw new Error(`${missing.join(", ")} must be set in production (approved policy values)`);
  return out as unknown as PatientAuthPolicy;
}
