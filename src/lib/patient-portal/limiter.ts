// PD-1 (e): rate limiter v2 (PM V1.2 section 2). Pure apart from the optional Redis adapter, which talks to an injected minimal client.
// Order is fixed: the IP limit first (global 100/min), then the Patient ID limit of the route. A refusal carries Retry-After (seconds, >= 1).
// Fixed windows, counted atomically. A store that fails FAILS CLOSED for the patient limit and for the IP limit alike: the caller sees 429, never a free pass.

import { hitWindow, type RedisEval } from "@/shared/redis-window";

export interface WindowCheck {
  allowed: boolean;
  /** Seconds until the window ends; always >= 1 when `allowed` is false. */
  retryAfterSeconds: number;
}
export interface PortalLimiterStore {
  hit(key: string, max: number, windowSeconds: number): Promise<WindowCheck>;
}

/** V1.2 section 2, verbatim. Keys are the route names used by the handlers. */
export const PORTAL_LIMITS = {
  global: { max: 100, windowSeconds: 60 },
  "profile.update": { max: 5, windowSeconds: 60 },
  "appointments.book": { max: 10, windowSeconds: 60 },
  "appointments.cancel": { max: 10, windowSeconds: 60 },
  "notifications.write": { max: 30, windowSeconds: 60 },
  "auth.refresh": { max: 10, windowSeconds: 60 },
} as const;
export type PortalLimitName = Exclude<keyof typeof PORTAL_LIMITS, "global">;

export function createMemoryPortalStore(now: () => Date = () => new Date()): PortalLimiterStore {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    async hit(key, max, windowSeconds) {
      const t = now().getTime();
      if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      let b = buckets.get(key);
      if (!b || b.resetAt <= t) {
        b = { count: 0, resetAt: t + windowSeconds * 1000 };
        buckets.set(key, b);
      }
      b.count += 1;
      return { allowed: b.count <= max, retryAfterSeconds: Math.max(1, Math.ceil((b.resetAt - t) / 1000)) };
    },
  };
}

/** The small part of a Redis client the adapter needs (node-redis and ioredis can both satisfy it with a thin wrapper). */
export interface RedisLike {
  /** INCR the key and return the new value. */
  incr(key: string): Promise<number>;
  /** PEXPIRE key ms (only called on the first hit of a window). */
  pexpire(key: string, ms: number): Promise<unknown>;
  /** PTTL key: remaining ms, -1 = no expiry, -2 = missing. */
  pttl(key: string): Promise<number>;
}
export function createRedisPortalStore(redis: RedisLike, prefix = "kp:pd:rl:"): PortalLimiterStore {
  return {
    async hit(key, max, windowSeconds) {
      const k = `${prefix}${key}`;
      const count = await redis.incr(k);
      if (count === 1) await redis.pexpire(k, windowSeconds * 1000);
      let ttl = await redis.pttl(k);
      if (ttl < 0) {
        // The key lost its expiry (crash between INCR and PEXPIRE): repair it so a window can never become permanent.
        await redis.pexpire(k, windowSeconds * 1000);
        ttl = windowSeconds * 1000;
      }
      return { allowed: count <= max, retryAfterSeconds: Math.max(1, Math.ceil(ttl / 1000)) };
    },
  };
}

/** Atomic Redis store (one Lua step per hit). Throws when Redis fails; `enforceIp` / `enforcePatient` turn that into a refusal. */
export function createAtomicRedisPortalStore(redis: RedisEval, prefix = "kp:pd:rl:"): PortalLimiterStore {
  return {
    async hit(key, max, windowSeconds) {
      const { count, ttlMs } = await hitWindow(redis, `${prefix}${key}`, windowSeconds);
      return { allowed: count <= max, retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)) };
    },
  };
}

export type LimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number; by: "ip" | "patient" };
const REFUSED_STORE_DOWN: LimitDecision = { allowed: false, retryAfterSeconds: 60, by: "ip" };

export async function enforceIp(store: PortalLimiterStore, ip: string): Promise<LimitDecision> {
  try {
    const g = PORTAL_LIMITS.global;
    const r = await store.hit(`ip:${ip}`, g.max, g.windowSeconds);
    return r.allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: r.retryAfterSeconds, by: "ip" };
  } catch {
    return REFUSED_STORE_DOWN;
  }
}
export async function enforcePatient(store: PortalLimiterStore, patientId: string, route: PortalLimitName): Promise<LimitDecision> {
  try {
    const l = PORTAL_LIMITS[route];
    const r = await store.hit(`patient:${route}:${patientId}`, l.max, l.windowSeconds);
    return r.allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: r.retryAfterSeconds, by: "patient" };
  } catch {
    return { allowed: false, retryAfterSeconds: 60, by: "patient" };
  }
}
/** IP first; the patient bucket is not counted when the IP limit already refused, so a blocked address cannot burn a patient's quota. */
export async function enforceLimits(store: PortalLimiterStore, a: { ip: string; patientId?: string; route?: PortalLimitName }): Promise<LimitDecision> {
  const ip = await enforceIp(store, a.ip);
  if (!ip.allowed || !a.route || !a.patientId) return ip;
  return enforcePatient(store, a.patientId, a.route);
}
