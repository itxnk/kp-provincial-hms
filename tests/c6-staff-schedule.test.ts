// Staff side of C-6 against Postgres: a hospital admin publishes a doctor's weekly clinic times. Covers authorization, tenant isolation, replace semantics
// (old rows closed, future rows replaced, history kept), audit + outbox, and that the patient-side slot reads follow the new timetable.
// 2026-12-07 is a Monday. Clock offset UTC+5.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import { listClinicDeployments } from "../src/modules/identity-access";
import { listClinicSchedules, listFreeSlots, setDoctorWeeklySchedule, type SetScheduleDeps, type SlotPolicy } from "../src/modules/opd-scheduling";
import { ForbiddenError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";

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
    try {
      await c.query("BEGIN");
      try { const r = await fn(asSql(c)); await c.query("COMMIT"); return r; } catch (e) { await c.query("ROLLBACK"); throw e; }
    } finally { c.release(); }
  },
};
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];

let hospitalA: string, hospitalB: string, actor: string, dep: string, depOther: string, deptA: string, depEnded: string;
// The stub allows the permission only at hospital A (like a Hospital Admin assigned there).
const authorizer: SetScheduleDeps["authorizer"] = {
  async require(_ctx, code, scope) {
    if (code !== "schedule.local.manage" || scope.type !== "HOSPITAL" || scope.hospitalId !== hospitalA) throw new ForbiddenError("Not permitted");
  },
};
const deps = (): SetScheduleDeps => ({
  db: runner, authorizer, slotPolicy: POLICY, now: () => NOW,
  findDeployment: async (tx, h, d, day) => {
    const f = (await listClinicDeployments(tx, h, day)).find((x) => x.staffDeploymentId === d);
    return f ? { hospitalDepartmentId: f.hospitalDepartmentId } : null;
  },
});
const ctx = (): RequestContext => ({ principal: { kind: "USER", userId: actor, sessionVersion: 1n }, activeHospitalId: hospitalA, correlationId: id() });
const mon = (start: string, end: string) => ({ dayOfWeek: 1, startTime: start, endTime: end });
const live = (d: string) => rows<{ dayOfWeek: number; startTime: string; effectiveFrom: string; effectiveTo: string | null; scheduleVersion: number }>(
  `SELECT "dayOfWeek"::int AS "dayOfWeek", to_char("startTime",'HH24:MI') AS "startTime", to_char("effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom", to_char("effectiveTo",'YYYY-MM-DD') AS "effectiveTo", "scheduleVersion"
     FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1 ORDER BY "effectiveFrom", "dayOfWeek", "startTime"`, [d]);

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 6 });
  const s = await seed(admin);
  hospitalA = s.hospitalA; hospitalB = s.hospitalB; actor = s.adminId;
  const t = id();
  await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,'SS_MED','General Medicine','MEDICAL',now())`, [t]);
  deptA = id();
  await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [deptA, hospitalA, t]);
  const deptB = id();
  await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [deptB, hospitalB, t]);
  const mk = async (name: string, h: string, d: string, status = "ACTIVE", to: string | null = null) => {
    const u = id();
    await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]);
    const dp = id();
    await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","updatedAt") VALUES ($1,$2,$3,$4,'CONSULTANT',$5,'2026-01-01',$6,now())`, [dp, h, u, d, status, to]);
    return dp;
  };
  dep = await mk("Dr Staff Side", hospitalA, deptA);
  depOther = await mk("Dr Other Hospital", hospitalB, deptB);
  depEnded = await mk("Dr Ended", hospitalA, deptA, "ENDED", "2026-06-30");
});
afterAll(async () => { await pool.end(); await admin.end(); });

describe("setDoctorWeeklySchedule", () => {
  it("publishes a timetable, and the patient-side slot read follows it", async () => {
    const r = await setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-01", sessions: [mon("09:00", "10:00")] });
    expect(r).toMatchObject({ sessions: 1, version: 1, effectiveFrom: "2026-12-01" });
    const slots = await listFreeSlots(asSql(admin), { staffDeploymentId: dep, fromDay: "2026-12-07", toDay: "2026-12-07" }, NOW, POLICY);
    expect(slots.map((s) => s.startsAt)).toEqual(["2026-12-07T04:00:00Z", "2026-12-07T04:15:00Z", "2026-12-07T04:30:00Z", "2026-12-07T04:45:00Z"]);
    const sched = await listClinicSchedules(deps(), ctx(), hospitalA);
    expect(sched.filter((x) => x.staffDeploymentId === dep)).toHaveLength(1);
  });
  it("writes one audit event and one outbox event", async () => {
    const a = await rows(`SELECT 1 FROM "AuditEvent" WHERE "actionCode" = 'opd.schedule.updated' AND "resourceId" = $1`, [dep]);
    const o = await rows(`SELECT 1 FROM "OutboxEvent" WHERE "eventType" = 'opd.schedule.updated' AND "aggregateId" = $1`, [dep]);
    expect(a).toHaveLength(1);
    expect(o).toHaveLength(1);
  });
  it("replaces: the old open rows end the day before, history stays, the version goes up", async () => {
    await setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-14", sessions: [mon("10:00", "11:00"), { dayOfWeek: 3, startTime: "09:00", endTime: "10:00" }] });
    const all = await live(dep);
    expect(all).toEqual([
      { dayOfWeek: 1, startTime: "09:00", effectiveFrom: "2026-12-01", effectiveTo: "2026-12-13", scheduleVersion: 1 },
      { dayOfWeek: 1, startTime: "10:00", effectiveFrom: "2026-12-14", effectiveTo: null, scheduleVersion: 2 },
      { dayOfWeek: 3, startTime: "09:00", effectiveFrom: "2026-12-14", effectiveTo: null, scheduleVersion: 2 },
    ]);
    // Monday 2026-12-07 still follows the old timetable, Monday 2026-12-14 the new one.
    const oldDay = await listFreeSlots(asSql(admin), { staffDeploymentId: dep, fromDay: "2026-12-07", toDay: "2026-12-07" }, NOW, POLICY);
    const newDay = await listFreeSlots(asSql(admin), { staffDeploymentId: dep, fromDay: "2026-12-14", toDay: "2026-12-14" }, NOW, POLICY);
    expect(oldDay[0]!.startsAt).toBe("2026-12-07T04:00:00Z");
    expect(newDay[0]!.startsAt).toBe("2026-12-14T05:00:00Z");
  });
  it("a second edit from the same day replaces the first one's future rows (no duplicates)", async () => {
    await setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-14", sessions: [mon("13:00", "14:00")] });
    const all = (await live(dep)).filter((r) => r.effectiveFrom === "2026-12-14");
    expect(all).toEqual([{ dayOfWeek: 1, startTime: "13:00", effectiveFrom: "2026-12-14", effectiveTo: null, scheduleVersion: 3 }]);
  });
  it("an empty timetable closes the clinic", async () => {
    await setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-20", sessions: [] });
    const open = (await live(dep)).filter((r) => r.effectiveTo === null);
    expect(open).toHaveLength(0);
  });
  it("defaults the start day to today (local)", async () => {
    const r = await setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: null, sessions: [mon("09:00", "10:00")] });
    expect(r.effectiveFrom).toBe("2026-12-01");
  });
  it("refuses without the permission at that hospital, and writes nothing", async () => {
    const before = (await live(depOther)).length;
    await expect(setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalB, staffDeploymentId: depOther, effectiveFrom: null, sessions: [mon("09:00", "10:00")] })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await live(depOther)).length).toBe(before);
  });
  it("tenant rule: a deployment of another hospital is 'not found' when named under this hospital", async () => {
    await expect(setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: depOther, effectiveFrom: null, sessions: [mon("09:00", "10:00")] })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await live(depOther)).toHaveLength(0);
  });
  it("refuses an ended deployment", async () => {
    await expect(setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: depEnded, effectiveFrom: null, sessions: [mon("09:00", "10:00")] })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("refuses bad input before touching the database", async () => {
    const bad = (sessions: unknown, effectiveFrom: string | null = null) => setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom, sessions });
    await expect(bad([mon("12:00", "09:00")])).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(bad([mon("09:00", "12:00"), mon("11:00", "13:00")])).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(bad([mon("09:00", "10:00")], "2026-11-01")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: "nope", effectiveFrom: null, sessions: [] })).rejects.toMatchObject({ code: "VALIDATION" });
  });
  it("two edits at once never leave overlapping open timetables", async () => {
    await Promise.all([
      setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-30", sessions: [mon("09:00", "10:00")] }),
      setDoctorWeeklySchedule(deps(), ctx(), { hospitalId: hospitalA, staffDeploymentId: dep, effectiveFrom: "2026-12-30", sessions: [mon("11:00", "12:00")] }),
    ]);
    expect((await live(dep)).filter((r) => r.effectiveFrom === "2026-12-30")).toHaveLength(1);
  });
});

describe("listClinicDeployments", () => {
  it("lists active, departmented staff of one hospital only", async () => {
    const a = await listClinicDeployments(asSql(admin), hospitalA, "2026-12-01");
    expect(a.map((d) => d.staffDeploymentId)).toEqual([dep]);
    expect((await listClinicDeployments(asSql(admin), hospitalB, "2026-12-01")).map((d) => d.staffDeploymentId)).toEqual([depOther]);
  });
});
