// A doctor's own appointment list against Postgres: permission, tenant, "only my own patients", the day range, and what the patient line may carry.
// 2026-12-07 is a Monday. Clock offset UTC+5, so 09:00 local is 04:00Z.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { randomUUID } from "node:crypto";
import { id, resetAndMigrate, seed } from "./helpers";
import { listActiveDeploymentsForUser } from "../src/modules/identity-access";
import { listDoctorAppointments, type DoctorAppointmentsDeps, type SlotPolicy } from "../src/modules/opd-scheduling";
import { listPatientSummaries } from "../src/modules/patient-identity";
import { ForbiddenError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-12-01T10:00:00.000Z");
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
let hospitalA: string, hospitalB: string, docX: string, docY: string, depX: string, depY: string, depXatB: string, deptA: string, deptB: string, p1: string, p2: string, outsider: string;
// Allowed only at hospital A, and only for the users in `allowed` (like a Consultant assigned there).
let allowed = new Set<string>();
const authorizer: DoctorAppointmentsDeps["authorizer"] = {
  async require(ctx, code, scope) {
    const uid = ctx.principal.kind === "USER" ? ctx.principal.userId : "";
    if (code !== "encounter.read_assigned" || scope.type !== "HOSPITAL" || scope.hospitalId !== hospitalA || !allowed.has(uid ?? "")) throw new ForbiddenError("Not permitted");
  },
};
const deps = (): DoctorAppointmentsDeps => ({
  db: runner, authorizer, slotPolicy: POLICY, now: () => NOW,
  findOwnDeployments: async (tx, userId, hospitalId, day) => (await listActiveDeploymentsForUser(tx, userId, day)).filter((d) => d.hospitalId === hospitalId).map((d) => d.staffDeploymentId),
});
const as = (userId: string): RequestContext => ({ principal: { kind: "USER", userId, sessionVersion: 1n }, activeHospitalId: hospitalA, correlationId: id() });
const mkUser = async (name: string) => { const u = id(); await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]); return u; };
const mkPatient = async (name: string, dob: string, gender: string) => {
  const p = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","dateOfBirth","genderCode","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,$2,$3::date,$4,$5,'PENDING','ACTIVE','PENDING',now())`, [p, name, dob, gender, Buffer.from(randomUUID())]);
  return p;
};
const mkDep = async (u: string, h: string, d: string) => { const dp = id(); await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","updatedAt") VALUES ($1,$2,$3,$4,'CONSULTANT','ACTIVE','2026-01-01',now())`, [dp, h, u, d]); return dp; };
const mkAppt = async (h: string, p: string, dept: string, dep: string, startZ: string, status = "BOOKED", reason: string | null = null) => {
  await admin.query(`INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","selectionMode","status","idempotencyKey","reason","cancelledAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6::timestamptz,'PATIENT_CHOICE',$7::varchar,$8,$9,CASE WHEN $7::text = 'CANCELLED' THEN now() END,now())`, [id(), h, p, dept, dep, startZ, status, id(), reason]);
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 6 });
  const s = await seed(admin);
  hospitalA = s.hospitalA; hospitalB = s.hospitalB;
  const mkDept = async (h: string, code: string) => { const t = id(); await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,$2,$2,'MEDICAL',now())`, [t, code]); const d = id(); await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [d, h, t]); return d; };
  deptA = await mkDept(hospitalA, "DA_MED"); deptB = await mkDept(hospitalB, "DA_ENT");
  docX = await mkUser("Dr X"); docY = await mkUser("Dr Y"); outsider = await mkUser("Nurse Nobody");
  depX = await mkDep(docX, hospitalA, deptA); depY = await mkDep(docY, hospitalA, deptA); depXatB = await mkDep(docX, hospitalB, deptB); // Dr X also works at B
  p1 = await mkPatient("Synthetic Patient One", "2000-05-01", "FEMALE"); p2 = await mkPatient("Synthetic Patient Two", "1980-01-01", "MALE");
  await mkAppt(hospitalA, p1, deptA, depX, "2026-12-07T04:00:00Z", "BOOKED", "Chest pain");
  await mkAppt(hospitalA, p2, deptA, depX, "2026-12-07T04:15:00Z", "CANCELLED");
  await mkAppt(hospitalA, p2, deptA, depX, "2026-12-20T04:00:00Z"); // outside the default week
  await mkAppt(hospitalA, p2, deptA, depY, "2026-12-07T05:00:00Z", "BOOKED", "Colleague's patient");
  await mkAppt(hospitalB, p1, deptB, depXatB, "2026-12-07T04:30:00Z", "BOOKED", "Other hospital");
  allowed = new Set([docX, docY]);
});
afterAll(async () => { await pool.end(); await admin.end(); });

describe("listDoctorAppointments", () => {
  it("lists only my own appointments at this hospital, in time order, cancelled included", async () => {
    const r = await listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "2026-12-07", to: "2026-12-13" });
    expect(r.appointments.map((a) => [a.scheduledStartAt, a.status, a.reason])).toEqual([["2026-12-07T04:00:00.000Z", "BOOKED", "Chest pain"], ["2026-12-07T04:15:00.000Z", "CANCELLED", null]]);
    expect(r.appointments.every((a) => a.staffDeploymentId === depX)).toBe(true);
  });
  it("never shows a colleague's patients", async () => {
    const r = await listDoctorAppointments(deps(), as(docY), { hospitalId: hospitalA, from: "2026-12-07", to: "2026-12-13" });
    expect(r.appointments.map((a) => a.reason)).toEqual(["Colleague's patient"]);
  });
  it("tenant rule: my appointments at the OTHER hospital do not appear under this one", async () => {
    const r = await listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "2026-12-07", to: "2026-12-13" });
    expect(r.appointments.some((a) => a.reason === "Other hospital")).toBe(false);
  });
  it("defaults to today + 6 days and respects the range edges", async () => {
    const def = await listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: null, to: null }); // 2026-12-01..07
    expect(def).toMatchObject({ fromDay: "2026-12-01", toDay: "2026-12-07" });
    expect(def.appointments).toHaveLength(2);
    const later = await listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "2026-12-14", to: "2026-12-27" });
    expect(later.appointments).toHaveLength(1);
    const edge = await listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "2026-12-08", to: "2026-12-08" });
    expect(edge.appointments).toHaveLength(0);
  });
  it("is refused without the permission, even for a user at the right hospital with no grant", async () => {
    await expect(listDoctorAppointments(deps(), as(outsider), { hospitalId: hospitalA, from: null, to: null })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalB, from: null, to: null })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("a permitted user with no deployment gets an empty list, not someone else's", async () => {
    allowed.add(outsider);
    const r = await listDoctorAppointments(deps(), as(outsider), { hospitalId: hospitalA, from: "2026-12-01", to: "2026-12-14" });
    expect(r.appointments).toEqual([]);
    allowed.delete(outsider);
  });
  it("refuses a bad range or hospital id", async () => {
    await expect(listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "nope", to: null })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(listDoctorAppointments(deps(), as(docX), { hospitalId: hospitalA, from: "2026-12-01", to: "2027-01-30" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(listDoctorAppointments(deps(), as(docX), { hospitalId: "x", from: null, to: null })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("listPatientSummaries", () => {
  it("returns name, date of birth and gender only", async () => {
    const rows = await runner.transaction((tx) => listPatientSummaries(tx, [p1, p1, "not-a-uuid"]));
    expect(rows).toEqual([{ patientId: p1, fullName: "Synthetic Patient One", dateOfBirth: "2000-05-01", genderCode: "FEMALE" }]);
    expect(Object.keys(rows[0]!).sort(compareAsText)).toEqual(["dateOfBirth", "fullName", "genderCode", "patientId"]);
  });
  it("returns nothing for an empty list", async () => expect(await runner.transaction((tx) => listPatientSummaries(tx, []))).toEqual([]));
});
