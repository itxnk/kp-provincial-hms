// PD-3: the notification routes (API-12, API-13, API-14) over STUBBED commands and a stubbed session: no database. Proves what the HTTP layer adds: the guard,
// the envelope, list parsing, the shared 30/min write limit, the one 404, idempotent read-all, and that nothing from the request chooses the patient.
// The SQL is in pd-notification and pd-notification-constraints (database).
import { describe, expect, it, vi } from "vitest";
import { createNotificationsHandlers } from "@/lib/patient-portal/notifications-handlers";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";
import { markNotificationRead, type OwnNotification } from "@/modules/integrations-outbox";

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const N: OwnNotification = { notificationId: ID, templateCode: "SYNTHETIC_NOTICE", title: null, body: null, payload: { noticeRef: "REF-1" }, isRead: false, readAt: null, createdAt: "2026-11-16T09:00:00.000Z" };
const VIEW = { id: ID, templateCode: "SYNTHETIC_NOTICE", title: null, body: null, payload: { noticeRef: "REF-1" }, isRead: false, readAt: null, createdAt: "2026-11-16T09:00:00.000Z" };
const TOKENS: Record<string, string> = { "token.one": "patient-1", "token.two": "patient-2" };

type Fn = (...a: never[]) => unknown;
function setup(over: { list?: Fn; markRead?: Fn; markAll?: Fn; db?: unknown } = {}) {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = TOKENS[String(i.accessToken)];
    return patientId ? { ok: true as const, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const };
  });
  const listOwnNotifications = vi.fn<Fn>(over.list ?? (async () => ({ items: [N], total: 1 })));
  const markNotificationRead = vi.fn<Fn>(over.markRead ?? (async (_d: never, i: { patientId: string }) => ({ ok: true, patientId: i.patientId, notification: { ...N, isRead: true, readAt: "2026-11-16T10:00:00.000Z" } })));
  const markAllNotificationsRead = vi.fn<Fn>(over.markAll ?? (async () => ({ ok: true, updated: 3 })));
  const h = createNotificationsHandlers({
    getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1",
    db: (over.db ?? { transaction: async (fn: (tx: never) => unknown) => fn({} as never) }) as never,
    commands: { listOwnNotifications: listOwnNotifications as never, markNotificationRead: markNotificationRead as never, markAllNotificationsRead: markAllNotificationsRead as never },
  });
  return { h, listOwnNotifications, markNotificationRead, markAllNotificationsRead };
}
const auth = (t = "token.one") => ({ authorization: `Bearer ${t}` });
const get = (qs = "", headers: Record<string, string> = auth()) => new Request(`https://x.test/api/patient/notifications${qs}`, { headers });
const patch = (path: string, headers: Record<string, string> = auth(), body?: unknown) =>
  new Request(`https://x.test/api/patient/notifications/${path}`, { method: "PATCH", headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers }, body: body === undefined ? null : JSON.stringify(body) });

describe("GET /api/patient/notifications (API-12)", () => {
  it("200 with the V1.2 list envelope: data, meta, no patient id, title and body null while wording is TBD", async () => {
    const { h } = setup();
    const r = await h.list(get());
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toEqual({ success: true, data: [VIEW], meta: { page: 1, limit: 10, total: 1, pages: 1 } });
    expect(JSON.stringify(body)).not.toContain("patientId");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("defaults: page 1, limit 10, created_at desc, no filters", async () => {
    const { h, listOwnNotifications } = setup();
    await h.list(get());
    expect(listOwnNotifications.mock.calls[0]![2]).toEqual({ sort: { field: "created_at", direction: "desc" }, limit: 10, offset: 0 });
  });
  it("passes the whitelisted filters, sort and page; `to` as a date includes the whole UTC day", async () => {
    const { h, listOwnNotifications } = setup();
    await h.list(get("?is_read=false&from=2026-11-01&to=2026-11-16&sort=is_read:asc&page=3&limit=5"));
    expect(listOwnNotifications.mock.calls[0]![2]).toEqual({
      sort: { field: "is_read", direction: "asc" }, limit: 5, offset: 10, isRead: false,
      createdFrom: new Date("2026-11-01T00:00:00.000Z"), createdBefore: new Date("2026-11-17T00:00:00.000Z"),
    });
  });
  it("the meta pages follow the total", async () => {
    const { h } = setup({ list: async () => ({ items: [], total: 23 }) });
    expect((await (await h.list(get("?limit=10"))).json()).meta).toEqual({ page: 1, limit: 10, total: 23, pages: 3 });
    const none = setup({ list: async () => ({ items: [], total: 0 }) });
    expect((await (await none.h.list(get())).json()).meta).toEqual({ page: 1, limit: 10, total: 0, pages: 0 });
  });
  it("400 with field errors for an unknown sort, filter or parameter, limit 51, a bad boolean, a reversed range; the module is not called", async () => {
    const { h, listOwnNotifications } = setup();
    for (const qs of ["?sort=title:asc", "?sort=created_at", "?sort=created_at:up", "?type=x", "?limit=51", "?page=0", "?is_read=maybe", "?from=2026-11-16&to=2026-11-01", "?patient_id=patient-2", "?is_read=true&is_read=false"]) {
      const r = await h.list(get(qs));
      expect(r.status, qs).toBe(400);
      const b = await r.json();
      expect(b.success).toBe(false);
      expect(b.errors.length).toBeGreaterThan(0);
    }
    expect(listOwnNotifications).not.toHaveBeenCalled();
  });
  it("401 without a valid session, and the module is never called", async () => {
    const { h, listOwnNotifications } = setup();
    expect((await h.list(get("", {}))).status).toBe(401);
    expect((await h.list(get("", auth("nope")))).status).toBe(401);
    expect(listOwnNotifications).not.toHaveBeenCalled();
  });
  it("asks for the SESSION's patient whatever the headers say", async () => {
    const { h, listOwnNotifications } = setup();
    await h.list(get("", { ...auth(), "x-patient-id": "patient-2" }));
    expect(listOwnNotifications.mock.calls[0]![1]).toBe("patient-1");
  });
  it("reading is not counted against the write limit", async () => {
    const { h } = setup();
    for (let i = 0; i < 40; i++) await h.list(get());
    expect((await h.markAllRead(patch("read-all"))).status).toBe(200);
  });
  it("a thrown error is a generic 500 with no detail", async () => {
    const r = await setup({ list: async () => { throw new Error("db down at 10.0.0.5 for +923001234567"); } }).h.list(get());
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/10\.0\.0\.5|923001234567|db down/);
  });
});

describe("PATCH /api/patient/notifications/:id/read (API-13)", () => {
  it("200 with the notification now read and a fixed message; the module gets the session patient and the path id", async () => {
    const { h, markNotificationRead } = setup();
    const r = await h.markRead(patch(`${ID}/read`), ID);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, message: "Notification marked as read", data: { ...VIEW, isRead: true, readAt: "2026-11-16T10:00:00.000Z" } });
    expect(markNotificationRead.mock.calls[0]![1]).toEqual({ patientId: "patient-1", notificationId: ID });
  });
  it("a body that names another patient changes nothing about who is updated", async () => {
    const { h, markNotificationRead } = setup();
    await h.markRead(patch(`${ID}/read`, auth(), { patientId: "patient-2", patient_id: "patient-2" }), ID);
    expect((markNotificationRead.mock.calls[0] as unknown as [unknown, { patientId: string }])[1].patientId).toBe("patient-1");
  });
  it("another patient's id, a missing id and a malformed id give BYTE-IDENTICAL 404s", async () => {
    const missing = setup({ markRead: async () => ({ ok: false, code: "NOT_FOUND" }) });
    // Even if the module ever returned a row of someone else, the handler answers with the same 404 (ownedOrNull).
    const foreign = setup({ markRead: async () => ({ ok: true, patientId: "patient-2", notification: N }) });
    // The real command with a malformed id stops before the database: a db that throws proves it was never touched.
    const touched = vi.fn();
    const malformed = setup({ markRead: markNotificationRead as never, db: { transaction: async () => { touched(); throw new Error("db must not be used"); } } });
    const texts: string[] = [];
    for (const [s, id] of [[missing, ID], [foreign, ID], [malformed, "not-a-uuid"], [malformed, "../../profile"]] as const) {
      const r = await s.h.markRead(patch(`${id}/read`), id);
      expect(r.status).toBe(404);
      texts.push(await r.text());
    }
    expect(new Set(texts).size).toBe(1);
    expect(JSON.parse(texts[0]!)).toEqual({ success: false, message: "Not found.", errors: [], statusCode: 404 });
    expect(touched).not.toHaveBeenCalled();
    expect(texts[0]).not.toContain(ID);
  });
  it("401 without a session; the module is not called", async () => {
    const { h, markNotificationRead } = setup();
    expect((await h.markRead(patch(`${ID}/read`, {}), ID)).status).toBe(401);
    expect(markNotificationRead).not.toHaveBeenCalled();
  });
  it("a thrown error is a generic 500 with no detail", async () => {
    const r = await setup({ markRead: async () => { throw new Error("UPDATE failed for 3520212345671"); } }).h.markRead(patch(`${ID}/read`), ID);
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/UPDATE|3520212345671/);
  });
});

describe("PATCH /api/patient/notifications/read-all (API-14)", () => {
  it("200 with the updated count", async () => {
    const { h, markAllNotificationsRead } = setup();
    const r = await h.markAllRead(patch("read-all"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, message: "Notifications marked as read", data: { updated: 3 } });
    expect(markAllNotificationsRead.mock.calls[0]![1]).toEqual({ patientId: "patient-1" });
  });
  it("is idempotent: nothing unread is a 200 with updated 0, every time", async () => {
    const { h } = setup({ markAll: async () => ({ ok: true, updated: 0 }) });
    for (let i = 0; i < 3; i++) {
      const r = await h.markAllRead(patch("read-all"));
      expect(r.status).toBe(200);
      expect((await r.json()).data).toEqual({ updated: 0 });
    }
  });
  it("a body that names another patient changes nothing about who is updated", async () => {
    const { h, markAllNotificationsRead } = setup();
    await h.markAllRead(patch("read-all", auth(), { patientId: "patient-2" }));
    expect((markAllNotificationsRead.mock.calls[0] as unknown as [unknown, { patientId: string }])[1].patientId).toBe("patient-1");
  });
  it("401 without a session", async () => {
    const { h, markAllNotificationsRead } = setup();
    expect((await h.markAllRead(patch("read-all", {}))).status).toBe(401);
    expect(markAllNotificationsRead).not.toHaveBeenCalled();
  });
});

describe("the notifications.write limit: 30 per minute per patient, shared by both PATCH routes", () => {
  it("the 31st write is a 429 with Retry-After, whichever route it is, and the module is not called again", async () => {
    const { h, markNotificationRead, markAllNotificationsRead } = setup();
    for (let i = 0; i < 15; i++) expect((await h.markRead(patch(`${ID}/read`), ID)).status).toBe(200);
    for (let i = 0; i < 15; i++) expect((await h.markAllRead(patch("read-all"))).status).toBe(200);
    const a = await h.markAllRead(patch("read-all"));
    expect(a.status).toBe(429);
    expect(Number(a.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect((await h.markRead(patch(`${ID}/read`), ID)).status).toBe(429);
    expect(markNotificationRead).toHaveBeenCalledTimes(15);
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(15);
  });
  it("is per patient: patient 2 is not slowed by patient 1", async () => {
    const { h } = setup();
    for (let i = 0; i < 31; i++) await h.markAllRead(patch("read-all"));
    expect((await h.markAllRead(patch("read-all"))).status).toBe(429);
    expect((await h.markAllRead(patch("read-all", auth("token.two")))).status).toBe(200);
  });
  it("a request without a session does not spend the patient's quota", async () => {
    const { h } = setup();
    for (let i = 0; i < 40; i++) await h.markAllRead(patch("read-all", {}));
    expect((await h.markAllRead(patch("read-all"))).status).toBe(200);
  });
});

describe("OPTIONS preflight", () => {
  it("allowed origin 204 with CORS naming the route's method, unknown origin 403 without", async () => {
    const { h } = setup();
    const pre = (origin: string, path = "") => new Request(`https://x.test/api/patient/notifications${path}`, { method: "OPTIONS", headers: { origin } });
    const list = await h.optionsList(pre("https://portal.example.pk"));
    expect(list.status).toBe(204);
    expect(list.headers.get("Access-Control-Allow-Methods")).toContain("GET");
    const write = await h.optionsWrite(pre("https://portal.example.pk", "/read-all"));
    expect(write.status).toBe(204);
    expect(write.headers.get("Access-Control-Allow-Methods")).toContain("PATCH");
    const bad = await h.optionsWrite(pre("https://evil.example"));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
