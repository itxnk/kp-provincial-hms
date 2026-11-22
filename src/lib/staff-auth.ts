// Server-side wiring shared by the sign-in and recovery actions (D-45, D-46). Server-only: never import from a client component.
import { headers } from "next/headers";
import { createMemoryRateLimiter, createRedisRateLimiter, type RateLimiter } from "@/shared/rate-limit";
import { getRedisClient } from "@/shared/redis-client";
import { createResetCodeSender, devStaffMfaCode, loadLoginPolicy, loadResetPolicy, loadStaffIdentityKeys, loadStaffMfaKeys, type ResetCodeSender, type ResetPolicy, type StaffIdentityKeys, type StaffMfaDeps, type StaffMfaKeys } from "@/modules/identity-access";
import { getTxRunner } from "@/shared/db";
import { sessionSecret } from "./session";

/** Keys for the keyed CNIC lookup. Throws in production when they are not configured (the commands cannot run without them). */
let keys: StaffIdentityKeys | undefined;
export const getIdentityKeys = (): StaffIdentityKeys => (keys ??= loadStaffIdentityKeys());

/**
 * One limiter per process, backed by Redis when REDIS_URL is set (shared by every server instance; fails closed when Redis is down).
 * Without REDIS_URL, development and test use the in-memory limiter; production refuses to start without Redis (see getRedisClient).
 */
const globalForLimiter = globalThis as unknown as { __kpRateLimiter?: RateLimiter };
export const getRateLimiter = (): RateLimiter => {
  if (!globalForLimiter.__kpRateLimiter) {
    const redis = getRedisClient();
    globalForLimiter.__kpRateLimiter = redis ? createRedisRateLimiter(redis) : createMemoryRateLimiter();
  }
  return globalForLimiter.__kpRateLimiter;
};

/**
 * The caller's address for the per-client limits. It comes from the proxy's `x-forwarded-for` header, which only a trusted reverse proxy
 * can be relied on to set: the deployment must overwrite it at the edge, otherwise a caller can invent a new value for every attempt.
 */
export async function getClientKey(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

export const getResetPolicy = (): ResetPolicy => loadResetPolicy();

/** C-7: real email when EMAIL_PROVIDER=http, else the DEV sender (prints the code; refuses to run in production). */
let sender: ResetCodeSender | undefined;
export const getResetCodeSender = (): ResetCodeSender => (sender ??= createResetCodeSender());

/** Keys for staff MFA (C-8). Throws in production when STAFF_MFA_ENC_KEY / STAFF_MFA_HMAC_KEY are not set. */
let mfaKeys: StaffMfaKeys | undefined;
export const getMfaKeys = (): StaffMfaKeys => (mfaKeys ??= loadStaffMfaKeys());

/** `deps` for the second step of a staff sign-in (verifyStaffMfa and the enrolment commands). */
export const getStaffMfaDeps = (): StaffMfaDeps => ({ db: getTxRunner(), keys: getMfaKeys(), sessionSecret: sessionSecret(), policy: loadLoginPolicy(), limiter: getRateLimiter() });

/**
 * DEVELOPMENT ONLY (STAFF_MFA_DEV_ECHO=true; ignored in production): prints the current authenticator code to the server terminal, so no phone is needed.
 * The code goes to the terminal only, never to the page, the audit or the database.
 */
export async function echoDevMfaCode(challengeToken: string): Promise<void> {
  if (process.env.NODE_ENV === "production" || process.env.STAFF_MFA_DEV_ECHO !== "true") return;
  const code = await devStaffMfaCode(getStaffMfaDeps(), challengeToken);
  if (code) console.log(`[DEV staff MFA] current code: ${code} (changes every 30 seconds)`);
}
