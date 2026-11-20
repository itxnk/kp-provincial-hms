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
  if (!g.__kpRedis) {
    const client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: 1, // a command on a dead connection errors after one retry instead of hanging a request
      enableOfflineQueue: false, // no queueing while disconnected: fail now, the limiter treats it as "refuse"
      connectTimeout: 2000,
      commandTimeout: 1000,
    });
    client.on("error", () => {
      /* handled per command (the limiter fails closed); this only stops an unhandled 'error' event from crashing the process */
    });
    g.__kpRedis = client;
  }
  return withConnectionWait(g.__kpRedis);
}

/**
 * With enableOfflineQueue=false, a command sent while the very first connection is still being made fails at once. The limiter fails closed,
 * so the first request after a server start would be refused with 429 for no reason. Wait (up to the connect timeout) ONLY while the client is
 * still connecting for the first time; a client that is reconnecting after a loss (Redis really down) still fails fast.
 */
function withConnectionWait(client: Redis): RedisEval & { quit(): Promise<unknown> } {
  const waitUntilReady = (): Promise<void> => {
    if (client.status === "ready") return Promise.resolve();
    if (client.status !== "wait" && client.status !== "connecting" && client.status !== "connect") return Promise.resolve(); // let the command fail fast
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        client.off("ready", done);
        client.off("close", done);
        client.off("end", done);
        resolve();
      };
      const timer = setTimeout(done, 2000);
      client.once("ready", done);
      client.once("close", done);
      client.once("end", done);
    });
  };
  return {
    async eval(script, numKeys, ...args) {
      await waitUntilReady();
      return client.eval(script, numKeys, ...args);
    },
    quit: () => client.quit(),
  };
}
