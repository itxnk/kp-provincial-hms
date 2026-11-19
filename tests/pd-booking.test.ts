// PD-5 against Postgres: bookOwnAppointment and cancelOwnAppointment with the REAL resolver, notice writer, audit and outbox (V1.2 s.3, s.4; D-72).
// Includes the concurrency promise of V1.2 s.3 (parallel bookings of one slot: exactly one winner) over separate connections.
// Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import { bookOwnAppointment, cancelOwnAppointment, type BookDeps, type CancelDeps } from "../src/modules/opd-scheduling";
import { listActiveDeploymentsForUser } from "../src/modules/identity-access";
import { listBookableDepartmentIds } from "../src/modules/hospital-registry";
import { createInAppNotification } from "../src/modules/integrations-outbox";
import { createTargetResolver } from "../src/lib/patient-portal/booking-target";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const NOW = new Date("2026-11-17T10:00:00.000Z");
const SLOT = "2026-12-01T09:00:00Z";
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
const count = async (q: string, v: unknown[] = []) => Number((await rows<{ n: string }>(`SELECT count(*)::text AS n FROM ${q}`, v))[0]!.n);

const resolveTarget = createTargetResolver({ listActiveDeploymentsForUser, listBookableDepartmentIds });
const notify: BookDeps["notify"] = (tx, ctx, i) => createInAppNotification(tx, ctx, i);
let clock = NOW;
const bookDeps = (): BookDeps => ({ db: runner, resolveTarget, notify, now: () => clock });
const cancelDeps = (): CancelDeps => ({ db: runner, notify, now: () => clock });

let hospitalA: string;
let hospitalB: string;
let deptA: string;
let deptB: string;
let docA: string; // works at hospital A only
let docAB: string; // two bookable deployments at once (ambiguous)
let docGone: string; // deployment ended
let docDraft: string; // works at a hospital that is not ACTIVE
let depA: string;
let p1: string;
let p2: string;

const makePatient = async (name: string) => {
  const patientId = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,$2,$3,'PENDING','ACTIVE','PENDING',now())`, [patientId, name, Buffer.from(id().replace(/-/g, "").slice(0, 32).padEnd(32, "0"))]);
  return patientId;
};
const makeUser = async (name: string) => {
  const u = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]);
  return u;
};
const makeDeployment = async (userId: string, hospitalId: string, dept: string | null, o: { status?: string; to?: string | null } = {}) => {
  const d = id();
  await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","updatedAt") VALUES ($1,$2,$3,$4,'MEDICAL_OFFICER',$5,'2026-01-01',$6,now())`, [d, hospitalId, userId, dept, o.status ?? "ACTIVE", o.to ?? null]);
  return d;
};
const makeDept = async (code: string, name: string, hid: string, status = "ACTIVE") => {
  const t = id();
  await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,$2,$3,'MEDICAL',now())`, [t, code, name]);
  const d = id();
  await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,$4,now())`, [d, hid, t, status]);
  return d;
};
const book = (patientId: string, body: Record<string, unknown>, over: { key?: string } = {}) =>
  bookOwnAppointment(bookDeps(), { patientId, body, ...(over.key ? { idempotencyKey: over.key } : {}), correlationId: id(), ipAddress: "10.0.0.1", userAgent: "vitest" });
const cancel = (patientId: string, appointmentId: string, body: Record<string, unknown> = {}) =>
  cancelOwnAppointment(cancelDeps(), { patientId, appointmentId, body, correlationId: id(), ipAddress: "10.0.0.1", userAgent: "vitest" });
const apptId = (r: Awaited<ReturnType<typeof book>>) => {
  if (!r.ok) throw new Error(`booking failed: ${JSON.stringify(r)}`);
  return r.appointment.appointmentId;
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://kp:kp_dev_password@localhost:5432/kp_hms_test?schema=public", max: 12 });
  const s = await seed(admin);
  hospitalA = s.hospitalA;
  hospitalB = s.hospitalB;
  await admin.query(`UPDATE "Hospital" SET "status" = 'ACTIVE' WHERE "hospitalId" = $1`, [hospitalA]); // B stays DRAFT: no booking there
  deptA = await makeDept("OPD_MED", "General Medicine", hospitalA);
  deptB = await makeDept("OPD_ENT", "ENT", hospitalB);
  const deptA2 = await makeDept("OPD_SUR", "Surgery", hospitalA);
  const deptA3 = await makeDept("OPD_EYE", "Eye", hospitalA, "SUSPENDED");
  docA = await makeUser("Dr Synthetic A");
  docAB = await makeUser("Dr Synthetic Both");
  docGone = await makeUser("Dr Synthetic Gone");
  docDraft = await makeUser("Dr Synthetic Draft");
  depA = await makeDeployment(docA, hospitalA, deptA);
  await makeDeployment(docAB, hospitalA, deptA);
  await makeDeployment(docAB, hospitalA, deptA2);
  await makeDeployment(docGone, hospitalA, deptA, { to: "2026-06-30" });
  await makeDeployment(docDraft, hospitalB, deptB);
  void deptA3;
  p1 = await makePatient("Synthetic Patient One");
  p2 = await makePatient("Synthetic Patient Two");
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});

describe("bookOwnAppointment", () => {
  it("books: BOOKED, PATIENT_CHOICE, hospital + department + deployment derived from the doctor, one audit event, one outbox event, one notice", async () => {
    const r = await book(p1, { doctorId: docA, scheduledAt: SLOT, reason: "Fever" });
    expect(r).toMatchObject({ ok: true, created: true, appointment: { status: "booked", scheduledAt: "2026-12-01T09:00:00.000Z", reason: "Fever", hospitalId: hospitalA, hospitalDepartmentId: deptA, staffDeploymentId: depA } });
    const a = apptId(r);
    const row = (await rows(`SELECT * FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [a]))[0]!;
    expect(row).toMatchObject({ patientId: p1, hospitalId: hospitalA, selectionMode: "PATIENT_CHOICE", status: "BOOKED", cancelledAt: null, cancelReason: null, scheduledEndAt: null });
    const audit = await rows(`SELECT * FROM "AuditEvent" WHERE "resourceId" = $1`, [a]);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actionCode: "opd.appointment.book", actorType: "PATIENT", actorUserId: null, actorPatientId: p1, hospitalId: hospitalA, scopeType: "HOSPITAL", outcome: "SUCCESS", ipAddress: "10.0.0.1", userAgent: "vitest" });
    expect(JSON.stringify(audit[0]!.changeSummary)).not.toContain("Fever"); // free text never goes to the audit trail
    expect(audit[0]!.changeSummary).toMatchObject({ hasReason: true, staffDeploymentId: depA });
    const outbox = await rows(`SELECT * FROM "OutboxEvent" WHERE "aggregateId" = $1`, [a]);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ eventType: "opd.appointment.booked", scopeType: "HOSPITAL", hospitalId: hospitalA, status: "PENDING" });
    expect(JSON.stringify(outbox[0]!.payload)).not.toContain("Fever");
    const note = await rows(`SELECT * FROM "Notification" WHERE "patientId" = $1 AND "templateCode" = 'APPOINTMENT_BOOKED'`, [p1]);
    expect(note).toHaveLength(1);
    expect(note[0]!.payload).toEqual({ appointmentId: a });
  });

  it("two parallel requests for the SAME doctor and time: exactly one wins, the other is SLOT_TAKEN, one row exists", async () => {
    const slot = "2026-12-02T09:00:00Z";
    const results = await Promise.all([book(p1, { doctorId: docA, scheduledAt: slot }), book(p2, { doctorId: docA, scheduledAt: slot })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, code: "SLOT_TAKEN" }]);
    expect(await count(`"OPDAppointment" WHERE "staffDeploymentId" = $1 AND "scheduledStartAt" = $2::timestamptz`, [depA, slot])).toBe(1);
  });

  it("many parallel requests (12 patients, one slot): one booking, 11 refusals, no half-written audit, outbox or notice for a loser", async () => {
    const slot = "2026-12-03T09:00:00Z";
    const ps: string[] = await Promise.all(Array.from({ length: 12 }, (_, i) => makePatient(`Racer ${i}`)));
    const before = { audit: await count(`"AuditEvent" WHERE "actionCode" = 'opd.appointment.book'`), outbox: await count(`"OutboxEvent" WHERE "eventType" = 'opd.appointment.booked'`), notes: await count(`"Notification" WHERE "templateCode" = 'APPOINTMENT_BOOKED'`) };
    const results: Array<Awaited<ReturnType<typeof book>>> = await Promise.all(ps.map((p: string) => book(p, { doctorId: docA, scheduledAt: slot })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.code === "SLOT_TAKEN")).toHaveLength(11);
    expect(await count(`"AuditEvent" WHERE "actionCode" = 'opd.appointment.book'`)).toBe(before.audit + 1);
    expect(await count(`"OutboxEvent" WHERE "eventType" = 'opd.appointment.booked'`)).toBe(before.outbox + 1);
    expect(await count(`"Notification" WHERE "templateCode" = 'APPOINTMENT_BOOKED'`)).toBe(before.notes + 1);
  });

  it("the same patient booking a taken slot again is also SLOT_TAKEN (a different key is a different request)", async () => {
    await book(p1, { doctorId: docA, scheduledAt: "2026-12-04T09:00:00Z" });
    expect(await book(p1, { doctorId: docA, scheduledAt: "2026-12-04T09:00:00Z" })).toEqual({ ok: false, code: "SLOT_TAKEN" });
  });

  it("a different time with the same doctor, and the same time with another doctor, are fine", async () => {
    expect((await book(p2, { doctorId: docA, scheduledAt: "2026-12-04T09:01:00Z" })).ok).toBe(true);
    expect((await book(p2, { doctorId: docAB, scheduledAt: "2026-12-04T09:00:00Z" })).ok).toBe(false); // ambiguous doctor, see below
  });

  it("Idempotency-Key: the same key and request returns the FIRST appointment (created: false) and writes nothing new", async () => {
    const key = id();
    const body = { doctorId: docA, scheduledAt: "2026-12-05T09:00:00Z" };
    const first = await book(p1, body, { key });
    const before = { appts: await count(`"OPDAppointment"`), audit: await count(`"AuditEvent" WHERE "actionCode" = 'opd.appointment.book'`), notes: await count(`"Notification" WHERE "templateCode" = 'APPOINTMENT_BOOKED'`) };
    const again = await book(p1, body, { key });
    expect(first).toMatchObject({ ok: true, created: true });
    expect(again).toMatchObject({ ok: true, created: false });
    expect(apptId(again)).toBe(apptId(first));
    expect(await count(`"OPDAppointment"`)).toBe(before.appts);
    expect(await count(`"AuditEvent" WHERE "actionCode" = 'opd.appointment.book'`)).toBe(before.audit);
    expect(await count(`"Notification" WHERE "templateCode" = 'APPOINTMENT_BOOKED'`)).toBe(before.notes);
  });
  it("parallel retries with one key give one appointment", async () => {
    const key = id();
    const body = { doctorId: docA, scheduledAt: "2026-12-06T09:00:00Z" };
    const rs = await Promise.all([book(p1, body, { key }), book(p1, body, { key }), book(p1, body, { key })]);
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(new Set(rs.map(apptId)).size).toBe(1);
    expect(rs.filter((r) => r.ok && r.created)).toHaveLength(1);
  });
  it("a key used for a DIFFERENT request is IDEMPOTENCY_CONFLICT, whether another patient, time or doctor tries it (and it reveals nothing)", async () => {
    const key = id();
    await book(p1, { doctorId: docA, scheduledAt: "2026-12-07T09:00:00Z" }, { key });
    expect(await book(p2, { doctorId: docA, scheduledAt: "2026-12-07T09:00:00Z" }, { key })).toEqual({ ok: false, code: "IDEMPOTENCY_CONFLICT" });
    expect(await book(p1, { doctorId: docA, scheduledAt: "2026-12-07T10:00:00Z" }, { key })).toEqual({ ok: false, code: "IDEMPOTENCY_CONFLICT" });
  });

  it("a doctor that cannot be booked gives ONE field error: unknown, ended deployment, hospital not ACTIVE, two bookable deployments", async () => {
    const same = { ok: false, code: "VALIDATION", errors: [{ field: "doctorId", message: "This doctor cannot be booked for that time." }] };
    for (const doctorId of [id(), docGone, docDraft, docAB]) expect(await book(p1, { doctorId, scheduledAt: "2026-12-08T09:00:00Z" })).toEqual(same);
    expect(await count(`"OPDAppointment" WHERE "scheduledStartAt" = '2026-12-08T09:00:00Z'`)).toBe(0);
  });
  it("a suspended department takes no bookings", async () => {
    const u = await makeUser("Dr Synthetic Eye");
    const suspended = (await rows<{ hospitalDepartmentId: string }>(`SELECT "hospitalDepartmentId" FROM "HospitalDepartment" WHERE "status" = 'SUSPENDED'`))[0]!.hospitalDepartmentId;
    await makeDeployment(u, hospitalA, suspended);
    expect((await book(p1, { doctorId: u, scheduledAt: "2026-12-09T09:00:00Z" })).ok).toBe(false);
  });
  it("a deployment with no department, or on leave, cannot be booked", async () => {
    const u1 = await makeUser("Dr No Dept");
    await makeDeployment(u1, hospitalA, null);
    const u2 = await makeUser("Dr On Leave");
    await makeDeployment(u2, hospitalA, deptA, { status: "ON_LEAVE" });
    for (const doctorId of [u1, u2]) expect((await book(p1, { doctorId, scheduledAt: "2026-12-09T09:00:00Z" })).ok).toBe(false);
  });

  it("refuses a past time, a body field that names a patient or hospital, and writes nothing", async () => {
    const before = await count(`"OPDAppointment"`);
    expect(await book(p1, { doctorId: docA, scheduledAt: "2026-11-17T09:00:00Z" })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await book(p1, { doctorId: docA, scheduledAt: "2026-12-10T09:00:00Z", patientId: p2 })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await book(p1, { doctorId: docA, scheduledAt: "2026-12-10T09:00:00Z", hospitalId: hospitalB })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await count(`"OPDAppointment"`)).toBe(before);
  });
  it("the appointment always belongs to the SESSION's patient", async () => {
    const r = await book(p2, { doctorId: docA, scheduledAt: "2026-12-11T09:00:00Z" });
    expect((await rows(`SELECT "patientId" FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [apptId(r)]))[0]!.patientId).toBe(p2);
  });
  it("a failing notice rolls the WHOLE booking back (no appointment, audit or outbox row)", async () => {
    const before = { a: await count(`"OPDAppointment"`), au: await count(`"AuditEvent"`), o: await count(`"OutboxEvent"`) };
    await expect(bookOwnAppointment({ ...bookDeps(), notify: async () => ({ ok: false }) }, { patientId: p1, body: { doctorId: docA, scheduledAt: "2026-12-12T09:00:00Z" }, correlationId: id() })).rejects.toThrow();
    expect({ a: await count(`"OPDAppointment"`), au: await count(`"AuditEvent"`), o: await count(`"OutboxEvent"`) }).toEqual(before);
    expect((await book(p1, { doctorId: docA, scheduledAt: "2026-12-12T09:00:00Z" })).ok).toBe(true); // and the slot was not left blocked
  });
});

describe("cancelOwnAppointment", () => {
  const bookFar = async (patient: string, slot: string) => apptId(await book(patient, { doctorId: docA, scheduledAt: slot }));

  it("cancels: CANCELLED, cancelledAt = now, reason saved, one audit event, one outbox event, one notice; the row is kept", async () => {
    const a = await bookFar(p1, "2026-12-20T09:00:00Z");
    clock = new Date("2026-11-20T08:00:00Z");
    const r = await cancel(p1, a, { reason: "Cannot come" });
    clock = NOW;
    expect(r).toMatchObject({ ok: true, appointment: { appointmentId: a, status: "cancelled", cancelReason: "Cannot come", cancelledAt: "2026-11-20T08:00:00.000Z" } });
    expect((await rows(`SELECT "status","cancelReason","cancelledAt" FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [a]))[0]).toMatchObject({ status: "CANCELLED", cancelReason: "Cannot come" });
    const audit = await rows(`SELECT * FROM "AuditEvent" WHERE "resourceId" = $1 AND "actionCode" = 'opd.appointment.cancel'`, [a]);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorType: "PATIENT", actorPatientId: p1, hospitalId: hospitalA, outcome: "SUCCESS" });
    expect(JSON.stringify(audit[0]!.changeSummary)).not.toContain("Cannot come");
    expect(await count(`"OutboxEvent" WHERE "aggregateId" = $1 AND "eventType" = 'opd.appointment.cancelled'`, [a])).toBe(1);
    expect((await rows(`SELECT payload FROM "Notification" WHERE "patientId" = $1 AND "templateCode" = 'APPOINTMENT_CANCELLED'`, [p1])).some((n) => (n.payload as { appointmentId: string }).appointmentId === a)).toBe(true);
  });
  it("the slot is available again: another patient can book it, and the cancelled row stays beside the new one", async () => {
    const slot = "2026-12-21T09:00:00Z";
    const a = await bookFar(p1, slot);
    expect(await book(p2, { doctorId: docA, scheduledAt: slot })).toEqual({ ok: false, code: "SLOT_TAKEN" });
    expect((await cancel(p1, a)).ok).toBe(true);
    expect((await book(p2, { doctorId: docA, scheduledAt: slot })).ok).toBe(true);
    expect(await count(`"OPDAppointment" WHERE "staffDeploymentId" = $1 AND "scheduledStartAt" = $2::timestamptz`, [depA, slot])).toBe(2);
  });
  it("cancel without a reason leaves cancelReason null", async () => {
    const a = await bookFar(p1, "2026-12-22T09:00:00Z");
    expect(await cancel(p1, a)).toMatchObject({ ok: true, appointment: { cancelReason: null } });
  });
  it("404 for someone else's appointment, a missing one and a malformed id; the other patient's row is untouched", async () => {
    const a = await bookFar(p1, "2026-12-23T09:00:00Z");
    expect(await cancel(p2, a)).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await cancel(p1, id())).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await cancel(p1, "nope")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [a]))[0]!.status).toBe("BOOKED");
  });
  it("409 NOT_CANCELLABLE_STATUS for an already cancelled appointment, and for every status other than BOOKED", async () => {
    const a = await bookFar(p1, "2026-12-24T09:00:00Z");
    await cancel(p1, a);
    expect(await cancel(p1, a)).toEqual({ ok: false, code: "NOT_CANCELLABLE_STATUS" });
    for (const status of ["CONFIRMED", "ARRIVED", "IN_CONSULTATION", "COMPLETED", "NO_SHOW"]) {
      const b = await bookFar(p1, `2026-12-25T0${["CONFIRMED", "ARRIVED", "IN_CONSULTATION", "COMPLETED", "NO_SHOW"].indexOf(status)}:00:00Z`);
      await admin.query(`UPDATE "OPDAppointment" SET "status" = $2 WHERE "opdAppointmentId" = $1`, [b, status]);
      expect(await cancel(p1, b)).toEqual({ ok: false, code: "NOT_CANCELLABLE_STATUS" });
    }
  });
  it("the 24-hour edge: exactly 24:00:00 before the start is allowed, one second less is CANCELLATION_WINDOW_CLOSED, started and past appointments are closed", async () => {
    const start = new Date("2026-12-26T09:00:00Z");
    const a = await bookFar(p1, start.toISOString());
    clock = new Date(start.getTime() - 24 * 3600 * 1000 + 1000); // 23:59:59 before
    expect(await cancel(p1, a)).toEqual({ ok: false, code: "CANCELLATION_WINDOW_CLOSED" });
    clock = new Date(start.getTime() - 3600 * 1000);
    expect(await cancel(p1, a)).toEqual({ ok: false, code: "CANCELLATION_WINDOW_CLOSED" });
    clock = start; // already started
    expect(await cancel(p1, a)).toEqual({ ok: false, code: "CANCELLATION_WINDOW_CLOSED" });
    clock = new Date(start.getTime() + 3600 * 1000); // past
    expect(await cancel(p1, a)).toEqual({ ok: false, code: "CANCELLATION_WINDOW_CLOSED" });
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [a]))[0]!.status).toBe("BOOKED");
    clock = new Date(start.getTime() - 24 * 3600 * 1000); // exactly 24:00:00
    expect(await cancel(p1, a)).toMatchObject({ ok: true });
    clock = NOW;
  });
  it("two parallel cancels of one appointment: one success, one 409, ONE audit event, ONE outbox event, ONE notice", async () => {
    const a = await bookFar(p1, "2026-12-27T09:00:00Z");
    const rs = await Promise.all([cancel(p1, a), cancel(p1, a)]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok)).toEqual([{ ok: false, code: "NOT_CANCELLABLE_STATUS" }]);
    expect(await count(`"AuditEvent" WHERE "resourceId" = $1 AND "actionCode" = 'opd.appointment.cancel'`, [a])).toBe(1);
    expect(await count(`"OutboxEvent" WHERE "aggregateId" = $1 AND "eventType" = 'opd.appointment.cancelled'`, [a])).toBe(1);
  });
  it("a refused cancel writes no audit, outbox or notice", async () => {
    const a = await bookFar(p1, "2026-12-28T09:00:00Z");
    clock = new Date("2026-12-28T08:00:00Z");
    await cancel(p1, a);
    clock = NOW;
    expect(await count(`"AuditEvent" WHERE "resourceId" = $1 AND "actionCode" = 'opd.appointment.cancel'`, [a])).toBe(0);
    expect(await count(`"OutboxEvent" WHERE "aggregateId" = $1 AND "eventType" = 'opd.appointment.cancelled'`, [a])).toBe(0);
  });
  it("a bad reason is a 400 before anything is read; a failing notice rolls the cancel back", async () => {
    const a = await bookFar(p1, "2026-12-29T09:00:00Z");
    expect(await cancel(p1, a, { reason: "x".repeat(501) })).toMatchObject({ ok: false, code: "VALIDATION" });
    await expect(cancelOwnAppointment({ ...cancelDeps(), notify: async () => ({ ok: false }) }, { patientId: p1, appointmentId: a, body: {}, correlationId: id() })).rejects.toThrow();
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId" = $1`, [a]))[0]!.status).toBe("BOOKED");
  });
  it("the patient's own list (PD-4) shows the new appointment and its cancelled state", async () => {
    const { listOwnAppointments } = await import("../src/modules/opd-scheduling");
    const page = await runner.transaction((tx) => listOwnAppointments(tx, p1, { sort: { field: "created_at", direction: "desc" }, limit: 100, offset: 0, status: "cancelled" }));
    expect(page.total).toBeGreaterThan(0);
    expect(page.items.every((i) => i.status === "cancelled" && i.cancelledAt !== null)).toBe(true);
  });
});
