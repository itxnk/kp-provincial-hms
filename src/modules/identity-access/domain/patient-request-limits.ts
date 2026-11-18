// Request limits for the public patient endpoints (report 7: "rate limiting on lookup, registration, login and OTP endpoints"). The report gives NO numbers
// for these (ROADMAP question 5), so every value is a DEV placeholder and production must supply them. The OTP cooldown / per-hour numbers are separate:
// they are fixed by the report and live in PatientAuthPolicy.
export interface PatientRequestLimits {
  windowSeconds: number;
  lookupPerClient: number;
  registerPerClient: number;
  registerPerCnic: number;
  verifyPerClient: number;
  verifyPerCnic: number;
  setPasswordPerClient: number;
  // PA-4 (D-51). Per-CNIC login numbers must stay ABOVE the account lockout count so the lock, not the throttle, is what stops a guesser.
  loginPerClient: number;
  loginPerCnic: number;
  loginOtpRequestPerClient: number;
  loginOtpVerifyPerClient: number;
  loginOtpVerifyPerCnic: number;
  refreshPerClient: number;
  // PA-5 recovery (D-58). The per-CNIC send limits (cooldown, per hour) come from PatientAuthPolicy, as for registration and login codes.
  forgotPerClient: number;
  forgotVerifyPerClient: number;
  forgotVerifyPerCnic: number;
  resetPerClient: number;
}
/** PM Patient Dashboard V1.2 section 2 / section 6 (D-67): refresh is limited per PATIENT ID, 10 per minute, checked after the IP limit. Fixed by the PM, so not an env value. */
export const PATIENT_REFRESH_LIMIT = { max: 10, windowSeconds: 60 } as const;
export const DEV_PATIENT_REQUEST_LIMITS: PatientRequestLimits = {
  windowSeconds: 3600,
  lookupPerClient: 60,
  registerPerClient: 10,
  registerPerCnic: 5,
  verifyPerClient: 30,
  verifyPerCnic: 20,
  setPasswordPerClient: 20,
  loginPerClient: 30,
  loginPerCnic: 20,
  loginOtpRequestPerClient: 20,
  loginOtpVerifyPerClient: 30,
  loginOtpVerifyPerCnic: 20,
  refreshPerClient: 120,
  forgotPerClient: 20,
  forgotVerifyPerClient: 30,
  forgotVerifyPerCnic: 20,
  resetPerClient: 20,
};
const NAMES = [
  ["PATIENT_LIMIT_WINDOW_SECONDS", "windowSeconds"],
  ["PATIENT_LIMIT_LOOKUP_PER_CLIENT", "lookupPerClient"],
  ["PATIENT_LIMIT_REGISTER_PER_CLIENT", "registerPerClient"],
  ["PATIENT_LIMIT_REGISTER_PER_CNIC", "registerPerCnic"],
  ["PATIENT_LIMIT_VERIFY_PER_CLIENT", "verifyPerClient"],
  ["PATIENT_LIMIT_VERIFY_PER_CNIC", "verifyPerCnic"],
  ["PATIENT_LIMIT_SET_PASSWORD_PER_CLIENT", "setPasswordPerClient"],
  ["PATIENT_LIMIT_LOGIN_PER_CLIENT", "loginPerClient"],
  ["PATIENT_LIMIT_LOGIN_PER_CNIC", "loginPerCnic"],
  ["PATIENT_LIMIT_LOGIN_OTP_REQUEST_PER_CLIENT", "loginOtpRequestPerClient"],
  ["PATIENT_LIMIT_LOGIN_OTP_VERIFY_PER_CLIENT", "loginOtpVerifyPerClient"],
  ["PATIENT_LIMIT_LOGIN_OTP_VERIFY_PER_CNIC", "loginOtpVerifyPerCnic"],
  ["PATIENT_LIMIT_REFRESH_PER_CLIENT", "refreshPerClient"],
  ["PATIENT_LIMIT_FORGOT_PER_CLIENT", "forgotPerClient"],
  ["PATIENT_LIMIT_FORGOT_VERIFY_PER_CLIENT", "forgotVerifyPerClient"],
  ["PATIENT_LIMIT_FORGOT_VERIFY_PER_CNIC", "forgotVerifyPerCnic"],
  ["PATIENT_LIMIT_RESET_PER_CLIENT", "resetPerClient"],
] as const;
export function loadPatientRequestLimits(env: Record<string, string | undefined> = process.env): PatientRequestLimits {
  const out: Record<string, number> = { ...DEV_PATIENT_REQUEST_LIMITS };
  const missing: string[] = [];
  for (const [name, key] of NAMES) {
    const v = env[name];
    if (v) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) throw new Error(`${name} must be a positive whole number`);
      out[key] = n;
    } else if (env.NODE_ENV === "production") missing.push(name);
  }
  if (missing.length) throw new Error(`${missing.join(", ")} must be set in production (approved policy values)`);
  return out as unknown as PatientRequestLimits;
}
