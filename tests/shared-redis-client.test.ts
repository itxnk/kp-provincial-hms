// getRedisClient: which environments get a shared client, and the first-connection wait. ioredis is faked; no Redis server is needed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeRedisInstance = {
  status: string;
  evalCalls: unknown[][];
  quitCalls: number;
  url: string;
  options: Record<string, unknown>;
  emit(event: string, ...a: unknown[]): boolean;
  listenerCount(event: string): number;
};
const { FakeRedis, created } = await vi.hoisted(async () => {
  const { EventEmitter } = await import("node:events");
  const created: unknown[] = [];
  class FakeRedis extends EventEmitter {
    status = "wait";
    evalCalls: unknown[][] = [];
    quitCalls = 0;
    constructor(public url: string, public options: Record<string, unknown>) {
      super();
      created.push(this);
    }
    async eval(...args: unknown[]) {
      this.evalCalls.push(args);
      return "result";
    }
    async quit() {
      this.quitCalls++;
      return "OK";
    }
  }
  return { FakeRedis, created };
});
vi.mock("ioredis", () => ({ default: FakeRedis }));
const made = created as FakeRedisInstance[];

import { getRedisClient } from "../src/shared/redis-client";

const g = globalThis as unknown as { __kpRedis?: unknown };
beforeEach(() => {
  made.length = 0;
  delete g.__kpRedis;
  vi.useRealTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("getRedisClient: when there is no URL", () => {
  it("returns null in development and test, so callers use the in-memory limiter", () => {
    expect(getRedisClient({ NODE_ENV: "test" })).toBeNull();
    expect(getRedisClient({ NODE_ENV: "development", REDIS_URL: "   " })).toBeNull();
    expect(made).toHaveLength(0);
  });

  it("throws in production: a per-process counter must not stand in for the shared one", () => {
    expect(() => getRedisClient({ NODE_ENV: "production" })).toThrow(/REDIS_URL must be set in production/);
  });
});

describe("getRedisClient: with a URL", () => {
  it("creates one shared client that fails fast and cannot crash the process on an error event", () => {
    const a = getRedisClient({ NODE_ENV: "test", REDIS_URL: " redis://x:6379 " });
    const b = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x:6379" });
    expect(made).toHaveLength(1);
    expect(made[0]!.url).toBe("redis://x:6379");
    expect(made[0]!.options).toMatchObject({ maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 2000, commandTimeout: 1000 });
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(() => made[0]!.emit("error", new Error("down"))).not.toThrow();
  });

  it("sends a command at once when the client is ready", async () => {
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    made[0]!.status = "ready";
    expect(await client.eval("return 1", 1, "k", "a")).toBe("result");
    expect(made[0]!.evalCalls).toEqual([["return 1", 1, "k", "a"]]);
  });

  it("lets a command fail fast when the connection was lost (it does not wait)", async () => {
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    made[0]!.status = "reconnecting";
    await client.eval("s", 0);
    expect(made[0]!.evalCalls).toHaveLength(1);
  });

  it.each(["wait", "connecting", "connect"])("waits for the first connection while the status is %s, and goes on when it is ready", async (status) => {
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    made[0]!.status = status;
    const pending = client.eval("s", 0);
    await Promise.resolve();
    expect(made[0]!.evalCalls).toHaveLength(0);
    made[0]!.emit("ready");
    await pending;
    expect(made[0]!.evalCalls).toHaveLength(1);
    expect(made[0]!.listenerCount("ready")).toBe(0);
  });

  it.each(["close", "end"])("stops waiting when the connection reports %s", async (event) => {
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    const pending = client.eval("s", 0);
    made[0]!.emit(event);
    await pending;
    expect(made[0]!.evalCalls).toHaveLength(1);
  });

  it("stops waiting after the connect timeout", async () => {
    vi.useFakeTimers();
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    const pending = client.eval("s", 0);
    await vi.advanceTimersByTimeAsync(2000);
    await pending;
    expect(made[0]!.evalCalls).toHaveLength(1);
  });

  it("quits the shared client", async () => {
    const client = getRedisClient({ NODE_ENV: "test", REDIS_URL: "redis://x" })!;
    await client.quit();
    expect(made[0]!.quitCalls).toBe(1);
  });
});
