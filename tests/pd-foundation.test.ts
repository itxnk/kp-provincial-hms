// PD-1: the Patient Dashboard foundation (envelope, list query, limiter, guard, ownership). Pure: no database, the session check is stubbed.
// The session rules themselves are tested in pa-login / pa-e2e; this file proves what PD-1 adds on top.
import { describe, expect, it, vi } from "vitest";
import { errorBody, listBody, listMeta, successBody } from "@/lib/patient-portal/envelope";
import { DEFAULT_LIMIT, MAX_LIMIT, parseListQuery, RESOURCE_LISTS } from "@/lib/patient-portal/list-query";
import { createMemoryPortalStore, createRedisPortalStore, enforceLimits, PORTAL_LIMITS, type RedisLike } from "@/lib/patient-portal/limiter";
import { notFound, ownedOrNull, requirePatient, type PortalDeps } from "@/lib/patient-portal/guard";

const q = (s: string) => new URLSearchParams(s);
const ORIGIN = "https://portal.example.pk";

describe("envelope (V1.2 s.1)", () => {
  it("success has no meta unless it is a list", () => {
    expect(successBody({ a: 1 })).toEqual({ success: true, data: { a: 1 } });
    expect(successBody({}, "Saved")).toEqual({ success: true, message: "Saved", data: {} });
    expect("meta" in successBody([1, 2])).toBe(false);
    expect(listBody([1], listMeta(1, 10, 11))).toEqual({ success: true, data: [1], meta: { page: 1, limit: 10, total: 11, pages: 2 } });
  });
  it("meta.pages is 0 for an empty list and rounds up", () => {
    expect(listMeta(1, 10, 0).pages).toBe(0);
    expect(listMeta(1, 10, 100).pages).toBe(10);
    expect(listMeta(1, 10, 101).pages).toBe(11);
  });
  it("error shape: success false, fixed message, errors[], statusCode", () => {
    expect(errorBody("VALIDATION_ERROR", [{ field: "phone", message: "Phone number is invalid" }])).toEqual({ success: false, message: "Some details are missing or not valid.", errors: [{ field: "phone", message: "Phone number is invalid" }], statusCode: 400 });
    expect(errorBody("NOT_FOUND").errors).toEqual([]);
    expect([errorBody("UNAUTHENTICATED"), errorBody("NOT_FOUND"), errorBody("CONFLICT"), errorBody("RATE_LIMITED"), errorBody("INTERNAL_ERROR")].map((e) => e.statusCode)).toEqual([401, 404, 409, 429, 500]);
  });
  it("the booking conflict may carry the exact V1.2 s.3 message", () => {
    expect(errorBody("CONFLICT", [], "This slot is no longer available")).toMatchObject({ message: "This slot is no longer available", statusCode: 409 });
  });
});

describe("list query (V1.2 s.7)", () => {
  const spec = RESOURCE_LISTS.appointments;
  it("defaults: page 1, limit 10, the resource's default sort", () => {
    const r = parseListQuery(q(""), spec);
    expect(r).toMatchObject({ ok: true, query: { page: 1, limit: DEFAULT_LIMIT, offset: 0, sort: { field: "scheduled_at", direction: "desc" }, filters: {} } });
  });
  it("offset follows page and limit", () => {
    expect(parseListQuery(q("page=3&limit=20"), spec)).toMatchObject({ ok: true, query: { offset: 40 } });
  });
  it("limit 50 is accepted, 51 is refused with a field error (G-9)", () => {
    expect(parseListQuery(q(`limit=${MAX_LIMIT}`), spec).ok).toBe(true);
    const r = parseListQuery(q("limit=51"), spec);
    expect(r).toMatchObject({ ok: false, errors: [{ field: "limit" }] });
  });
  it.each(["page=0", "page=-1", "page=1.5", "page=abc", "limit=0", "limit=x", "page=1000000000"])("%s is a 400", (s) => {
    expect(parseListQuery(q(s), spec).ok).toBe(false);
  });
  it("sort: only whitelisted fields, only asc or desc", () => {
    expect(parseListQuery(q("sort=created_at:asc"), spec)).toMatchObject({ ok: true, query: { sort: { field: "created_at", direction: "asc" } } });
    for (const bad of ["sort=password:asc", "sort=created_at", "sort=created_at:up", "sort=created_at:ASC", "sort=scheduled_at:asc,created_at:desc"]) expect(parseListQuery(q(bad), spec).ok).toBe(false);
  });
  it("unknown parameters are a 400 (a client-supplied patient_id is never read)", () => {
    expect(parseListQuery(q("patient_id=1"), spec)).toMatchObject({ ok: false, errors: [{ field: "patient_id" }] });
    expect(parseListQuery(q("hospitalId=1"), spec).ok).toBe(false);
  });
  it("a repeated parameter is a 400", () => {
    expect(parseListQuery(q("page=1&page=2"), spec).ok).toBe(false);
  });
  it("typed filters: status enum, doctor_id uuid, dates, from after to", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    const r = parseListQuery(q(`status=booked&doctor_id=${id.toUpperCase()}&from=2026-11-01&to=2026-11-30`), spec);
    expect(r).toMatchObject({ ok: true, query: { filters: { status: "booked", doctor_id: id } } });
    expect(parseListQuery(q("status=deleted"), spec).ok).toBe(false);
    expect(parseListQuery(q("doctor_id=1"), spec).ok).toBe(false);
    expect(parseListQuery(q("from=yesterday"), spec).ok).toBe(false);
    expect(parseListQuery(q("from=2026-02-31"), spec).ok).toBe(false);
    expect(parseListQuery(q("from=2026-12-01&to=2026-11-01"), spec)).toMatchObject({ ok: false, errors: [{ field: "from" }] });
  });
  it("is_read is true or false only; every resource has its V1.2 whitelist", () => {
    expect(parseListQuery(q("is_read=true"), RESOURCE_LISTS.notifications)).toMatchObject({ ok: true, query: { filters: { is_read: true } } });
    expect(parseListQuery(q("is_read=1"), RESOURCE_LISTS.notifications).ok).toBe(false);
    expect(RESOURCE_LISTS.notifications.sorts).toEqual(["created_at", "is_read"]);
    expect(RESOURCE_LISTS.prescriptions.sorts).toEqual(["issued_at"]);
    expect(RESOURCE_LISTS.records.sorts).toEqual(["record_date", "created_at"]);
    expect(Object.keys(RESOURCE_LISTS.appointments.filters)).toEqual(["status", "doctor_id", "from", "to"]);
  });
});

describe("limiter (V1.2 s.2)", () => {
  it("the numbers are the PM's", () => {
    expect(PORTAL_LIMITS).toEqual({ global: { max: 100, windowSeconds: 60 }, "profile.update": { max: 5, windowSeconds: 60 }, "appointments.book": { max: 10, windowSeconds: 60 }, "appointments.cancel": { max: 10, windowSeconds: 60 }, "notifications.write": { max: 30, windowSeconds: 60 }, "auth.refresh": { max: 10, windowSeconds: 60 } });
  });
  it("global: 100 per IP per minute, the 101st is refused with Retry-After, a new window resets", async () => {
    let t = new Date("2026-11-16T10:00:00Z");
    const store = createMemoryPortalStore(() => t);
    for (let i = 0; i < 100; i++) expect((await enforceLimits(store, { ip: "1.1.1.1" })).allowed).toBe(true);
    const r = await enforceLimits(store, { ip: "1.1.1.1" });
    expect(r).toMatchObject({ allowed: false, by: "ip", retryAfterSeconds: 60 });
    expect((await enforceLimits(store, { ip: "2.2.2.2" })).allowed).toBe(true);
    t = new Date(t.getTime() + 30_000);
    expect(await enforceLimits(store, { ip: "1.1.1.1" })).toMatchObject({ allowed: false, retryAfterSeconds: 30 });
    t = new Date(t.getTime() + 31_000);
    expect((await enforceLimits(store, { ip: "1.1.1.1" })).allowed).toBe(true);
  });
  it("patient limit: 5 profile updates per minute per patient, other patients unaffected", async () => {
    const store = createMemoryPortalStore();
    for (let i = 0; i < 5; i++) expect((await enforceLimits(store, { ip: "1.1.1.1", patientId: "p1", route: "profile.update" })).allowed).toBe(true);
    expect(await enforceLimits(store, { ip: "1.1.1.1", patientId: "p1", route: "profile.update" })).toMatchObject({ allowed: false, by: "patient" });
    expect((await enforceLimits(store, { ip: "1.1.1.1", patientId: "p2", route: "profile.update" })).allowed).toBe(true);
  });
  it("the IP is checked first: a blocked IP does not spend the patient's quota", async () => {
    const store = createMemoryPortalStore();
    for (let i = 0; i < 100; i++) await enforceLimits(store, { ip: "9.9.9.9" });
    for (let i = 0; i < 20; i++) expect(await enforceLimits(store, { ip: "9.9.9.9", patientId: "p1", route: "appointments.book" })).toMatchObject({ allowed: false, by: "ip" });
    expect((await enforceLimits(store, { ip: "8.8.8.8", patientId: "p1", route: "appointments.book" })).allowed).toBe(true);
  });
  it("a failing store refuses (fails closed), it never lets the request through", async () => {
    const broken = { hit: async () => { throw new Error("redis down"); } };
    expect((await enforceLimits(broken, { ip: "1.1.1.1" })).allowed).toBe(false);
    expect((await enforceLimits(broken, { ip: "1.1.1.1", patientId: "p", route: "auth.refresh" })).allowed).toBe(false);
  });
  it("Redis adapter: first hit sets the expiry, counts, reports Retry-After, repairs a key that lost its expiry", async () => {
    const data = new Map<string, { n: number; ttl: number }>();
    const calls: string[] = [];
    const redis: RedisLike = {
      incr: async (k) => { const e = data.get(k) ?? { n: 0, ttl: -1 }; e.n += 1; data.set(k, e); return e.n; },
      pexpire: async (k, ms) => { calls.push(`pexpire:${ms}`); data.get(k)!.ttl = ms; return 1; },
      pttl: async (k) => data.get(k)!.ttl,
    };
    const store = createRedisPortalStore(redis);
    expect(await store.hit("k", 2, 60)).toEqual({ allowed: true, retryAfterSeconds: 60 });
    expect((await store.hit("k", 2, 60)).allowed).toBe(true);
    expect(await store.hit("k", 2, 60)).toMatchObject({ allowed: false });
    expect(calls).toEqual(["pexpire:60000"]);
    data.get("kp:pd:rl:k")!.ttl = -1;
    await store.hit("k", 2, 60);
    expect(calls).toEqual(["pexpire:60000", "pexpire:60000"]);
  });
});

describe("requirePatient and ownership", () => {
  const GOOD = "good.access.token";
  function deps(over: Partial<PortalDeps> = {}) {
    const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => (i.accessToken === GOOD ? { ok: true as const, patientId: "patient-1", patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const }));
    const d: PortalDeps = { getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: [ORIGIN], newId: () => "corr-1", ...over };
    return { d, getCurrentPatient };
  }
  const req = (headers: Record<string, string> = {}) => new Request("https://x.test/api/patient/profile", { headers });

  it("a valid bearer token gives the patient id from the SESSION, not from anything in the request", async () => {
    const { d } = deps();
    const r = await requirePatient(d, req({ authorization: `Bearer ${GOOD}`, "x-patient-id": "someone-else", "user-agent": "UA/1" }), { methods: "GET" });
    expect(r).toMatchObject({ ok: true, ctx: { patientId: "patient-1", patientSessionId: "s-1", userAgent: "UA/1", correlationId: "corr-1" } });
  });
  it("no token, garbage, a revoked session and a thrown error are the SAME 401 body", async () => {
    const bodies: string[] = [];
    for (const h of [{}, { authorization: "Bearer garbage" }, { authorization: "Basic abc" }, { authorization: `Bearer ${GOOD}` }] as Array<Record<string, string>>) {
      const { d } = deps(h.authorization === `Bearer ${GOOD}` ? { getCurrentPatient: (async () => { throw new Error("db down"); }) as never } : {});
      const r = await requirePatient(d, req(h), { methods: "GET" });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.response.status).toBe(401);
        bodies.push(await r.response.text());
      }
    }
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0]!)).toEqual({ success: false, message: "Your session has ended. Sign in again.", errors: [], statusCode: 401 });
  });
  it("a browser origin that is not on the list is refused before any session lookup", async () => {
    const { d, getCurrentPatient } = deps();
    const r = await requirePatient(d, req({ authorization: `Bearer ${GOOD}`, origin: "https://evil.example" }), { methods: "GET" });
    expect(r.ok).toBe(false);
    expect(getCurrentPatient).not.toHaveBeenCalled();
  });
  it("429 carries Retry-After; the IP limit is hit before any token check", async () => {
    const { d, getCurrentPatient } = deps();
    for (let i = 0; i < 100; i++) await requirePatient(d, req({ "x-forwarded-for": "5.5.5.5" }), { methods: "GET" });
    getCurrentPatient.mockClear();
    const r = await requirePatient(d, req({ "x-forwarded-for": "5.5.5.5", authorization: `Bearer ${GOOD}` }), { methods: "GET" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(429);
      expect(Number(r.response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    }
    expect(getCurrentPatient).not.toHaveBeenCalled();
  });
  it("the route's patient limit applies after authentication: 5 PATCH /profile per minute, the 6th is 429 with Retry-After", async () => {
    const { d } = deps();
    const r5 = [];
    for (let i = 0; i < 6; i++) r5.push(await requirePatient(d, req({ authorization: `Bearer ${GOOD}` }), { methods: "PATCH", route: "profile.update" }));
    expect(r5.slice(0, 5).every((r) => r.ok)).toBe(true);
    const sixth = r5[5]!;
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) {
      expect(sixth.response.status).toBe(429);
      expect(sixth.response.headers.get("Retry-After")).toBeTruthy();
    }
  });
  it("responses are never cacheable and carry the request id", async () => {
    const { d } = deps();
    const r = await requirePatient(d, req(), { methods: "GET" });
    if (r.ok) throw new Error("expected a refusal");
    expect(r.response.headers.get("Cache-Control")).toBe("no-store");
    expect(r.response.headers.get("X-Request-Id")).toBe("corr-1");
  });

  it("ownership: another patient's row and a missing row are both null, and the 404 body is byte-identical", async () => {
    const mine = { id: "a1", patientId: "patient-1" };
    const theirs = { id: "a2", patientId: "patient-2" };
    expect(ownedOrNull(mine, "patient-1")).toBe(mine);
    expect(ownedOrNull(theirs, "patient-1")).toBeNull();
    expect(ownedOrNull(null, "patient-1")).toBeNull();
    expect(ownedOrNull(undefined, "patient-1")).toBeNull();
    const { d } = deps();
    const g = await requirePatient(d, req({ authorization: `Bearer ${GOOD}` }), { methods: "GET" });
    if (!g.ok) throw new Error("expected ok");
    const a = notFound(g.ctx, "GET");
    const b = notFound({ ...g.ctx, headers: new Headers() }, "GET");
    expect(a.status).toBe(404);
    expect(await a.text()).toBe(await b.text());
  });
});
