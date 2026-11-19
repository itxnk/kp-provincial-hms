// PD-8: the patient portal client (token in memory, one shared refresh, 401 retry, tagged results) and the screen helpers. No database, no browser.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildQuery, getAccessToken, portalFetch, resetPortalSession, signOut } from "../src/lib/patient-portal-client";
import { rememberAccessToken } from "../src/lib/patient-session-store";
import { cancelWindowOpen, fmtDateTime, isUuid, statusTone, titleCase, toScheduledAt, todayInput, waitText } from "../src/lib/patient-portal-format";

interface Seen { url: string; init: RequestInit }
type Reply = { status: number; body?: unknown; headers?: Record<string, string> };
const old = globalThis.fetch;
let seen: Seen[] = [];
function script(handler: (url: string, init: RequestInit, n: number) => Reply | "network") {
  seen = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    const r = handler(url, init, seen.length);
    if (r === "network") throw new Error("down");
    return new Response(r.body === undefined ? "" : typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status, headers: r.headers });
  }) as unknown as typeof fetch;
}
const refreshOk = (t: string): Reply => ({ status: 200, body: { ok: true, data: { accessToken: t } } });
const ok = (data: unknown, extra: object = {}): Reply => ({ status: 200, body: { success: true, data, ...extra } });
const bearer = (s: Seen) => (s.init.headers as Record<string, string>).Authorization;

beforeEach(() => resetPortalSession());
afterEach(() => { globalThis.fetch = old; });

describe("portal client: session", () => {
  it("starts from the in-memory handoff without touching the refresh cookie", async () => {
    rememberAccessToken("handoff-token");
    script((url) => (url.startsWith("/api/patient/") ? ok([]) : { status: 500 }));
    const r = await portalFetch("appointments");
    expect(r.kind).toBe("ok");
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe("/api/patient/appointments");
    expect(bearer(seen[0]!)).toBe("Bearer handoff-token");
  });
  it("without a handoff it exchanges the refresh cookie once, even for parallel calls", async () => {
    script((url) => (url === "/api/v1/auth/refresh" ? refreshOk("t1") : ok([])));
    const [a, b, c] = await Promise.all([portalFetch("appointments"), portalFetch("records"), portalFetch("prescriptions")]);
    expect([a.kind, b.kind, c.kind]).toEqual(["ok", "ok", "ok"]);
    expect(seen.filter((s) => s.url === "/api/v1/auth/refresh")).toHaveLength(1);
    for (const s of seen.filter((x) => x.url.startsWith("/api/patient/"))) expect(bearer(s)).toBe("Bearer t1");
  });
  it("no session at all: unauthenticated, and no patient call is made", async () => {
    script((url) => (url === "/api/v1/auth/refresh" ? { status: 401, body: { ok: false, error: { code: "UNAUTHENTICATED", message: "x" } } } : ok([])));
    expect((await portalFetch("appointments")).kind).toBe("unauthenticated");
    expect(seen.some((s) => s.url.startsWith("/api/patient/"))).toBe(false);
    expect(await getAccessToken()).toBe(null);
  });
  it("a 401 renews the session once and retries the same call", async () => {
    let refreshes = 0;
    script((url, _i, n) => {
      if (url === "/api/v1/auth/refresh") return refreshOk(`t${++refreshes}`);
      return n === 2 ? { status: 401, body: { success: false, message: "x", errors: [], statusCode: 401 } } : ok({ id: 1 });
    });
    const r = await portalFetch<{ id: number }>("profile");
    expect(r.kind === "ok" && r.data.id).toBe(1);
    expect(refreshes).toBe(2);
    expect(bearer(seen[1]!)).toBe("Bearer t1");
    expect(bearer(seen[3]!)).toBe("Bearer t2");
  });
  it("a second 401 after the retry gives up: unauthenticated", async () => {
    script((url) => (url === "/api/v1/auth/refresh" ? refreshOk("t") : { status: 401, body: { success: false } }));
    expect((await portalFetch("profile")).kind).toBe("unauthenticated");
  });
  it("sign out revokes the session on the server and forgets the token", async () => {
    rememberAccessToken("tok");
    script(() => ({ status: 200, body: { ok: true, data: {} } }));
    await signOut();
    expect(seen[0]!.url).toBe("/api/v1/auth/logout");
    expect(bearer(seen[0]!)).toBe("Bearer tok");
    script((url) => (url === "/api/v1/auth/refresh" ? { status: 401, body: { ok: false } } : ok([])));
    expect((await portalFetch("profile")).kind).toBe("unauthenticated");
  });
});

describe("portal client: answers", () => {
  beforeEach(() => rememberAccessToken("tok"));
  it("ok keeps data, meta and message", async () => {
    script(() => ok([{ id: "a" }], { meta: { page: 2, limit: 10, total: 25, pages: 3 }, message: "m" }));
    const r = await portalFetch("appointments", { query: { page: 2, status: "", x: undefined } });
    expect(r).toMatchObject({ kind: "ok", meta: { page: 2, pages: 3 }, message: "m" });
    expect(seen[0]!.url).toBe("/api/patient/appointments?page=2");
  });
  it("400 carries the field errors; 404, 409 and 429 are their own kinds", async () => {
    script(() => ({ status: 400, body: { success: false, message: "Some details are missing or not valid.", errors: [{ field: "phone", message: "Phone number is invalid" }, "junk"], statusCode: 400 } }));
    expect(await portalFetch("profile", { method: "PATCH", body: { phone: "x" } })).toEqual({ kind: "invalid", message: "Some details are missing or not valid.", errors: [{ field: "phone", message: "Phone number is invalid" }] });
    script(() => ({ status: 404, body: { success: false } }));
    expect((await portalFetch("appointments/x")).kind).toBe("not_found");
    script(() => ({ status: 409, body: { success: false, message: "This slot is no longer available" } }));
    expect(await portalFetch("appointments", { method: "POST", body: {} })).toEqual({ kind: "conflict", message: "This slot is no longer available" });
    script(() => ({ status: 429, body: { success: false }, headers: { "Retry-After": "17" } }));
    expect(await portalFetch("profile")).toMatchObject({ kind: "rate_limited", retryAfter: 17 });
    script(() => ({ status: 429, body: { success: false } }));
    expect(await portalFetch("profile")).toMatchObject({ kind: "rate_limited", retryAfter: 30 });
  });
  it("a server fault or a network failure shows a fixed sentence, never the raw text", async () => {
    script(() => ({ status: 500, body: { success: false, message: "secret stack 3520212345671" } }));
    const r = await portalFetch("profile");
    expect(r).toEqual({ kind: "error", message: "Something went wrong. Try again later.", status: 500 });
    script(() => "network");
    expect(await portalFetch("profile")).toMatchObject({ kind: "error", status: 0 });
  });
  it("a body is sent as JSON with the headers given; a body-less call sends no Content-Type", async () => {
    script(() => ok({}));
    await portalFetch("appointments", { method: "POST", body: { doctorId: "d" }, headers: { "Idempotency-Key": "k1" } });
    const h = seen[0]!.init.headers as Record<string, string>;
    expect(h["Content-Type"]).toBe("application/json");
    expect(h["Idempotency-Key"]).toBe("k1");
    expect(seen[0]!.init.body).toBe(JSON.stringify({ doctorId: "d" }));
    expect(seen[0]!.init.credentials).toBe("same-origin");
    script(() => ok({}));
    await portalFetch("notifications/read-all", { method: "PATCH" });
    expect((seen[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(undefined);
    expect(seen[0]!.init.body).toBe(undefined);
  });
  it("buildQuery skips empty values and encodes the rest", () => {
    expect(buildQuery({ a: "x y", b: "", c: undefined, d: 3, e: false })).toBe("?a=x+y&d=3&e=false");
    expect(buildQuery(undefined)).toBe("");
  });
});

describe("screen helpers", () => {
  it("toScheduledAt: a real local moment becomes an ISO instant; anything else is null", () => {
    const iso = toScheduledAt("2026-12-01", "10:30");
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
    expect(new Date(iso!).getHours()).toBe(10);
    for (const [d, t] of [["2026-02-30", "10:00"], ["2026-13-01", "10:00"], ["2026-12-01", "25:00"], ["", "10:00"], ["2026-12-01", ""], ["01-12-2026", "10:00"]]) expect(toScheduledAt(d!, t!)).toBe(null);
  });
  it("24-hour hint: exactly 24 hours is open, one second less is closed, bad dates are closed", () => {
    const now = new Date("2026-11-17T10:00:00.000Z");
    expect(cancelWindowOpen("2026-11-18T10:00:00.000Z", now)).toBe(true);
    expect(cancelWindowOpen("2026-11-18T09:59:59.000Z", now)).toBe(false);
    expect(cancelWindowOpen("nope", now)).toBe(false);
  });
  it("labels, ids, dates, waits", () => {
    expect(titleCase("LAB_REPORT")).toBe("Lab report");
    expect(titleCase("TWICE_DAILY")).toBe("Twice daily");
    expect(titleCase("")).toBe("");
    expect(isUuid("6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f")).toBe(true);
    expect(isUuid("not-an-id")).toBe(false);
    expect(todayInput(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(fmtDateTime("bad")).toBe("—");
    expect(waitText(1)).toBe("1 second");
    expect(waitText(45)).toBe("45 seconds");
    expect(waitText(61)).toBe("2 minutes");
    expect(statusTone("booked")).toBe("info");
    expect(statusTone("cancelled")).toBe("bad");
    expect(statusTone("whatever")).toBe("muted");
  });
});
