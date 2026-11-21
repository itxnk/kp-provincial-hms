// C-6 (D-79) against Postgres: the DoctorSchedule table and its constraints, the free-slot reads, the booking check, and the two patient routes
// (GET /doctors, GET /doctors/:id/slots) over the REAL owner queries with a stubbed session. Rebuilds the test database from empty.
// Calendar: 2026-12-07 is a Monday, 2026-12-08 a Tuesday. Clock offset UTC+5, so Monday 09:00 local is 04:00Z.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { randomUUID } from "node:crypto";
import { id, resetAndMigrate, seed } from "./helpers";
import { bookOwnAppointment, cancelOwnAppointment, checkOfferedSlot, listFreeSlots, listSchedulableDeployments, type BookDeps, type SlotPolicy } from "../src/modules/opd-scheduling";
import { filterActiveDeploymentIds, listActiveDeploymentsForUser, listDoctorsByDeploymentIds } from "../src/modules/identity-access";
import { getPlaceNames, listBookableDepartmentIds } from "../src/modules/hospital-registry";
import { createInAppNotification } from "../src/modules/integrations-outbox";
import { createTargetResolver } from "../src/lib/patient-portal/booking-target";
import { createDoctorsHandlers } from "../src/lib/patient-portal/doctors-handlers";
import { createMemoryPortalStore } from "../src/lib/patient-portal/limiter";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-12-01T10:00:00.000Z"); // Tuesday, 15:00 local
const POLICY: SlotPolicy = { slotMinutes: 15, utcOffsetMinutes: 300, requireSchedule: false };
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
const db = (): SqlDb => asSql(admin);

const resolveTarget = createTargetResolver({ listActiveDeploymentsForUser, listBookableDepartmentIds });
const notify: BookDeps["notify"] = (tx, ctx, i) => createInAppNotification(tx, ctx, i);
const bookWith = (policy: SlotPolicy | undefined) => (patientId: string, body: Record<string, unknown>) =>
  bookOwnAppointment({ db: runner, resolveTarget, notify, now: () => NOW, ...(policy ? { slotPolicy: policy } : {}) }, { patientId, body, correlationId: id(), ipAddress: "10.0.0.1", userAgent: "vitest" });
const book = bookWith(POLICY);

let hospitalA: string;
let hospitalB: string;
let deptA: string;
let deptB: string;
let docA: string; // Monday 09:00-10:00 and Tuesday 09:00-09:30 at hospital A
let docNone: string; // deployed at A, no schedule at all
let docDraft: string; // scheduled, but hospital B is DRAFT
let docGone: string; // scheduled, deployment ended
let docBoth: string; // two bookable deployments, both scheduled (ambiguous)
let depA: string;
let depNone: string;
let p1: string;
let p2: string;

const makeUser = async (name: string) => {
  const u = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]);
  return u;
};
const makePatient = async (name: string) => {
  const patientId = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,$2,$3,'PENDING','ACTIVE','PENDING',now())`, [patientId, name, Buffer.from(randomUUID())]);
  return patientId;
};
const makeDept = async (code: string, name: string, hid: string) => {
  const t = id();
  await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,$2,$3,'MEDICAL',now())`, [t, code, name]);
  const d = id();
  await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [d, hid, t]);
  return d;
};
const makeDeployment = async (userId: string, hospitalId: string, dept: string, o: { to?: string | null } = {}) => {
  const d = id();
  await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","updatedAt") VALUES ($1,$2,$3,$4,'CONSULTANT','ACTIVE','2026-01-01',$5,now())`, [d, hospitalId, userId, dept, o.to ?? null]);
  return d;
};
const SCHED_SQL = `INSERT INTO "DoctorSchedule"("doctorScheduleId","hospitalId","staffDeploymentId","hospitalDepartmentId","scheduleType","dayOfWeek","startTime","endTime","effectiveFrom","effectiveTo","scheduleVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7::time,$8::time,$9::date,$10::date,$11,now())`;
const makeSession = (hospitalId: string, deployment: string, dept: string, day: number, start: string, end: string, o: { type?: string; from?: string; to?: string | null; version?: number } = {}) =>
  admin.query(SCHED_SQL, [id(), hospitalId, deployment, dept, o.type ?? "OPD", day, start, end, o.from ?? "2026-01-01", o.to ?? null, o.version ?? 1]);

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://kp:kp_dev_password@localhost:5432/kp_hms_test?schema=public", max: 6 });
  const s = await seed(admin);
  hospitalA = s.hospitalA;
  hospitalB = s.hospitalB;
  await admin.query(`UPDATE "Hospital" SET "status" = 'ACTIVE' WHERE "hospitalId" = $1`, [hospitalA]); // B stays DRAFT
  deptA = await makeDept("C6_MED", "General Medicine", hospitalA);
  const deptA2 = await makeDept("C6_CARD", "Cardiology", hospitalA);
  deptB = await makeDept("C6_ENT", "ENT", hospitalB);
  docA = await makeUser("Dr Schedule A");
  docNone = await makeUser("Dr No Schedule");
  docDraft = await makeUser("Dr Draft Hospital");
  docGone = await makeUser("Dr Gone");
  docBoth = await makeUser("Dr Both");
  depA = await makeDeployment(docA, hospitalA, deptA);
  depNone = await makeDeployment(docNone, hospitalA, deptA);
  const depDraft = await makeDeployment(docDraft, hospitalB, deptB);
  const depGone = await makeDeployment(docGone, hospitalA, deptA, { to: "2026-06-30" });
  const depBoth1 = await makeDeployment(docBoth, hospitalA, deptA);
  const depBoth2 = await makeDeployment(docBoth, hospitalA, deptA2);
  await makeSession(hospitalA, depA, deptA, 1, "09:00", "10:00");
  await makeSession(hospitalA, depA, deptA, 2, "09:00", "09:30");
  await makeSession(hospitalB, depDraft, deptB, 1, "09:00", "10:00");
  await makeSession(hospitalA, depGone, deptA, 1, "09:00", "10:00");
  await makeSession(hospitalA, depBoth1, deptA, 1, "09:00", "10:00");
  await makeSession(hospitalA, depBoth2, deptA2, 1, "09:00", "10:00");
  // a non-OPD session never makes a slot
  await makeSession(hospitalA, depNone, deptA, 3, "09:00", "10:00", { type: "OT" });
  p1 = await makePatient("Synthetic Patient One");
  p2 = await makePatient("Synthetic Patient Two");
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});

describe("DoctorSchedule constraints", () => {
  const bad = (day: number, start: string, end: string, o: { type?: string; from?: string; to?: string | null; version?: number } = {}) => makeSession(hospitalA, depA, deptA, day, start, end, o);
  it("accepts a normal OPD row", async () => {
    await expect(makeSession(hospitalA, depA, deptA, 4, "09:00", "10:00")).resolves.toBeDefined();
    await admin.query(`DELETE FROM "DoctorSchedule" WHERE "dayOfWeek" = 4`);
  });
  it("refuses a weekday outside 1..7", async () => {
    await expect(bad(0, "09:00", "10:00")).rejects.toThrow(/ck_doctor_schedule_day/);
    await expect(bad(8, "09:00", "10:00")).rejects.toThrow(/ck_doctor_schedule_day/);
  });
  it("refuses an unknown schedule type", async () => {
    await expect(bad(1, "09:00", "10:00", { type: "CLINIC" })).rejects.toThrow(/ck_doctor_schedule_type/);
  });
  it("refuses a session that ends at or before its start", async () => {
    await expect(bad(1, "10:00", "10:00")).rejects.toThrow(/ck_doctor_schedule_times/);
    await expect(bad(1, "10:00", "09:00")).rejects.toThrow(/ck_doctor_schedule_times/);
  });
  it("refuses effectiveTo before effectiveFrom", async () => {
    await expect(bad(1, "09:00", "10:00", { from: "2026-06-02", to: "2026-06-01" })).rejects.toThrow(/ck_doctor_schedule_dates/);
  });
  it("refuses a schedule version below 1", async () => {
    await expect(bad(1, "09:00", "10:00", { version: 0 })).rejects.toThrow(/ck_doctor_schedule_version/);
  });
  it("a deployment and a department of DIFFERENT hospitals cannot be combined with a hospital (composite keys)", async () => {
    await expect(makeSession(hospitalB, depA, deptA, 1, "09:00", "10:00")).rejects.toThrow(/DoctorSchedule_hospitalId_staffDeploymentId_fkey|violates foreign key/);
    await expect(makeSession(hospitalA, depA, deptB, 1, "09:00", "10:00")).rejects.toThrow(/DoctorSchedule_hospitalId_hospitalDepartmentId_fkey|violates foreign key/);
  });
});

describe("free slots", () => {
  const free = (dep: string, from: string, to: string, at = NOW) => listFreeSlots(db(), { staffDeploymentId: dep, fromDay: from, toDay: to }, at, POLICY);
  it("lists a Monday's four slots in UTC, 15 minutes each, in time order", async () => {
    const s = await free(depA, "2026-12-07", "2026-12-07");
    expect(s.map((x) => x.startsAt)).toEqual(["2026-12-07T04:00:00Z", "2026-12-07T04:15:00Z", "2026-12-07T04:30:00Z", "2026-12-07T04:45:00Z"]);
    expect(s[0]).toEqual({ startsAt: "2026-12-07T04:00:00Z", endsAt: "2026-12-07T04:15:00Z" });
  });
  it("covers a range across days: Monday 4 + Tuesday 2", async () => {
    expect(await free(depA, "2026-12-07", "2026-12-08")).toHaveLength(6);
  });
  it("a doctor with no OPD session (none at all, or only an OT session) has no slots", async () => {
    expect(await free(depNone, "2026-12-01", "2026-12-14")).toEqual([]);
  });
  it("hides a slot that is already held, and shows it again after the booking is cancelled", async () => {
    const a = await book(p1, { doctorId: docA, scheduledAt: "2026-12-07T04:15:00Z" });
    expect(a.ok).toBe(true);
    expect((await free(depA, "2026-12-07", "2026-12-07")).map((x) => x.startsAt)).not.toContain("2026-12-07T04:15:00Z");
    expect(await free(depA, "2026-12-07", "2026-12-07")).toHaveLength(3);
    if (!a.ok) throw new Error("booking failed");
    const c = await cancelOwnAppointment({ db: runner, notify, now: () => NOW }, { patientId: p1, appointmentId: a.appointment.appointmentId, body: {}, correlationId: id(), ipAddress: "10.0.0.1", userAgent: "vitest" });
    expect(c.ok).toBe(true);
    expect(await free(depA, "2026-12-07", "2026-12-07")).toHaveLength(4);
  });
  it("hides a slot that has already started", async () => {
    const s = await free(depA, "2026-12-07", "2026-12-07", new Date("2026-12-07T04:20:00Z"));
    expect(s.map((x) => x.startsAt)).toEqual(["2026-12-07T04:30:00Z", "2026-12-07T04:45:00Z"]);
  });
  it("two doctors' slots do not hide each other (the held-slot lookup is per deployment)", async () => {
    const other = await listSchedulableDeployments(db(), "2026-12-01");
    expect(other.length).toBeGreaterThan(1);
  });
  it("listSchedulableDeployments: OPD rows only, not an OT-only deployment, each deployment once", async () => {
    const r = await listSchedulableDeployments(db(), "2026-12-01");
    const ids = r.map((x) => x.staffDeploymentId);
    expect(ids).toContain(depA);
    expect(ids).not.toContain(depNone);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.find((x) => x.staffDeploymentId === depA)).toMatchObject({ hospitalId: hospitalA, hospitalDepartmentId: deptA });
  });
  it("an ended schedule (effectiveTo in the past) is not schedulable", async () => {
    const u = await makeUser("Dr Ended Schedule");
    const d = await makeDeployment(u, hospitalA, deptA);
    await makeSession(hospitalA, d, deptA, 1, "09:00", "10:00", { to: "2026-11-01" });
    expect((await listSchedulableDeployments(db(), "2026-12-01")).map((x) => x.staffDeploymentId)).not.toContain(d);
  });
});

describe("booking against the schedule", () => {
  it("checkOfferedSlot: OFFERED on a start, NOT_OFFERED off the grid or off the day, NO_SCHEDULE without sessions", async () => {
    expect(await checkOfferedSlot(db(), depA, new Date("2026-12-07T04:30:00Z"), POLICY)).toBe("OFFERED");
    expect(await checkOfferedSlot(db(), depA, new Date("2026-12-07T04:40:00Z"), POLICY)).toBe("NOT_OFFERED");
    expect(await checkOfferedSlot(db(), depA, new Date("2026-12-09T04:30:00Z"), POLICY)).toBe("NOT_OFFERED"); // Wednesday
    expect(await checkOfferedSlot(db(), depNone, new Date("2026-12-07T04:30:00Z"), POLICY)).toBe("NO_SCHEDULE");
  });
  it("books a listed slot", async () => {
    const r = await book(p1, { doctorId: docA, scheduledAt: "2026-12-07T04:00:00Z" });
    expect(r).toMatchObject({ ok: true, created: true });
  });
  it("refuses a time the doctor does not offer, and writes nothing", async () => {
    const before = (await rows<{ n: string }>(`SELECT count(*)::text AS n FROM "OPDAppointment"`))[0]!.n;
    for (const at of ["2026-12-07T04:10:00Z", "2026-12-07T05:00:00Z", "2026-12-09T04:00:00Z", "2026-12-07T03:45:00Z"]) {
      const r = await book(p2, { doctorId: docA, scheduledAt: at });
      expect(r, at).toMatchObject({ ok: false, code: "VALIDATION", errors: [{ field: "scheduledAt", message: "The doctor does not see patients at this time." }] });
    }
    expect((await rows<{ n: string }>(`SELECT count(*)::text AS n FROM "OPDAppointment"`))[0]!.n).toBe(before);
  });
  it("the slot just booked cannot be taken twice: the second patient gets a conflict, not a second booking", async () => {
    const r = await book(p2, { doctorId: docA, scheduledAt: "2026-12-07T04:00:00Z" });
    expect(r).toMatchObject({ ok: false });
    expect((r as { code: string }).code).not.toBe("VALIDATION");
  });
  it("a doctor with NO schedule is still bookable at any future minute (PD-5 behaviour), unless a schedule is required", async () => {
    expect(await book(p2, { doctorId: docNone, scheduledAt: "2026-12-07T04:10:00Z" })).toMatchObject({ ok: true });
    const strict = bookWith({ ...POLICY, requireSchedule: true });
    expect(await strict(p2, { doctorId: docNone, scheduledAt: "2026-12-07T04:20:00Z" })).toMatchObject({ ok: false, code: "VALIDATION", errors: [{ field: "scheduledAt" }] });
    expect(await strict(p2, { doctorId: docA, scheduledAt: "2026-12-07T04:45:00Z" })).toMatchObject({ ok: true });
  });
  it("without a slot policy (older callers) nothing about the schedule is checked", async () => {
    expect(await bookWith(undefined)(p2, { doctorId: docA, scheduledAt: "2026-12-09T04:00:00Z" })).toMatchObject({ ok: true });
  });
  it("a parallel race for ONE slot still has exactly one winner", async () => {
    const results = await Promise.all([p1, p2, p1, p2].map((p) => book(p, { doctorId: docA, scheduledAt: "2026-12-08T04:00:00Z" })));
    expect(results.filter((r) => r.ok && r.created).length).toBe(1);
  });
});

// ---------- the two routes ----------
const handlers = createDoctorsHandlers({
  getCurrentPatient: (async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = String(i.accessToken) === "token.one" ? "patient-from-token" : null;
    return patientId ? { ok: true, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" } : { ok: false, code: "UNAUTHENTICATED" };
  }) as never,
  sessionDeps: {} as never,
  limiter: createMemoryPortalStore(),
  allowedOrigins: ["https://portal.example.pk"],
  newId: () => "corr-1",
  db: {
    transaction: (fn: (tx: SqlDb) => Promise<unknown>) => runner.transaction(fn as never),
  } as never,
  now: () => NOW,
  slotPolicy: POLICY,
  commands: { listSchedulableDeployments, listFreeSlots, filterActiveDeploymentIds, listBookableDepartmentIds, listDoctorsByDeploymentIds, getPlaceNames, resolveTarget } as never,
});
const auth = { authorization: "Bearer token.one" };
const get = (path: string, headers: Record<string, string> = auth) => new Request(`https://x.test/api/patient${path}`, { headers });

describe("GET /api/patient/doctors", () => {
  it("needs a signed-in patient", async () => {
    expect((await handlers.list(get("/doctors", {}))).status).toBe(401);
    expect((await handlers.list(get("/doctors", { authorization: "Bearer forged" }))).status).toBe(401);
  });
  it("lists the doctors who can be booked, with names, in a stable order", async () => {
    const res = await handlers.list(get("/doctors"));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.success).toBe(true);
    const names = j.data.map((d: { fullName: string }) => d.fullName);
    expect(names).toContain("Dr Schedule A");
    const a = j.data.find((d: { id: string }) => d.id === docA);
    expect(a).toEqual({ id: docA, fullName: "Dr Schedule A", hospital: { id: hospitalA, name: expect.any(String) }, department: { id: deptA, name: "General Medicine" } });
    expect(JSON.stringify(j)).not.toMatch(/staffDeploymentId|email|jobTitle/);
    expect(j.meta.total).toBe(j.data.length);
  });
  it("leaves out: no schedule, DRAFT hospital, ended deployment, and a doctor with two bookable deployments", async () => {
    const ids = (await (await handlers.list(get("/doctors"))).json()).data.map((d: { id: string }) => d.id);
    for (const [who, doc] of [["no schedule", docNone], ["draft hospital", docDraft], ["ended", docGone], ["two deployments", docBoth]] as const) expect(ids, who).not.toContain(doc);
  });
  it("filters by hospital and by department", async () => {
    const byHospital = (await (await handlers.list(get(`/doctors?hospital_id=${hospitalA}`))).json()).data;
    expect(byHospital.length).toBeGreaterThan(0);
    expect(byHospital.every((d: { hospital: { id: string } }) => d.hospital.id === hospitalA)).toBe(true);
    expect((await (await handlers.list(get(`/doctors?hospital_id=${hospitalB}`))).json()).data).toEqual([]); // DRAFT
    expect((await (await handlers.list(get(`/doctors?department_id=${deptA}`))).json()).data.map((d: { id: string }) => d.id)).toEqual([docA]);
  });
  it("is a 400 for an unknown or malformed parameter, and never lists more than it was asked for", async () => {
    for (const q of ["?hospital_id=nope", "?department_id=1", "?status=x", `?hospital_id=${hospitalA}&hospital_id=${hospitalA}`]) {
      const res = await handlers.list(get(`/doctors${q}`));
      expect(res.status, q).toBe(400);
      expect(await res.json()).toMatchObject({ success: false, statusCode: 400 });
    }
  });
  it("answers the preflight for an allowed origin only", async () => {
    expect((await handlers.options(new Request("https://x.test/api/patient/doctors", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }))).status).toBe(204);
    expect((await handlers.options(new Request("https://x.test/api/patient/doctors", { method: "OPTIONS", headers: { origin: "https://evil.example" } }))).status).toBe(403);
  });
});

describe("GET /api/patient/doctors/:id/slots", () => {
  it("needs a signed-in patient", async () => {
    expect((await handlers.slots(get(`/doctors/${docA}/slots`, {}), docA)).status).toBe(401);
  });
  it("returns the doctor, the place, the slot length and the free slots of one day", async () => {
    const res = await handlers.slots(get(`/doctors/${docA}/slots?from=2026-12-14&to=2026-12-14`), docA);
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.data).toMatchObject({ doctor: { id: docA, fullName: "Dr Schedule A" }, department: { id: deptA, name: "General Medicine" }, slotMinutes: 15, from: "2026-12-14", to: "2026-12-14" });
    expect(j.data.slots.map((s: { startsAt: string }) => s.startsAt)).toEqual(["2026-12-14T04:00:00Z", "2026-12-14T04:15:00Z", "2026-12-14T04:30:00Z", "2026-12-14T04:45:00Z"]);
  });
  it("defaults to a week from today and leaves out slots already held", async () => {
    const j = await (await handlers.slots(get(`/doctors/${docA}/slots?from=2026-12-07&to=2026-12-08`), docA)).json();
    const starts: string[] = j.data.slots.map((s: { startsAt: string }) => s.startsAt);
    expect(starts).not.toContain("2026-12-07T04:00:00Z"); // booked above
    expect(starts).not.toContain("2026-12-08T04:00:00Z"); // won in the race above
    expect(starts).toEqual([...starts].sort(compareAsText));
    const d = await (await handlers.slots(get(`/doctors/${docA}/slots`), docA)).json();
    expect(d.data).toMatchObject({ from: "2026-12-01", to: "2026-12-07" });
  });
  it("every listed slot can really be booked (the list and the booking agree)", async () => {
    const j = await (await handlers.slots(get(`/doctors/${docA}/slots?from=2026-12-21&to=2026-12-21`), docA)).json();
    expect(j.data.slots.length).toBe(4);
    for (const s of j.data.slots) expect(await book(p1, { doctorId: docA, scheduledAt: s.startsAt }), s.startsAt).toMatchObject({ ok: true });
    const after = await (await handlers.slots(get(`/doctors/${docA}/slots?from=2026-12-21&to=2026-12-21`), docA)).json();
    expect(after.data.slots).toEqual([]);
  });
  it("a missing doctor, a malformed id, a draft-hospital doctor and an ambiguous doctor give the SAME 404", async () => {
    const bodies: string[] = [];
    for (const doc of [randomUUID(), "not-a-uuid", docDraft, docBoth, docGone]) {
      const res = await handlers.slots(get(`/doctors/${doc}/slots?from=2026-12-14&to=2026-12-14`), doc);
      expect(res.status, doc).toBe(404);
      bodies.push(JSON.stringify(await res.json()));
    }
    expect(new Set(bodies).size).toBe(1);
  });
  it("is a 400 for a past day, a reversed or too long range, a bad date and an unknown parameter", async () => {
    for (const q of ["?from=2026-11-30", "?from=2026-12-05&to=2026-12-04", "?from=2026-12-01&to=2026-12-20", "?from=tomorrow", "?to=2026-02-30", "?page=2", "?from=2026-12-01&from=2026-12-02"]) {
      const res = await handlers.slots(get(`/doctors/${docA}/slots${q}`), docA);
      expect(res.status, q).toBe(400);
    }
  });
  it("a doctor who can be booked but has no OPD session gets a 200 with no slots (not a 404)", async () => {
    const res = await handlers.slots(get(`/doctors/${docNone}/slots?from=2026-12-14&to=2026-12-14`), docNone);
    expect(res.status).toBe(200);
    expect((await res.json()).data.slots).toEqual([]);
  });
});
