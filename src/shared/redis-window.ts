/**
 * Fixed-window counter on Redis, done in ONE atomic server-side step (Lua): INCR, set the expiry on the first hit (or repair a key that
 * lost it), and read the remaining time. Nothing can interleave between those steps, so a crash can never leave a window without an expiry.
 * Used by the shared `RateLimiter` (staff and patient auth) and by the patient-portal limiter store.
 */
export interface RedisEval {
  /** ioredis-compatible: eval(script, numKeys, ...keysAndArgs). */
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>;
}

export const WINDOW_SCRIPT = `
local c = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if c == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {c, ttl}
`;

export interface WindowHit {
  count: number;
  /** Milliseconds until the window ends (>= 1). */
  ttlMs: number;
}

export async function hitWindow(redis: RedisEval, key: string, windowSeconds: number): Promise<WindowHit> {
  const r = await redis.eval(WINDOW_SCRIPT, 1, key, windowSeconds * 1000);
  if (!Array.isArray(r) || r.length < 2) throw new Error("unexpected reply from the rate limit script");
  const count = Number(r[0]);
  const ttlMs = Number(r[1]);
  if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) throw new Error("unexpected reply from the rate limit script");
  return { count, ttlMs: Math.max(1, ttlMs) };
}
