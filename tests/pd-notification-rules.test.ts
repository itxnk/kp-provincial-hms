// PD-3 (no database): the M18 rules. Template catalogue and wording (G-5), payload validation, the date-range rule of the list route, and the
// internal createInAppNotification over a RECORDING fake transaction: validation stops before any SQL, and the audit and outbox rows carry no payload or wording.
import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_IN_APP_CREATED,
  NOTIFICATION_TEMPLATES,
  PAYLOAD_LIMITS,
  createInAppNotification,
  isUuid,
  manifest,
  renderNotification,
  validateInAppNotification,
} from "../src/modules/integrations-outbox";
import { notificationDateRange } from "../src/lib/patient-portal/notifications-handlers";
import { parseListQuery, RESOURCE_LISTS } from "../src/lib/patient-portal/list-query";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const PATIENT = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const KEY = "0b9f8e7d-6c5b-4a39-8271-605f4e3d2c1b";

describe("template catalogue (G-5)", () => {
  it("the synthetic template has no wording; the five real templates carry provisional wording (G-5)", () => {
    expect(Object.keys(NOTIFICATION_TEMPLATES)).toEqual(["SYNTHETIC_NOTICE", "APPOINTMENT_BOOKED", "APPOINTMENT_CANCELLED", "PHONE_NUMBER_CHANGED", "RECORD_RELEASED", "PRESCRIPTION_ISSUED"]);
    expect(NOTIFICATION_TEMPLATES.SYNTHETIC_NOTICE!.wording).toBeNull();
    expect(renderNotification("SYNTHETIC_NOTICE", { noticeRef: "A1" })).toEqual({ title: null, body: null });
    expect(renderNotification("NOT_IN_THE_CATALOGUE", {})).toEqual({ title: null, body: null });
    for (const c of ["APPOINTMENT_BOOKED", "APPOINTMENT_CANCELLED", "PHONE_NUMBER_CHANGED", "RECORD_RELEASED", "PRESCRIPTION_ISSUED"]) {
      const w = NOTIFICATION_TEMPLATES[c]!.wording;
      expect(w).not.toBeNull();
      // provisional wording holds no placeholders and no digits, so it can never carry a phone number, CNIC, date or id
      expect(w!.title + w!.body).not.toMatch(/[{}0-9]/);
      const r = renderNotification(c, {});
      expect(r.title).toBe(w!.title);
      expect(r.body).toBe(w!.body);
    }
  });
  it("once a template has wording, placeholders are filled from the payload only (test catalogue, test strings)", () => {
    const cat = { T_TEST: { code: "T_TEST", payloadKeys: ["ref"], wording: { title: "Title {ref}", body: "Body {ref} {missing}" } } };
    expect(renderNotification("T_TEST", { ref: "X9" }, cat)).toEqual({ title: "Title X9", body: "Body X9 " });
  });
  it("the module is M18, owns Notification, and declares its event", () => {
    expect(manifest.id).toBe("M18");
    expect(manifest.ownedModels).toEqual(["Notification"]);
    expect(manifest.publishedEvents).toContain(NOTIFICATION_IN_APP_CREATED);
  });
});

describe("validateInAppNotification", () => {
  it("accepts a known template with an empty or a minimal payload", () => {
    expect(validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE" })).toEqual({ ok: true, payload: {} });
    expect(validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: "REF-1" } })).toEqual({ ok: true, payload: { noticeRef: "REF-1" } });
  });
  it("refuses an unknown template code, whatever its type", () => {
    for (const t of ["APPROVED_SOMETHING", "", undefined, 7, null]) {
      const r = validateInAppNotification({ templateCode: t });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0]!.field).toBe("templateCode");
    }
  });
  it("refuses a payload that is not a flat object of short scalars with keys the template accepts", () => {
    const bad: unknown[] = [null, [1], "x", 5, { other: "x" }, { noticeRef: { a: 1 } }, { noticeRef: [1] }, { noticeRef: "" }, { noticeRef: "x".repeat(PAYLOAD_LIMITS.maxStringLength + 1) }, { noticeRef: "a\nb" }, { noticeRef: Number.NaN }];
    for (const payload of bad) expect(validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE", payload }).ok, JSON.stringify(payload)).toBe(false);
  });
  it("refuses a CNIC or a phone number in the payload, in any usual spelling", () => {
    for (const v of ["3520212345671", "35202-1234567-1", "35202 1234567 1", "03001234567", "0300 1234567", "+923001234567", "0300-1234567", "923001234567"]) {
      const r = validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: v } });
      expect(r.ok, v).toBe(false);
      if (!r.ok) expect(r.errors[0]).toEqual({ field: "payload.noticeRef", message: "The payload must not contain personal identifiers." });
    }
    expect(validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: "REF-2026-000123" } }).ok).toBe(true);
  });
  it("an error never echoes the refused value", () => {
    const r = validateInAppNotification({ templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: "3520212345671" } });
    expect(JSON.stringify(r)).not.toContain("3520212345671");
  });
  it("isUuid", () => {
    expect(isUuid(PATIENT)).toBe(true);
    for (const v of ["", "abc", "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5", `${PATIENT}x`, null, 5]) expect(isUuid(v)).toBe(false);
  });
});

describe("notificationDateRange (UTC, both ends inclusive)", () => {
  const range = (qs: string) => {
    const p = new URLSearchParams(qs);
    const r = parseListQuery(p, RESOURCE_LISTS.notifications);
    if (!r.ok) throw new Error("test query must parse");
    return notificationDateRange(r.query, p);
  };
  it("no dates, no bounds", () => expect(range("")).toEqual({}));
  it("a date-only `to` runs to the end of that day: the bound is the start of the next day", () => {
    expect(range("from=2026-11-01&to=2026-11-16")).toEqual({ createdFrom: new Date("2026-11-01T00:00:00.000Z"), createdBefore: new Date("2026-11-17T00:00:00.000Z") });
  });
  it("a `to` with a time includes that instant", () => {
    expect(range("to=2026-11-16T10:00:00Z")).toEqual({ createdBefore: new Date("2026-11-16T10:00:00.001Z") });
  });
});

// A recording stand-in for the caller's transaction: no database. Every statement and its bound values are kept.
function fakeTx(insertedRows: number) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const tx: SqlDb = {
    $executeRawUnsafe: async (sql, ...values) => {
      calls.push({ sql, values });
      return /INSERT INTO "Notification"/.test(sql) ? insertedRows : 1;
    },
    $queryRawUnsafe: (async (sql: string, ...values: unknown[]) => {
      calls.push({ sql, values });
      return [];
    }) as SqlDb["$queryRawUnsafe"],
  };
  return { tx, calls };
}
const ctx: RequestContext = { principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" };

describe("createInAppNotification (internal API)", () => {
  it("an invalid request is a VALIDATION result and NO statement is executed", async () => {
    const { tx, calls } = fakeTx(1);
    const r = await createInAppNotification(tx, ctx, { patientId: "not-a-uuid", templateCode: "NOPE", payload: { x: 1 }, idempotencyKey: "bad" });
    expect(r.ok).toBe(false);
    // The payload key `x` is not reported: with no such template there is no key list to check it against.
    if (!r.ok && r.code === "VALIDATION") expect(r.errors.map((e) => e.field).sort(compareAsText)).toEqual(["idempotencyKey", "patientId", "templateCode"]);
    expect(calls).toHaveLength(0);
  });
  it("writes the notification, then the audit event, then the outbox event, in that order, and returns created", async () => {
    const { tx, calls } = fakeTx(1);
    const r = await createInAppNotification(tx, ctx, { patientId: PATIENT, templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: "REF-1" }, idempotencyKey: KEY });
    expect(r).toMatchObject({ ok: true, created: true });
    expect(calls.map((c) => /INTO "(\w+)"/.exec(c.sql)![1])).toEqual(["Notification", "AuditEvent", "OutboxEvent"]);
    const insert = calls[0]!;
    expect(insert.sql).toContain("'IN_APP'");
    expect(insert.values).toContain(KEY);
    expect(insert.values).toContain(PATIENT);
  });
  it("neither the audit event nor the outbox event holds the payload value", async () => {
    const { tx, calls } = fakeTx(1);
    await createInAppNotification(tx, ctx, { patientId: PATIENT, templateCode: "SYNTHETIC_NOTICE", payload: { noticeRef: "REF-SECRETISH-77" }, idempotencyKey: KEY });
    for (const c of calls.slice(1)) expect(JSON.stringify(c.values), c.sql.slice(0, 30)).not.toContain("REF-SECRETISH-77");
  });
  it("a repeated idempotency key for the SAME notification is created: false and writes no audit and no outbox", async () => {
    const calls: Array<{ sql: string }> = [];
    const tx: SqlDb = {
      $executeRawUnsafe: async (sql) => {
        calls.push({ sql });
        return 0; // ON CONFLICT DO NOTHING
      },
      $queryRawUnsafe: (async (sql: string) => {
        calls.push({ sql });
        return [{ notificationId: "11111111-1111-4111-8111-111111111111", patientId: PATIENT, templateCode: "SYNTHETIC_NOTICE", channelCode: "IN_APP" }];
      }) as SqlDb["$queryRawUnsafe"],
    };
    const r = await createInAppNotification(tx, ctx, { patientId: PATIENT, templateCode: "SYNTHETIC_NOTICE", idempotencyKey: KEY });
    expect(r).toEqual({ ok: true, notificationId: "11111111-1111-4111-8111-111111111111", created: false });
    expect(calls.some((c) => /AuditEvent|OutboxEvent/.test(c.sql))).toBe(false);
  });
  it("a repeated key that belongs to ANOTHER patient is an IDEMPOTENCY_CONFLICT, never the other patient's id", async () => {
    const tx: SqlDb = {
      $executeRawUnsafe: async () => 0,
      $queryRawUnsafe: (async () => [{ notificationId: "11111111-1111-4111-8111-111111111111", patientId: "99999999-9999-4999-8999-999999999999", templateCode: "SYNTHETIC_NOTICE", channelCode: "IN_APP" }]) as SqlDb["$queryRawUnsafe"],
    };
    expect(await createInAppNotification(tx, ctx, { patientId: PATIENT, templateCode: "SYNTHETIC_NOTICE", idempotencyKey: KEY })).toEqual({ ok: false, code: "IDEMPOTENCY_CONFLICT" });
  });
});
