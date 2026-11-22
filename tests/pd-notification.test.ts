// PD-3 against Postgres: createInAppNotification, listOwnNotifications, markNotificationRead and markAllNotificationsRead (V1.2 s.7, s.8, s.10; D-62, D-70).
// Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import { NOTIFICATION_IN_APP_CREATED, createInAppNotification, listOwnNotifications, markAllNotificationsRead, markNotificationRead } from "../src/modules/integrations-outbox";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-16T12:00:00.000Z");
const LATER = new Date("2026-11-16T13:00:00.000Z");

let admin: Client;
let pool: Pool;
const asSql = (c: { query: Client["query"] }): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
});
const runner: TxRunner = {
  async transaction(fn) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      try {
        const r = await fn(asSql(c));
        await c.query("COMMIT");
        return r;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      }
    } finally {
      c.release();
    }
  },
};
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];
const count = async (table: string) => Number((await rows<{ n: string }>(`SELECT count(*)::text AS n FROM "${table}"`))[0]!.n);
const ctx = (): RequestContext => ({ principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId: id() });

const makePatient = async () => {
  const patientId = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','ACTIVE',now())`, [patientId, Buffer.alloc(32, 7)]);
  return patientId;
};
/** Direct insert so a test controls createdAt and readAt. `at` is an ISO instant. */
const add = async (patientId: string, at: string, o: { read?: boolean; channel?: string; marker?: string } = {}) => {
  const notificationId = id();
  await admin.query(
    `INSERT INTO "Notification"("notificationId","patientId","channelCode","templateCode","payload","status","idempotencyKey","sentAt","readAt","createdAt","updatedAt")
     VALUES ($1,$2,$3,'SYNTHETIC_NOTICE',$4::jsonb,'SENT',$5,$6::timestamptz,$7::timestamptz,$6::timestamptz,$6::timestamptz)`,
    [notificationId, patientId, o.channel ?? "IN_APP", JSON.stringify(o.marker ? { noticeRef: o.marker } : {}), id(), at, o.read ? at : null],
  );
  return notificationId;
};
const list = (patientId: string, q: Partial<Parameters<typeof listOwnNotifications>[2]> = {}) =>
  runner.transaction((tx) => listOwnNotifications(tx, patientId, { sort: { field: "created_at", direction: "desc" }, limit: 50, offset: 0, ...q }));
const create = (patientId: string, over: Partial<Parameters<typeof createInAppNotification>[2]> = {}) =>
  runner.transaction((tx) => createInAppNotification(tx, ctx(), { patientId, templateCode: "SYNTHETIC_NOTICE", ...over }, { now: () => NOW }));
const deps = { db: runner, now: () => NOW };

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});

describe("createInAppNotification", () => {
  it("writes an IN_APP notification (SENT, unread), one audit event and one outbox event, with no payload or wording in the last two", async () => {
    const p = await makePatient();
    const r = await create(p, { payload: { noticeRef: "REF-SECRETISH-77" } });
    expect(r).toMatchObject({ ok: true, created: true });
    if (!r.ok) return;
    const n = (await rows(`SELECT * FROM "Notification" WHERE "notificationId" = $1`, [r.notificationId]))[0]!;
    expect(n).toMatchObject({ patientId: p, channelCode: "IN_APP", templateCode: "SYNTHETIC_NOTICE", status: "SENT", recipientUserId: null, readAt: null, payload: { noticeRef: "REF-SECRETISH-77" } });
    expect((n.sentAt as Date).toISOString()).toBe(NOW.toISOString());

    const audit = await rows(`SELECT "actionCode","resourceType","scopeType","actorType","actorPatientId","changeSummary" FROM "AuditEvent" WHERE "resourceId" = $1`, [r.notificationId]);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actionCode: "notification.in_app.create", resourceType: "notification", scopeType: "PATIENT", actorType: "SYSTEM", actorPatientId: null });
    const outbox = await rows(`SELECT "eventType","scopeType","hospitalId","status","payload" FROM "OutboxEvent" WHERE "aggregateId" = $1`, [r.notificationId]);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ eventType: NOTIFICATION_IN_APP_CREATED, scopeType: "PROVINCE", hospitalId: null, status: "PENDING", payload: { notificationId: r.notificationId, patientId: p, templateCode: "SYNTHETIC_NOTICE" } });
    expect(JSON.stringify([audit, outbox])).not.toContain("REF-SECRETISH-77");
  });
  it("is idempotent on the key: the same key and patient returns the first notification and writes nothing more", async () => {
    const p = await makePatient();
    const key = id();
    const first = await create(p, { idempotencyKey: key });
    const second = await create(p, { idempotencyKey: key });
    expect(first).toMatchObject({ ok: true, created: true });
    expect(second).toMatchObject({ ok: true, created: false });
    if (first.ok && second.ok) expect(second.notificationId).toBe(first.notificationId);
    expect(await rows(`SELECT 1 FROM "Notification" WHERE "patientId" = $1`, [p])).toHaveLength(1);
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "actionCode" = 'notification.in_app.create' AND "changeSummary"->>'recipientPatientId' = $1`, [p])).toHaveLength(1);
  });
  it("a key already used for ANOTHER patient is a conflict and creates nothing", async () => {
    const a = await makePatient();
    const b = await makePatient();
    const key = id();
    await create(a, { idempotencyKey: key });
    expect(await create(b, { idempotencyKey: key })).toEqual({ ok: false, code: "IDEMPOTENCY_CONFLICT" });
    expect(await rows(`SELECT 1 FROM "Notification" WHERE "patientId" = $1`, [b])).toHaveLength(0);
  });
  it("an unknown template, or a payload with a CNIC, is a VALIDATION result and writes nothing", async () => {
    const p = await makePatient();
    const before = [await count("Notification"), await count("AuditEvent"), await count("OutboxEvent")];
    expect(await create(p, { templateCode: "NOT_APPROVED" })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await create(p, { payload: { noticeRef: "3520212345671" } })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect([await count("Notification"), await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });
  it("runs in the CALLER's transaction: if the caller rolls back, the notification, audit and outbox event are gone too", async () => {
    const p = await makePatient();
    const before = [await count("Notification"), await count("AuditEvent"), await count("OutboxEvent")];
    let failed = false;
    try {
      await runner.transaction(async (tx) => {
        const r = await createInAppNotification(tx, ctx(), { patientId: p, templateCode: "SYNTHETIC_NOTICE" }, { now: () => NOW });
        expect(r.ok).toBe(true);
        throw new Error("the business change failed after the notification");
      });
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
    expect([await count("Notification"), await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });
  it("a patient that does not exist raises a database error (foreign key) instead of storing an orphan", async () => {
    let failed = false;
    try {
      await create(id());
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });
});

describe("listOwnNotifications (API-12)", () => {
  it("returns only the patient's own IN_APP notifications: never another patient's, never an SMS one", async () => {
    const a = await makePatient();
    const b = await makePatient();
    const mine = [await add(a, "2026-11-10T08:00:00Z"), await add(a, "2026-11-11T08:00:00Z", { read: true })];
    await add(a, "2026-11-12T08:00:00Z", { channel: "SMS" });
    await add(b, "2026-11-13T08:00:00Z", { marker: "OTHER-PATIENTS-MARKER" });
    const r = await list(a);
    expect(r.total).toBe(2);
    expect(r.items.map((i) => i.notificationId).sort(compareAsText)).toEqual([...mine].sort(compareAsText));
    expect(JSON.stringify(r)).not.toContain("OTHER-PATIENTS-MARKER");
    expect(JSON.stringify(r)).not.toContain(b);
    expect(JSON.stringify(r)).not.toContain(a);
  });
  it("an item carries the template code, payload, isRead, readAt and createdAt; title and body are null while wording is TBD", async () => {
    const p = await makePatient();
    const n = await add(p, "2026-11-11T08:00:00Z", { read: true, marker: "REF-1" });
    expect((await list(p)).items).toEqual([{ notificationId: n, templateCode: "SYNTHETIC_NOTICE", title: null, body: null, payload: { noticeRef: "REF-1" }, isRead: true, readAt: "2026-11-11T08:00:00.000Z", createdAt: "2026-11-11T08:00:00.000Z" }]);
  });
  it("sorts by created_at, newest first by default, oldest first on asc", async () => {
    const p = await makePatient();
    const [n1, n2, n3] = [await add(p, "2026-11-01T00:00:00Z"), await add(p, "2026-11-03T00:00:00Z"), await add(p, "2026-11-02T00:00:00Z")];
    expect((await list(p)).items.map((i) => i.notificationId)).toEqual([n2, n3, n1]);
    expect((await list(p, { sort: { field: "created_at", direction: "asc" } })).items.map((i) => i.notificationId)).toEqual([n1, n3, n2]);
  });
  it("sorts by is_read: unread first on asc, read first on desc, newest first inside each group", async () => {
    const p = await makePatient();
    const r1 = await add(p, "2026-11-01T00:00:00Z", { read: true });
    const u1 = await add(p, "2026-11-02T00:00:00Z");
    const r2 = await add(p, "2026-11-03T00:00:00Z", { read: true });
    const u2 = await add(p, "2026-11-04T00:00:00Z");
    expect((await list(p, { sort: { field: "is_read", direction: "asc" } })).items.map((i) => i.notificationId)).toEqual([u2, u1, r2, r1]);
    expect((await list(p, { sort: { field: "is_read", direction: "desc" } })).items.map((i) => i.notificationId)).toEqual([r2, r1, u2, u1]);
  });
  it("filters by is_read", async () => {
    const p = await makePatient();
    await add(p, "2026-11-01T00:00:00Z", { read: true });
    const u = await add(p, "2026-11-02T00:00:00Z");
    const unread = await list(p, { isRead: false });
    expect(unread.total).toBe(1);
    expect(unread.items[0]!.notificationId).toBe(u);
    expect((await list(p, { isRead: true })).total).toBe(1);
  });
  it("filters by date: createdFrom is inclusive, createdBefore is exclusive", async () => {
    const p = await makePatient();
    const a = await add(p, "2026-11-01T00:00:00Z");
    const b = await add(p, "2026-11-05T00:00:00Z");
    const c = await add(p, "2026-11-09T23:59:59Z");
    const d = await add(p, "2026-11-10T00:00:00Z");
    const ids = async (q: Parameters<typeof list>[1]) => (await list(p, { ...q, sort: { field: "created_at", direction: "asc" } })).items.map((i) => i.notificationId);
    expect(await ids({ createdFrom: new Date("2026-11-05T00:00:00Z") })).toEqual([b, c, d]);
    expect(await ids({ createdBefore: new Date("2026-11-10T00:00:00Z") })).toEqual([a, b, c]);
    expect(await ids({ createdFrom: new Date("2026-11-05T00:00:00Z"), createdBefore: new Date("2026-11-10T00:00:00Z") })).toEqual([b, c]);
  });
  it("combines filters, and the total counts every match, not just the page", async () => {
    const p = await makePatient();
    for (let i = 1; i <= 5; i++) await add(p, `2026-11-0${i}T00:00:00Z`, { read: i % 2 === 0 });
    const r = await list(p, { isRead: false, createdFrom: new Date("2026-11-02T00:00:00Z") });
    expect(r.total).toBe(2); // the 3rd and the 5th
    expect(r.items).toHaveLength(2);
  });
  it("paginates: limit and offset give disjoint pages in a stable order, and the total is the same on every page", async () => {
    const p = await makePatient();
    for (let i = 1; i <= 5; i++) await add(p, `2026-11-0${i}T00:00:00Z`);
    const p1 = await list(p, { limit: 2, offset: 0 });
    const p2 = await list(p, { limit: 2, offset: 2 });
    const p3 = await list(p, { limit: 2, offset: 4 });
    const p4 = await list(p, { limit: 2, offset: 6 });
    expect([p1.total, p2.total, p3.total, p4.total]).toEqual([5, 5, 5, 5]);
    expect([p1.items.length, p2.items.length, p3.items.length, p4.items.length]).toEqual([2, 2, 1, 0]);
    const all = [...p1.items, ...p2.items, ...p3.items].map((i) => i.notificationId);
    expect(new Set(all).size).toBe(5);
  });
  it("rows with the same createdAt keep a stable order across pages", async () => {
    const p = await makePatient();
    for (let i = 0; i < 6; i++) await add(p, "2026-11-01T00:00:00Z");
    const seen = new Set<string>();
    for (let off = 0; off < 6; off += 2) for (const i of (await list(p, { limit: 2, offset: off })).items) seen.add(i.notificationId);
    expect(seen.size).toBe(6);
  });
  it("a patient with nothing has an empty list and total 0", async () => {
    expect(await list(await makePatient())).toEqual({ items: [], total: 0 });
  });
});

describe("markNotificationRead (API-13)", () => {
  it("marks the patient's own unread notification read and returns it; the row has readAt and updatedAt set", async () => {
    const p = await makePatient();
    const n = await add(p, "2026-11-11T08:00:00Z");
    const r = await markNotificationRead(deps, { patientId: p, notificationId: n });
    expect(r).toMatchObject({ ok: true, patientId: p, notification: { notificationId: n, isRead: true, readAt: NOW.toISOString() } });
    const row = (await rows(`SELECT "readAt","updatedAt" FROM "Notification" WHERE "notificationId" = $1`, [n]))[0]!;
    expect((row.readAt as Date).toISOString()).toBe(NOW.toISOString());
    expect((row.updatedAt as Date).toISOString()).toBe(NOW.toISOString());
  });
  it("is idempotent: a second call succeeds and KEEPS the first read time", async () => {
    const p = await makePatient();
    const n = await add(p, "2026-11-11T08:00:00Z");
    await markNotificationRead(deps, { patientId: p, notificationId: n });
    const again = await markNotificationRead({ db: runner, now: () => LATER }, { patientId: p, notificationId: n });
    expect(again).toMatchObject({ ok: true, notification: { isRead: true, readAt: NOW.toISOString() } });
  });
  it("another patient's notification and a missing one give the SAME answer, and the other patient's row is untouched", async () => {
    const a = await makePatient();
    const b = await makePatient();
    const theirs = await add(b, "2026-11-11T08:00:00Z");
    const foreign = await markNotificationRead(deps, { patientId: a, notificationId: theirs });
    const missing = await markNotificationRead(deps, { patientId: a, notificationId: id() });
    expect(foreign).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(missing).toEqual(foreign);
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId" = $1`, [theirs]))[0]!.readAt).toBeNull();
  });
  it("a malformed id is the same NOT_FOUND and never reaches the database", async () => {
    const p = await makePatient();
    for (const bad of ["not-a-uuid", "", "../../profile", "1 OR 1=1"]) expect(await markNotificationRead(deps, { patientId: p, notificationId: bad })).toEqual({ ok: false, code: "NOT_FOUND" });
  });
  it("a notification of the patient on another channel (SMS) is NOT_FOUND here", async () => {
    const p = await makePatient();
    const sms = await add(p, "2026-11-11T08:00:00Z", { channel: "SMS" });
    expect(await markNotificationRead(deps, { patientId: p, notificationId: sms })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId" = $1`, [sms]))[0]!.readAt).toBeNull();
  });
  it("writes no audit event and no outbox event (V1.2 s.9 does not list it)", async () => {
    const p = await makePatient();
    const n = await add(p, "2026-11-11T08:00:00Z");
    const before = [await count("AuditEvent"), await count("OutboxEvent")];
    await markNotificationRead(deps, { patientId: p, notificationId: n });
    expect([await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });
});

describe("markAllNotificationsRead (API-14)", () => {
  it("marks only the patient's own unread IN_APP notifications, returns how many, and leaves everything else alone", async () => {
    const a = await makePatient();
    const b = await makePatient();
    await add(a, "2026-11-01T00:00:00Z");
    await add(a, "2026-11-02T00:00:00Z");
    const already = await add(a, "2026-11-03T00:00:00Z", { read: true });
    const sms = await add(a, "2026-11-04T00:00:00Z", { channel: "SMS" });
    const theirs = await add(b, "2026-11-05T00:00:00Z");
    expect(await markAllNotificationsRead(deps, { patientId: a })).toEqual({ ok: true, updated: 2 });
    expect((await list(a, { isRead: false })).total).toBe(0);
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId" = $1`, [already]))[0]!.readAt).toEqual(new Date("2026-11-03T00:00:00Z"));
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId" = $1`, [sms]))[0]!.readAt).toBeNull();
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId" = $1`, [theirs]))[0]!.readAt).toBeNull();
  });
  it("is idempotent: again, or for a patient with nothing at all, is still ok with updated 0", async () => {
    const p = await makePatient();
    await add(p, "2026-11-01T00:00:00Z");
    expect(await markAllNotificationsRead(deps, { patientId: p })).toEqual({ ok: true, updated: 1 });
    expect(await markAllNotificationsRead(deps, { patientId: p })).toEqual({ ok: true, updated: 0 });
    expect(await markAllNotificationsRead(deps, { patientId: p })).toEqual({ ok: true, updated: 0 });
    expect(await markAllNotificationsRead(deps, { patientId: await makePatient() })).toEqual({ ok: true, updated: 0 });
  });
  it("two simultaneous calls together update each notification exactly once", async () => {
    const p = await makePatient();
    for (let i = 1; i <= 6; i++) await add(p, `2026-11-0${i}T00:00:00Z`);
    const [x, y] = await Promise.all([markAllNotificationsRead(deps, { patientId: p }), markAllNotificationsRead(deps, { patientId: p })]);
    const total = (x.ok ? x.updated : 0) + (y.ok ? y.updated : 0);
    expect(total).toBe(6);
  });
  it("writes no audit event and no outbox event", async () => {
    const p = await makePatient();
    await add(p, "2026-11-01T00:00:00Z");
    const before = [await count("AuditEvent"), await count("OutboxEvent")];
    await markAllNotificationsRead(deps, { patientId: p });
    expect([await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });
});
