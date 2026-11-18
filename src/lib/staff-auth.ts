// Server-side wiring shared by the sign-in and recovery actions (D-45, D-46). Server-only: never import from a client component.
import { headers } from "next/headers";
import { createMemoryRateLimiter, createRedisRateLimiter, type RateLimiter } from "@/shared/rate-limit";
import { getRedisClient } from "@/shared/redis-client";
import { createSimulatedResetCodeSender, loadResetPolicy, loadStaffIdentityKeys, type ResetCodeSender, type ResetPolicy, type StaffIdentityKeys } from "@/modules/identity-access";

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

/** DEV ONLY until an email provider is chosen: prints the code in the server log and refuses to run in production. */
let sender: ResetCodeSender | undefined;
export const getResetCodeSender = (): ResetCodeSender => (sender ??= createSimulatedResetCodeSender());
