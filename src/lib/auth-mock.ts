// TEMPORARY MOCK for the M01 login UI. Replace with the real M01 staff-login command (T-04 item d).
// Synthetic data only. Never ships to production.
export type LoginResult =
  | { ok: true }
  | { ok: false; code: "INVALID_INPUT" | "INVALID_CREDENTIALS" | "ACCOUNT_LOCKED" | "ACCOUNT_SUSPENDED"; message: string };

const GENERIC =
  "The email or password is not correct, or this account cannot sign in. If this continues, contact your hospital administrator.";

const MESSAGES = {
  INVALID_INPUT: "Enter your email and password.",
  // One generic message for all three, so a failed login never reveals whether the account exists, is locked or is suspended (D-23).
  INVALID_CREDENTIALS: GENERIC,
  ACCOUNT_LOCKED: GENERIC,
  ACCOUNT_SUSPENDED: GENERIC,
} as const;

const fail = (code: keyof typeof MESSAGES): LoginResult => ({ ok: false, code, message: MESSAGES[code] });

export async function mockStaffLogin(email: string, password: string): Promise<LoginResult> {
  if (process.env.NODE_ENV === "production") throw new Error("mockStaffLogin must not run in production");
  if (!email.trim() || !password) return fail("INVALID_INPUT");
  const e = email.trim().toLowerCase();
  if (e === "locked@kp-hms.test") return fail("ACCOUNT_LOCKED");
  if (e === "suspended@kp-hms.test") return fail("ACCOUNT_SUSPENDED");
  if (e === "staff@kp-hms.test" && password === "demo-password") return { ok: true };
  return fail("INVALID_CREDENTIALS");
}
