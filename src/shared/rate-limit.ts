import { hitWindow, type RedisEval } from "./redis-window";

/**
 * Attempt limiting by key (for example a client address or a hashed identifier). A port plus an in-memory adapter.
 * The in-memory adapter counts per process only: with more than one server instance it must be replaced by a shared store
 * (Redis is already in docker-compose). Fixed windows: simple and predictable, not a sliding window.
 */
export interface RateLimiter {
  /** Records one attempt for `key`. Returns true while the attempts in the current window are at most `max`. */
  allow(key: string, max: number, windowSeconds: number): Promise<boolean>;
}

export function createMemoryRateLimiter(now: () => Date = () => new Date()): RateLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    async allow(key, max, windowSeconds) {
      const t = now().getTime();
      if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      let b = buckets.get(key);
      if (!b || b.resetAt <= t) {
        b = { count: 0, resetAt: t + windowSeconds * 1000 };
        buckets.set(key, b);
      }
      b.count += 1;
      return b.count <= max;
    },
  };
}

/**
 * Shared limiter over Redis (one counter for all server instances). Same contract as the memory adapter. FAILS CLOSED: if Redis cannot be
 * reached the attempt is refused (`allow` returns false) and nothing is thrown, so a broken store never turns into a free pass.
 */
export function createRedisRateLimiter(redis: RedisEval, prefix = "kp:rl:"): RateLimiter {
  return {
    async allow(key, max, windowSeconds) {
      try {
        const { count } = await hitWindow(redis, `${prefix}${key}`, windowSeconds);
        return count <= max;
      } catch {
        return false;
      }
    },
  };
}
