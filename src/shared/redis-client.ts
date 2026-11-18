// Server-only. One shared Redis connection per process, used for rate limiting.
import Redis from "ioredis";
import type { RedisEval } from "./redis-window";

const g = globalThis as unknown as { __kpRedis?: Redis };

/**
 * REDIS_URL set   -> a lazily created, shared client (commands fail fast when Redis is down, so the limiter can fail closed).
 * REDIS_URL unset -> null in development and test (callers fall back to the in-memory limiter);
 *                    in production it throws: a per-process counter must not silently stand in for the shared one.
 */
export function getRedisClient(env: NodeJS.ProcessEnv = process.env): (RedisEval & { quit(): Promise<unknown> }) | null {
  const url = env.REDIS_URL?.trim();
  if (!url) {
    if (env.NODE_ENV === "production") throw new Error("REDIS_URL must be set in production (rate limits need a shared store)");
    return null;
  }
  g.__kpRedis ??= new Redis(url, {
    lazyConnect: false,
    maxRetriesPerRequest: 1, // a command on a dead connection errors after one retry instead of hanging a request
    enableOfflineQueue: false, // no queueing while disconnected: fail now, the limiter treats it as "refuse"
    connectTimeout: 2000,
    commandTimeout: 1000,
  });
  g.__kpRedis.on("error", () => {
    /* handled per command (the limiter fails closed); this only stops an unhandled 'error' event from crashing the process */
  });
  return g.__kpRedis;
}
