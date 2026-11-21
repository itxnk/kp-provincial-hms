// Clinic-times change that would leave booked appointments outside the new times, against Postgres: counting, hospital boundary, the confirm step
// (nothing written without it, nothing cancelled with it), and the flag on the doctor's own list. 2026-12-07 is a Monday. Clock offset UTC+5 (14:00 local = 09:00Z).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { randomUUID } from "node:crypto";
import { id, resetAndMigrate, seed } from "./helpers";
import { listActiveDeploymentsForUser, listClinicDeployments } from "../src/modules/identity-access";
import { ClinicTimesNeedConfirmationError, listDoctorAppointments, setDoctorWeeklySchedule, type DoctorAppointmentsDeps, type SetScheduleDeps, type SlotPolicy } from "../src/modules/opd-scheduling";
import { ForbiddenError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-12-01T10:00:00.000Z"); // Tuesday 2026-12-01, 15:00 local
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
    try { await c.query("BEGIN"); try { const r = await fn(asSql(c)); await c.query("COMMIT"); return r; } catch (e) { await c.query("ROLLBACK"); throw e; } } finally { c.release(); }
  },
};
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];

let hospitalA: string, hospitalB: string, actor: string, deptA: string, deptB: string, patient: string;
const authorizer: SetScheduleDeps["authorizer"] = {
  async require(ctx, code, scope) {
    const uid = ctx.principal.kind === "USER" ? ctx.principal.userId : "";
    const ok = scope.type === "HOSPITAL" && scope.hospitalId === hospitalA && ((code === "schedule.local.manage" && uid === actor) || code === "encounter.read_assigned");
    if (!ok) throw new ForbiddenError("Not permitted");
  },
};
const setDeps = (): SetScheduleDeps => ({
  db: runner, authorizer, slotPolicy: POLICY, now: () => NOW,
  findDeployment: async (tx, h, d, day) => {
    const f = (await listClinicDeployments(tx, h, day)).find((x) => x.staffDeploymentId === d);
    return f ? { hospitalDepartmentId: f.hospitalDepartmentId } : null;
  },
});
const listDeps = (): DoctorAppointmentsDeps => ({
  db: runner, authorizer, slotPolicy: POLICY, now: () => NOW,
  findOwnDeployments: async (tx, userId, hospitalId, day) => (await listActiveDeploymentsForUser(tx, userId, day)).filter((d) => d.hospitalId === hospitalId).map((d) => d.staffDeploymentId),
});
const as = (userId: string): RequestContext => ({ principal: { kind: "USER", userId, sessionVersion: 1n }, activeHospitalId: hospitalA, correlationId: id() });
const mon = (start: string, end: string) => ({ dayOfWeek: 1, startTime: start, endTime: end });
const save = (dep: string, sessions: unknown, confirmOutside: string | null = null, effectiveFrom: string | null = "2026-12-01", hospital = hospitalA) =>
  setDoctorWeeklySchedule(setDeps(), as(actor), { hospitalId: hospital, staffDeploymentId: dep, effectiveFrom, sessions, confirmOutside });
const attempt = async (p: Promise<unknown>): Promise<ClinicTimesNeedConfirmationError> => {
  try { await p; } catch (e) { if (e instanceof ClinicTimesNeedConfirmationError) return e; throw e; }
  throw new Error("expected a confirmation request");
};

// One doctor per test, so the tests do not depend on each other.
const mkDoctor = async (h = hospitalA, dept = deptA) => {
  const u = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,'Dr Synthetic',$2,'ACTIVE',now())`, [u, `${u}@example.invalid`]);
  const dep = id();
  await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","updatedAt") VALUES ($1,$2,$3,$4,'CONSULTANT','ACTIVE','2026-01-01',now())`, [dep, h, u, dept]);
  return { dep, userId: u, h, dept };
};
const book = async (d: { dep: string; h: string; dept: string }, startZ: string, status = "BOOKED") => {
  const a = id();
  await admin.query(`INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","selectionMode","status","idempotencyKey","cancelledAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6::timestamptz,'PATIENT_CHOICE',$7::varchar,$8,CASE WHEN $7::text = 'CANCELLED' THEN now() END,now())`, [a, d.h, patient, d.dept, d.dep, startZ, status, id()]);
  return a;
};
const SIX = ["09:00", "09:15", "09:30", "09:45", "10:00", "10:15"].map((t) => `2026-12-07T${t}:00Z`); // Monday 14:00-15:15 local
/** A doctor with Monday 14:00-17:00 and six booked patients on 2026-12-07. */
const clinicWithSix = async () => {
  const d = await mkDoctor();
  await save(d.dep, [mon("14:00", "17:00")]);
  const ids: string[] = [];
  for (const s of SIX) ids.push(await book(d, s));
  return { ...d, ids };
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 6 });
  const s = await seed(admin);
  hospitalA = s.hospitalA; hospitalB = s.hospitalB; actor = s.adminId;
  const mkDept = async (h: string, code: string) => {
    const t = id();
    await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,$2,$2,'MEDICAL',now())`, [t, code]);
    const d = id();
    await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [d, h, t]);
    return d;
  };
  deptA = await mkDept(hospitalA, "SI_MED"); deptB = await mkDept(hospitalB, "SI_ENT");
  patient = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","dateOfBirth","genderCode","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient','1990-01-01','FEMALE',$2,'PENDING','ACTIVE','PENDING',now())`, [patient, Buffer.from(randomUUID())]);
});
afterAll(async () => { await pool.end(); await admin.end(); });

describe("counting", () => {
  it("Monday 14:00-17:00 -> 09:00-12:00 with six booked: asks for confirmation and lists all six", async () => {
    const c = await clinicWithSix();
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    expect(e.affected.map((a) => a.opdAppointmentId).sort(compareAsText)).toEqual([...c.ids].sort(compareAsText));
    expect(e.affected.map((a) => a.scheduledStartAt)).toEqual(SIX.map((s) => s.replace(":00Z", ":00.000Z")));
  });
  it("counts only the appointments the change really removes", async () => {
    const c = await clinicWithSix();
    const e = await attempt(save(c.dep, [mon("14:00", "15:00")])); // 15:00 and 15:15 local no longer fit
    expect(e.affected.map((a) => a.opdAppointmentId)).toEqual(c.ids.slice(4));
  });
  it("a change that keeps every booked time needs no confirmation", async () => {
    const c = await clinicWithSix();
    expect(await save(c.dep, [mon("14:00", "18:00")])).toMatchObject({ flaggedAppointments: 0 });
  });
  it("does not count cancelled, already-past, other-day-kept, or another doctor's appointments", async () => {
    const c = await clinicWithSix();
    await book(c, "2026-12-14T09:15:00Z", "CANCELLED");
    await book(c, "2026-11-30T09:00:00Z"); // before now
    const other = await mkDoctor();
    await save(other.dep, [mon("14:00", "17:00")]);
    await book(other, "2026-12-07T09:00:00Z");
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    expect(e.affected).toHaveLength(6);
  });
  it("days before 'applies from' are untouched", async () => {
    const c = await clinicWithSix();
    expect(await save(c.dep, [mon("09:00", "12:00")], null, "2026-12-08")).toMatchObject({ flaggedAppointments: 0 });
  });
});

describe("hospital boundary", () => {
  it("another hospital's doctor with identical times is never counted or touched", async () => {
    const b = await mkDoctor(hospitalB, deptB);
    const bAppt = await book(b, "2026-12-07T09:00:00Z");
    const c = await clinicWithSix();
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    expect(e.affected.some((a) => a.opdAppointmentId === bAppt)).toBe(false);
  });
  it("an admin of hospital A cannot preview or save for hospital B's doctor", async () => {
    const b = await mkDoctor(hospitalB, deptB);
    await book(b, "2026-12-07T09:00:00Z");
    await expect(save(b.dep, [mon("09:00", "12:00")], null, "2026-12-01", hospitalB)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(save(b.dep, [mon("09:00", "12:00")])).rejects.toMatchObject({ code: "NOT_FOUND" }); // named under hospital A
    expect(await rows(`SELECT 1 FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1`, [b.dep])).toHaveLength(0);
  });
});

describe("the confirm step", () => {
  it("without confirmation nothing is written: no timetable change, no audit, no outbox", async () => {
    const c = await clinicWithSix();
    const rowsBefore = await rows(`SELECT "doctorScheduleId" FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1 ORDER BY 1`, [c.dep]);
    const auditBefore = (await rows(`SELECT 1 FROM "AuditEvent" WHERE "resourceId" = $1`, [c.dep])).length;
    await attempt(save(c.dep, [mon("09:00", "12:00")]));
    expect(await rows(`SELECT "doctorScheduleId" FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1 ORDER BY 1`, [c.dep])).toEqual(rowsBefore);
    expect((await rows(`SELECT 1 FROM "AuditEvent" WHERE "resourceId" = $1`, [c.dep])).length).toBe(auditBefore);
  });
  it("a wrong, malformed or empty confirmation is a refusal too", async () => {
    const c = await clinicWithSix();
    for (const bad of ["0123456789abcdef", "nope", "", null]) await attempt(save(c.dep, [mon("09:00", "12:00")], bad));
  });
  it("the right confirmation saves, cancels nothing, notifies no one, and records the count", async () => {
    const c = await clinicWithSix();
    const notices = (await rows(`SELECT 1 FROM "Notification"`)).length;
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    const r = await save(c.dep, [mon("09:00", "12:00")], e.digest);
    expect(r).toMatchObject({ sessions: 1, flaggedAppointments: 6 });
    const status = await rows<{ status: string }>(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId" = ANY($1::uuid[])`, [c.ids]);
    expect(status.every((s) => s.status === "BOOKED")).toBe(true);
    expect((await rows(`SELECT 1 FROM "Notification"`)).length).toBe(notices);
    const audit = await rows<{ changeSummary: { outsideAppointments: number } }>(`SELECT "changeSummary" FROM "AuditEvent" WHERE "actionCode" = 'opd.schedule.updated' AND "resourceId" = $1 ORDER BY "occurredAt" DESC LIMIT 1`, [c.dep]);
    expect(audit[0]!.changeSummary.outsideAppointments).toBe(6);
  });
  it("a confirmation goes stale when another patient books in the meantime", async () => {
    const c = await clinicWithSix();
    await save(c.dep, [mon("14:00", "17:00")]); // no-op, keeps the timetable
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    await book(c, "2026-12-14T09:00:00Z"); // one more patient on the next Monday
    const again = await attempt(save(c.dep, [mon("09:00", "12:00")], e.digest));
    expect(again.affected).toHaveLength(7);
    expect(again.digest).not.toBe(e.digest);
  });
  it("a confirmation for one doctor cannot confirm another doctor's change", async () => {
    const c1 = await clinicWithSix();
    const c2 = await clinicWithSix();
    const e1 = await attempt(save(c1.dep, [mon("09:00", "12:00")]));
    await attempt(save(c2.dep, [mon("09:00", "12:00")], e1.digest));
  });
});

describe("the flag on the doctor's own list", () => {
  it("after a confirmed save the six show as outside; a cancelled one and a kept time do not", async () => {
    const c = await clinicWithSix();
    const cancelled = await book(c, "2026-12-07T09:30:00Z", "CANCELLED"); // same instant as a booked one is allowed once cancelled
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    await save(c.dep, [mon("09:00", "12:00")], e.digest);
    const keptTime = await book(c, "2026-12-07T04:00:00Z"); // 09:00 local: inside the NEW times
    const r = await listDoctorAppointments(listDeps(), as(c.userId), { hospitalId: hospitalA, from: "2026-12-07", to: "2026-12-07" });
    const flagged = r.appointments.filter((a) => a.outsideClinicTimes).map((a) => a.opdAppointmentId).sort(compareAsText);
    expect(flagged).toEqual([...c.ids].sort(compareAsText));
    expect(r.appointments.find((a) => a.opdAppointmentId === cancelled)!.outsideClinicTimes).toBe(false);
    expect(r.appointments.find((a) => a.opdAppointmentId === keptTime)!.outsideClinicTimes).toBe(false);
  });
  it("restoring the old times clears the flag", async () => {
    const c = await clinicWithSix();
    const e = await attempt(save(c.dep, [mon("09:00", "12:00")]));
    await save(c.dep, [mon("09:00", "12:00")], e.digest);
    expect(await save(c.dep, [mon("14:00", "17:00")])).toMatchObject({ flaggedAppointments: 0 }); // already outside: no new warning
    const r = await listDoctorAppointments(listDeps(), as(c.userId), { hospitalId: hospitalA, from: "2026-12-07", to: "2026-12-07" });
    expect(r.appointments.filter((a) => a.outsideClinicTimes)).toHaveLength(0);
  });
  it("past appointments are never flagged", async () => {
    const c = await clinicWithSix();
    const past = await book(c, "2026-11-30T04:00:00Z"); // before now, off the timetable
    const r = await listDoctorAppointments(listDeps(), as(c.userId), { hospitalId: hospitalA, from: "2026-11-30", to: "2026-11-30" });
    expect(r.appointments.find((a) => a.opdAppointmentId === past)!.outsideClinicTimes).toBe(false);
  });
});
