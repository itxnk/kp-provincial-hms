/**
 * Lockout settings. The approved values are not in the config catalogue yet, so they are injected, never hard-coded
 * inside a command. Production must supply them (D-29); only non-production falls back to a labelled dev placeholder.
 */
export interface LoginPolicy {
  maxFailedAttempts: number;
  lockoutSeconds: number;
}

/** DEV ONLY placeholder. Not an approved policy value. */
export const DEV_LOGIN_POLICY: LoginPolicy = { maxFailedAttempts: 5, lockoutSeconds: 900 };

const positiveInt = (name: string, v: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} must be a positive whole number`);
  return n;
};

export function loadLoginPolicy(env: Record<string, string | undefined> = process.env): LoginPolicy {
  const max = env.LOGIN_MAX_FAILED_ATTEMPTS;
  const secs = env.LOGIN_LOCKOUT_SECONDS;
  if (max && secs) {
    return { maxFailedAttempts: positiveInt("LOGIN_MAX_FAILED_ATTEMPTS", max), lockoutSeconds: positiveInt("LOGIN_LOCKOUT_SECONDS", secs) };
  }
  if (env.NODE_ENV === "production") {
    throw new Error("LOGIN_MAX_FAILED_ATTEMPTS and LOGIN_LOCKOUT_SECONDS must be set in production (approved policy values)");
  }
  return DEV_LOGIN_POLICY;
}
