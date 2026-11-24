// C-3: the Redis-backed limiters, run against a REAL Redis (REDIS_URL, default redis://localhost:6379; `npm run db:up` starts one).
import Redis from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRedisRateLimiter } from "@/shared/rate-limit";
import { getRedisClient } from "@/shared/redis-client";
import { hitWindow } from "@/shared/redis-window";
import { createAtomicRedisPortalStore, enforceIp, enforcePatient, PORTAL_LIMITS } from "@/lib/patient-portal/limiter";

const URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const P = `kp:test:${process.pid}:${Date.now()}:`;
let redis: Redis;
let n = 0;
const key = () => `k${++n}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  redis = new Redis(URL);
  await redis.ping();
});
afterAll(async () => {
  const keys = await redis.keys(`${P}*`);
  if (keys.length) await redis.del(...keys);
  await redis.quit();
});

describe("hitWindow (atomic fixed window)", () => {
  it("counts up, always sets an expiry on the first hit", async () => {
    const k = `${P}${key()}`;
    expect((await hitWindow(redis, k, 30)).count).toBe(1);
    expect((await hitWindow(redis, k, 30)).count).toBe(2);
    const ttl = await redis.pttl(k);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30_000);
  });
  it("repairs a key that lost its expiry, so a window can never become permanent", async () => {
    const k = `${P}${key()}`;
    await hitWindow(redis, k, 30);
    await redis.persist(k);
    expect(await redis.pttl(k)).toBe(-1);
    const r = await hitWindow(redis, k, 30);
    expect(r.count).toBe(2);
    expect(await redis.pttl(k)).toBeGreaterThan(0);
  });
  it("starts a new window after the expiry", async () => {
    const k = `${P}${key()}`;
    await hitWindow(redis, k, 1);
    await hitWindow(redis, k, 1);
    await sleep(1200);
    expect((await hitWindow(redis, k, 1)).count).toBe(1);
  });
  it("is atomic: 60 parallel hits give exactly the counts 1..60", async () => {
    const k = `${P}${key()}`;
    const counts = (await Promise.all(Array.from({ length: 60 }, () => hitWindow(redis, k, 30)))).map((r) => r.count).sort((a, b) => a - b);
    expect(counts).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
  });
});

describe("createRedisRateLimiter (shared RateLimiter port)", () => {
  it("allows `max` attempts, then refuses, per key", async () => {
    const l = createRedisRateLimiter(redis, P);
    const a = key();
    const b = key();
    const got = [];
    for (let i = 0; i < 5; i++) got.push(await l.allow(a, 3, 30));
    expect(got).toEqual([true, true, true, false, false]);
    expect(await l.allow(b, 3, 30)).toBe(true);
  });
  it("12 parallel attempts with max 5: exactly 5 pass", async () => {
    const l = createRedisRateLimiter(redis, P);
    const k = key();
    const r = await Promise.all(Array.from({ length: 12 }, () => l.allow(k, 5, 30)));
    expect(r.filter(Boolean)).toHaveLength(5);
  });
  it("two limiter instances (two servers) share one counter", async () => {
    const other = new Redis(URL);
    try {
      const l1 = createRedisRateLimiter(redis, P);
      const l2 = createRedisRateLimiter(other, P);
      const k = key();
      expect(await l1.allow(k, 2, 30)).toBe(true);
      expect(await l2.allow(k, 2, 30)).toBe(true);
      expect(await l1.allow(k, 2, 30)).toBe(false);
      expect(await l2.allow(k, 2, 30)).toBe(false);
    } finally {
      await other.quit();
    }
  });
  it("FAILS CLOSED: an unreachable Redis refuses and does not throw", async () => {
    const dead = new Redis("redis://127.0.0.1:1", { lazyConnect: true, maxRetriesPerRequest: 0, enableOfflineQueue: false, retryStrategy: () => null });
    dead.on("error", () => {});
    const l = createRedisRateLimiter(dead, P);
    expect(await l.allow(key(), 1000, 60)).toBe(false);
    dead.disconnect();
  });
});

describe("createAtomicRedisPortalStore (patient portal)", () => {
  it("refuses over the limit with Retry-After >= 1 and at most the window", async () => {
    const store = createAtomicRedisPortalStore(redis, P);
    const k = key();
    let last = await store.hit(k, 2, 20);
    last = await store.hit(k, 2, 20);
    expect(last.allowed).toBe(true);
    last = await store.hit(k, 2, 20);
    expect(last.allowed).toBe(false);
    expect(last.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(last.retryAfterSeconds).toBeLessThanOrEqual(20);
  });
  it("enforcePatient uses the route's V1.2 limit and a broken store is a 429, not a free pass", async () => {
    const store = createAtomicRedisPortalStore(redis, P);
    const pid = `pat-${key()}`;
    const max = PORTAL_LIMITS["profile.update"].max;
    for (let i = 0; i < max; i++) expect((await enforcePatient(store, pid, "profile.update")).allowed).toBe(true);
    const d = await enforcePatient(store, pid, "profile.update");
    expect(d.allowed).toBe(false);
    const broken = createAtomicRedisPortalStore({ eval: async () => { throw new Error("down"); } }, P);
    expect(await enforceIp(broken, "1.2.3.4")).toMatchObject({ allowed: false, by: "ip" });
    expect(await enforcePatient(broken, pid, "profile.update")).toMatchObject({ allowed: false, by: "patient" });
  });
  it("rejects a malformed script reply", async () => {
    const odd = createAtomicRedisPortalStore({ eval: async () => "nope" }, P);
    await expect(odd.hit("x", 1, 1)).rejects.toThrow();
  });
});

describe("getRedisClient (configuration)", () => {
  it("no REDIS_URL: null in development and test", () => {
    expect(getRedisClient({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBeNull();
    expect(getRedisClient({ NODE_ENV: "test", REDIS_URL: "  " } as NodeJS.ProcessEnv)).toBeNull();
  });
  it("no REDIS_URL in production: throws (no silent per-process fallback)", () => {
    expect(() => getRedisClient({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/REDIS_URL/);
  });
});
