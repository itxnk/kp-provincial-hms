// PD-3 (D-70): every constraint on Notification. Needs Postgres: rebuilds the test database from empty, so it also proves the two migrations apply in order.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";

let db: Client;
beforeAll(async () => { db = await resetAndMigrate(); });
afterAll(async () => { await db.end(); });

const rejects = async (p: Promise<unknown>, name: string) => {
  let msg = "";
  try { await p; } catch (e) { msg = String((e as Error).message); }
  expect(msg, "expected the database to refuse this").toContain(name);
};
const patient = async () => {
  const patientId = id();
  await db.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','PENDING',now())`, [patientId, Buffer.alloc(32, 9)]);
  return patientId;
};
const staff = async () => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic Staff','ACTIVE',now())`, [userId]);
  return userId;
};

interface Row {
  patientId?: string | null;
  recipientUserId?: string | null;
  channelCode?: string;
  templateCode?: string;
  payload?: string;
  providerCode?: string | null;
  status?: string;
  idempotencyKey?: string;
  sentAt?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
}
const T = "2026-11-16T10:00:00Z";
/** What the database really holds for a patient's notifications (so a test proves the stored row, not only that the insert did not throw). */
const rowsFor = async (patientId: string) =>
  (await db.query(`SELECT "templateCode","status","payload","readAt","recipientUserId","patientId" FROM "Notification" WHERE "patientId" = $1`, [patientId])).rows as {
    templateCode: string; status: string; payload: unknown; readAt: Date | null; recipientUserId: string | null; patientId: string | null;
  }[];
const rowsForStaff = async (userId: string) =>
  (await db.query(`SELECT "recipientUserId","patientId" FROM "Notification" WHERE "recipientUserId" = $1`, [userId])).rows as { recipientUserId: string | null; patientId: string | null }[];
/** A valid IN_APP row for `patientId`, with any column overridden. */
const insert = (patientId: string | null, o: Row = {}) =>
  db.query(
    `INSERT INTO "Notification"("notificationId","recipientUserId","patientId","channelCode","templateCode","payload","providerCode","status","idempotencyKey","sentAt","deliveredAt","readAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10::timestamptz,$11::timestamptz,$12::timestamptz,now())`,
    [
      id(),
      o.recipientUserId ?? null,
      o.patientId === undefined ? patientId : o.patientId,
      o.channelCode ?? "IN_APP",
      o.templateCode ?? "SYNTHETIC_NOTICE",
      o.payload ?? "{}",
      o.providerCode ?? null,
      o.status ?? "SENT",
      o.idempotencyKey ?? id(),
      o.sentAt === undefined ? (["SENT", "DELIVERED"].includes(o.status ?? "SENT") ? T : null) : o.sentAt,
      o.deliveredAt ?? null,
      o.readAt ?? null,
    ],
  );

describe("Notification: shape", () => {
  it("a valid IN_APP row is stored with createdAt defaulted and readAt NULL (unread)", async () => {
    const p = await patient();
    await insert(p);
    const r = await db.query(`SELECT "channelCode","status","readAt","createdAt" FROM "Notification" WHERE "patientId" = $1`, [p]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].readAt).toBeNull();
    expect(r.rows[0].createdAt).toBeDefined();
  });
  it("readAt is a TIMESTAMPTZ and the payload is JSONB", async () => {
    const r = await db.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'Notification' AND column_name IN ('readAt','payload','createdAt') ORDER BY column_name`);
    expect(r.rows).toEqual([
      { column_name: "createdAt", data_type: "timestamp with time zone" },
      { column_name: "payload", data_type: "jsonb" },
      { column_name: "readAt", data_type: "timestamp with time zone" },
    ]);
  });
  it("the list index (patientId, createdAt) exists", async () => {
    const r = await db.query(`SELECT 1 FROM pg_indexes WHERE tablename = 'Notification' AND indexname = 'Notification_patientId_createdAt_idx'`);
    expect(r.rows).toHaveLength(1);
  });
  it("column sizes are enforced (provider code 60, template code 60)", async () => {
    const p = await patient();
    await rejects(insert(p, { providerCode: "x".repeat(61) }), "value too long");
    await rejects(insert(p, { templateCode: "A".repeat(61) }), "value too long");
    await insert(p, { templateCode: "A".repeat(60), providerCode: "x".repeat(60) });
  });
});

describe("ck_notification_channel and ck_notification_status (Data Dictionary lists)", () => {
  it("only SMS, EMAIL, PUSH and IN_APP are channels", async () => {
    const p = await patient();
    for (const c of ["SMS", "EMAIL", "PUSH", "IN_APP"]) await insert(p, { channelCode: c });
    for (const c of ["FAX", "in_app", "", "WHATSAPP"]) await rejects(insert(p, { channelCode: c }), "ck_notification_channel");
  });
  it("only PENDING, QUEUED, SENT, DELIVERED, FAILED and EXPIRED are statuses", async () => {
    const p = await patient();
    for (const s of ["PENDING", "QUEUED", "SENT", "FAILED", "EXPIRED"]) await insert(p, { status: s });
    await insert(p, { status: "DELIVERED", sentAt: T, deliveredAt: T });
    for (const s of ["READ", "sent", "", "DONE"]) await rejects(insert(p, { status: s }), "ck_notification_status");
  });
});

describe("ck_notification_one_recipient (PROPOSED, D-70)", () => {
  it("a staff-only row and a patient-only row are fine", async () => {
    const staffId = await staff();
    const patientId = await patient();
    await insert(null, { patientId: null, recipientUserId: staffId });
    await insert(patientId);
    // The staff-only row names only the staff user; the patient-only row names only the patient.
    expect(await rowsForStaff(staffId)).toEqual([{ recipientUserId: staffId, patientId: null }]);
    expect(await rowsFor(patientId)).toMatchObject([{ recipientUserId: null, patientId }]);
  });
  it("a row with no recipient is refused", async () => {
    await rejects(insert(null, { patientId: null }), "ck_notification_one_recipient");
  });
  it("a row with BOTH a staff and a patient recipient is refused", async () => {
    await rejects(insert(await patient(), { recipientUserId: await staff() }), "ck_notification_one_recipient");
  });
});

describe("ck_notification_read_in_app (PROPOSED, D-70)", () => {
  it("an IN_APP row may be read", async () => {
    const patientId = await patient();
    await insert(patientId, { readAt: T });
    const rows = await rowsFor(patientId);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.readAt?.toISOString()).toBe("2026-11-16T10:00:00.000Z");
  });
  it("a read time on any other channel is refused", async () => {
    const p = await patient();
    for (const c of ["SMS", "EMAIL", "PUSH"]) await rejects(insert(p, { channelCode: c, readAt: T }), "ck_notification_read_in_app");
  });
  it("an existing SMS row cannot be marked read afterwards either", async () => {
    const p = await patient();
    await insert(p, { channelCode: "SMS" });
    await rejects(db.query(`UPDATE "Notification" SET "readAt" = now() WHERE "patientId" = $1 AND "channelCode" = 'SMS'`, [p]), "ck_notification_read_in_app");
  });
});

describe("ck_notification_sent_at and ck_notification_delivered_at (PROPOSED, D-70)", () => {
  it("SENT and DELIVERED need a sent time", async () => {
    const p = await patient();
    await rejects(insert(p, { status: "SENT", sentAt: null }), "ck_notification_sent_at");
    await rejects(insert(p, { status: "DELIVERED", sentAt: null, deliveredAt: T }), "ck_notification_sent_at");
  });
  it("DELIVERED needs a delivery time", async () => {
    await rejects(insert(await patient(), { status: "DELIVERED", sentAt: T, deliveredAt: null }), "ck_notification_delivered_at");
  });
  it("PENDING, QUEUED, FAILED and EXPIRED need neither", async () => {
    const p = await patient();
    for (const s of ["PENDING", "QUEUED", "FAILED", "EXPIRED"]) await insert(p, { status: s, sentAt: null });
    const statuses = (await rowsFor(p)).map((r) => r.status);
    expect(statuses).toHaveLength(4);
    expect(statuses).toEqual(expect.arrayContaining(["PENDING", "QUEUED", "FAILED", "EXPIRED"]));
  });
});

describe("ck_notification_template_code and ck_notification_payload_object (PROPOSED, D-70)", () => {
  it("a template code is 3 to 60 upper-case letters, digits and underscores, starting with a letter", async () => {
    const p = await patient();
    for (const t of ["SYNTHETIC_NOTICE", "ABC", "A1_B2"]) await insert(p, { templateCode: t });
    const stored = (await rowsFor(p)).map((r) => r.templateCode);
    expect(stored).toHaveLength(3); // the refused codes below add nothing
    expect(stored).toEqual(expect.arrayContaining(["SYNTHETIC_NOTICE", "ABC", "A1_B2"]));
    for (const t of ["AB", "synthetic_notice", "AB CD", "1ABC", "_ABC", "ABC-DEF", ""]) await rejects(insert(p, { templateCode: t }), "ck_notification_template_code");
  });
  it("the payload must be a JSON object: a string, number, array, boolean or null is refused", async () => {
    const p = await patient();
    await insert(p, { payload: "{}" });
    await insert(p, { payload: '{"noticeRef":"REF-1"}' });
    const payloads = (await rowsFor(p)).map((r) => r.payload);
    expect(payloads).toHaveLength(2);
    expect(payloads).toEqual(expect.arrayContaining([{}, { noticeRef: "REF-1" }]));
    for (const v of ['"text"', "5", "[]", '["a"]', "true"]) await rejects(insert(p, { payload: v }), "ck_notification_payload_object");
    await rejects(insert(p, { payload: "null" }), "ck_notification_payload_object");
  });
});

describe("keys", () => {
  it("idempotencyKey is unique", async () => {
    const p = await patient();
    const key = id();
    await insert(p, { idempotencyKey: key });
    await rejects(insert(p, { idempotencyKey: key }), "Notification_idempotencyKey_key");
  });
  it("patientId and recipientUserId must be real rows", async () => {
    await rejects(insert(id()), "Notification_patientId_fkey");
    await rejects(insert(null, { patientId: null, recipientUserId: id() }), "Notification_recipientUserId_fkey");
  });
  it("a patient or a staff user who has notifications cannot be deleted (RESTRICT)", async () => {
    const p = await patient();
    await insert(p);
    await rejects(db.query(`DELETE FROM "Patient" WHERE "patientId" = $1`, [p]), "Notification_patientId_fkey");
    const u = await staff();
    await insert(null, { patientId: null, recipientUserId: u });
    await rejects(db.query(`DELETE FROM "GlobalUser" WHERE "userId" = $1`, [u]), "Notification_recipientUserId_fkey");
  });
});
