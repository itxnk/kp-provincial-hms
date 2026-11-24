// PD-4 against Postgres: the patient's own appointment reads (listOwnAppointments, getOwnAppointment) and the name lookups they are composed with
// (V1.2 s.7, s.10; D-62, D-65, D-71). Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import { getOwnAppointment, listOwnAppointments, type OwnAppointmentsQuery } from "../src/modules/opd-scheduling";
import { listDeploymentIdsForUser, listDoctorsByDeploymentIds } from "../src/modules/identity-access";
import { getPlaceNames } from "../src/modules/hospital-registry";
import type { SqlDb } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

let admin: Client;
const sql: SqlDb = {
  $executeRawUnsafe: async (q, ...v) => (await admin.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await admin.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
};
let hospitalA: string;
let hospitalB: string;
let deptA: string;
let deptB: string;
let doc1: string; // user ids
let doc2: string;
let dep1A: string; // deployments
let dep2A: string;
let dep1B: string; // doc1 also works at hospital B
let p1: string;
let p2: string;
const ids: Record<string, string> = {};

const patient = async (name: string) => {
  const patientId = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,$2,$3,'PENDING','ACTIVE','PENDING',now())`, [patientId, name, Buffer.from(id().replace(/-/g, "").slice(0, 32).padEnd(32, "0"))]);
  return patientId;
};
const user = async (name: string) => {
  const u = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]);
  return u;
};
const deployment = async (userId: string, hospitalId: string) => {
  const d = id();
  await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","jobTitleCode","employmentStatus","effectiveFrom","updatedAt") VALUES ($1,$2,$3,'MEDICAL_OFFICER','ACTIVE','2026-01-01',now())`, [d, hospitalId, userId]);
  return d;
};
interface A { key: string; patient: string; hospital: string; dept: string; dep: string | null; start: string; status?: string; reason?: string | null; cancelReason?: string; created?: string }
const appt = async (a: A) => {
  const aid = id();
  ids[a.key] = aid;
  const cancelled = a.status === "CANCELLED";
  await admin.query(
    `INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","selectionMode","status","idempotencyKey","reason","cancelReason","cancelledAt","createdAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6::timestamptz,'PATIENT_CHOICE',$7,$8,$9,$10,$11::timestamptz,$12::timestamptz,now())`,
    [aid, a.hospital, a.patient, a.dept, a.dep, a.start, a.status ?? "BOOKED", id(), a.reason ?? null, a.cancelReason ?? null, cancelled ? "2026-11-10T00:00:00Z" : null, a.created ?? "2026-11-01T00:00:00Z"],
  );
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  const s = await seed(admin);
  hospitalA = s.hospitalA;
  hospitalB = s.hospitalB;
  const mk = async (code: string, name: string, hid: string, localName: string | null) => {
    const t = id();
    await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,$2,$3,'MEDICAL',now())`, [t, code, name]);
    const d = id();
    await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","localName","status","updatedAt") VALUES ($1,$2,$3,$4,'ACTIVE',now())`, [d, hid, t, localName]);
    return d;
  };
  deptA = await mk("OPD_MED", "General Medicine", hospitalA, null);
  deptB = await mk("OPD_ENT", "ENT", hospitalB, "Ear Nose Throat OPD");
  doc1 = await user("Dr Synthetic One");
  doc2 = await user("Dr Synthetic Two");
  dep1A = await deployment(doc1, hospitalA);
  dep2A = await deployment(doc2, hospitalA);
  dep1B = await deployment(doc1, hospitalB);
  p1 = await patient("Synthetic Patient One");
  p2 = await patient("Synthetic Patient Two");
  const base = { hospital: hospitalA, dept: deptA };
  // patient 1: five appointments, two hospitals, mixed statuses
  await appt({ key: "a1", patient: p1, ...base, dep: dep1A, start: "2026-12-01T09:00:00Z", reason: "Fever", created: "2026-11-02T00:00:00Z" });
  await appt({ key: "a2", patient: p1, ...base, dep: dep2A, start: "2026-12-02T09:00:00Z", created: "2026-11-03T00:00:00Z" });
  await appt({ key: "a3", patient: p1, ...base, dep: dep1A, start: "2026-12-03T09:00:00Z", status: "CANCELLED", cancelReason: "Not needed", created: "2026-11-04T00:00:00Z" });
  await appt({ key: "a4", patient: p1, hospital: hospitalB, dept: deptB, dep: dep1B, start: "2026-12-04T09:00:00Z", created: "2026-11-05T00:00:00Z" });
  await appt({ key: "a5", patient: p1, ...base, dep: null, start: "2026-10-01T09:00:00Z", status: "COMPLETED", created: "2026-10-01T00:00:00Z" });
  // patient 2: one appointment with the same doctor, one more
  await appt({ key: "b1", patient: p2, ...base, dep: dep1A, start: "2026-12-05T09:00:00Z" });
  await appt({ key: "b2", patient: p2, ...base, dep: dep2A, start: "2026-12-06T09:00:00Z" });
});
afterAll(async () => { await admin.end(); });

const Q = (o: Partial<OwnAppointmentsQuery> = {}): OwnAppointmentsQuery => ({ sort: { field: "scheduled_at", direction: "asc" }, limit: 10, offset: 0, ...o });
const keysOf = (items: Array<{ appointmentId: string }>) => items.map((i) => Object.keys(ids).find((k) => ids[k] === i.appointmentId));

describe("listOwnAppointments", () => {
  it("returns only the patient's own rows, across hospitals, with a total", async () => {
    const r = await listOwnAppointments(sql, p1, Q());
    expect(keysOf(r.items)).toEqual(["a5", "a1", "a2", "a3", "a4"]);
    expect(r.total).toBe(5);
    expect(keysOf((await listOwnAppointments(sql, p2, Q())).items)).toEqual(["b1", "b2"]);
  });
  it("a patient with no appointments, or an unknown patient id, gets an empty page", async () => {
    expect(await listOwnAppointments(sql, id(), Q())).toEqual({ items: [], total: 0 });
  });
  it("never returns the patient id, the idempotency key or any field outside the view", async () => {
    const r = await listOwnAppointments(sql, p1, Q());
    const text = JSON.stringify(r);
    expect(text).not.toContain(p1);
    expect(text).not.toMatch(/idempotency|patientId/i);
    expect(Object.keys(r.items[0]!).sort(compareAsText)).toEqual(["appointmentId", "cancelReason", "cancelledAt", "createdAt", "hospitalDepartmentId", "hospitalId", "reason", "scheduledAt", "scheduledEndAt", "staffDeploymentId", "status"]);
  });
  it("API status names are lower case", async () => {
    const r = await listOwnAppointments(sql, p1, Q());
    expect(new Set(r.items.map((i) => i.status))).toEqual(new Set(["booked", "cancelled", "completed"]));
  });
  it("filters by status, and an unknown status matches nothing", async () => {
    expect(keysOf((await listOwnAppointments(sql, p1, Q({ status: "booked" }))).items)).toEqual(["a1", "a2", "a4"]);
    expect(keysOf((await listOwnAppointments(sql, p1, Q({ status: "cancelled" }))).items)).toEqual(["a3"]);
    expect(keysOf((await listOwnAppointments(sql, p1, Q({ status: "completed" }))).items)).toEqual(["a5"]);
    expect(await listOwnAppointments(sql, p1, Q({ status: "BOOKED" }))).toEqual({ items: [], total: 0 }); // the API name is lower case
    expect(await listOwnAppointments(sql, p1, Q({ status: "x; DROP TABLE" }))).toEqual({ items: [], total: 0 });
  });
  it("filters by the doctor's deployments (the doctor_id route), across hospitals", async () => {
    const mine = await listDeploymentIdsForUser(sql, doc1);
    expect(new Set(mine)).toEqual(new Set([dep1A, dep1B]));
    expect(keysOf((await listOwnAppointments(sql, p1, Q({ staffDeploymentIds: mine }))).items)).toEqual(["a1", "a3", "a4"]);
    expect(keysOf((await listOwnAppointments(sql, p1, Q({ staffDeploymentIds: [dep2A] }))).items)).toEqual(["a2"]);
    expect(await listOwnAppointments(sql, p1, Q({ staffDeploymentIds: [] }))).toEqual({ items: [], total: 0 });
    expect(await listDeploymentIdsForUser(sql, id())).toEqual([]);
    expect(await listDeploymentIdsForUser(sql, "not-a-uuid")).toEqual([]);
  });
  it("filters by the scheduled time: from is inclusive, before is exclusive", async () => {
    const r = await listOwnAppointments(sql, p1, Q({ startFrom: new Date("2026-12-02T09:00:00Z"), startBefore: new Date("2026-12-04T09:00:00Z") }));
    expect(keysOf(r.items)).toEqual(["a2", "a3"]);
    expect(r.total).toBe(2);
  });
  it("combines filters with AND", async () => {
    const r = await listOwnAppointments(sql, p1, Q({ status: "booked", staffDeploymentIds: [dep1A, dep1B] }));
    expect(keysOf(r.items)).toEqual(["a1", "a4"]);
  });
  it("sorts by scheduled_at, created_at and status in both directions, with a stable tie-break", async () => {
    const by = async (field: OwnAppointmentsQuery["sort"]["field"], direction: "asc" | "desc") => keysOf((await listOwnAppointments(sql, p1, Q({ sort: { field, direction } }))).items);
    expect(await by("scheduled_at", "desc")).toEqual(["a4", "a3", "a2", "a1", "a5"]);
    expect(await by("created_at", "asc")).toEqual(["a5", "a1", "a2", "a3", "a4"]);
    expect(await by("created_at", "desc")).toEqual(["a4", "a3", "a2", "a1", "a5"]);
    const asc = (await listOwnAppointments(sql, p1, Q({ sort: { field: "status", direction: "asc" } }))).items.map((i) => i.status);
    expect(asc).toEqual(["booked", "booked", "booked", "cancelled", "completed"]);
    const desc = (await listOwnAppointments(sql, p1, Q({ sort: { field: "status", direction: "desc" } }))).items.map((i) => i.status);
    expect(desc).toEqual(["completed", "cancelled", "booked", "booked", "booked"]);
  });
  it("pages: no row repeats or is skipped, and total does not depend on the page", async () => {
    const seen: string[] = [];
    for (let page = 0; page < 3; page++) {
      const r = await listOwnAppointments(sql, p1, Q({ limit: 2, offset: page * 2 }));
      expect(r.total).toBe(5);
      seen.push(...keysOf(r.items) as string[]);
    }
    expect(seen).toEqual(["a5", "a1", "a2", "a3", "a4"]);
    expect((await listOwnAppointments(sql, p1, Q({ limit: 2, offset: 10 }))).items).toEqual([]);
  });
  it("keeps the cancel reason and cancelledAt on a cancelled row, and the reason on a booked one", async () => {
    const r = await listOwnAppointments(sql, p1, Q());
    const a3 = r.items.find((i) => i.appointmentId === ids.a3)!;
    expect(a3.cancelReason).toBe("Not needed");
    expect(a3.cancelledAt).toBe("2026-11-10T00:00:00.000Z");
    expect(r.items.find((i) => i.appointmentId === ids.a1)!.reason).toBe("Fever");
    expect(r.items.find((i) => i.appointmentId === ids.a1)!.cancelledAt).toBeNull();
  });
});

describe("getOwnAppointment", () => {
  it("returns the patient's own appointment", async () => {
    const a = await getOwnAppointment(sql, p1, ids.a1!);
    expect(a?.appointmentId).toBe(ids.a1);
    expect(a?.status).toBe("booked");
  });
  it("another patient's appointment, a missing id and a malformed id all give null", async () => {
    expect(await getOwnAppointment(sql, p2, ids.a1!)).toBeNull();
    expect(await getOwnAppointment(sql, p1, id())).toBeNull();
    for (const bad of ["", "not-a-uuid", "../x", `${ids.a1} OR 1=1`, "' OR '1'='1"]) expect(await getOwnAppointment(sql, p1, bad)).toBeNull();
  });
  it("accepts an upper-case id", async () => {
    expect((await getOwnAppointment(sql, p1, ids.a1!.toUpperCase()))?.appointmentId).toBe(ids.a1);
  });
});

describe("the name lookups the portal composes with", () => {
  it("doctor: user id and full name only, for the given deployments", async () => {
    const d = await listDoctorsByDeploymentIds(sql, [dep1A, dep2A, dep1A]);
    expect(d.map((x) => x.fullName).sort(compareAsText)).toEqual(["Dr Synthetic One", "Dr Synthetic Two"]);
    expect(Object.keys(d[0]!).sort(compareAsText)).toEqual(["fullName", "staffDeploymentId", "userId"]);
    expect(JSON.stringify(d)).not.toContain("example.invalid"); // no e-mail
    expect(await listDoctorsByDeploymentIds(sql, [])).toEqual([]);
    expect(await listDoctorsByDeploymentIds(sql, ["x", id()])).toEqual([]);
  });
  it("department: the local name when set, else the template name; hospital: the name", async () => {
    const n = await getPlaceNames(sql, { hospitalIds: [hospitalA, hospitalB], departmentIds: [deptA, deptB] });
    expect(n.departments.find((d) => d.hospitalDepartmentId === deptA)?.name).toBe("General Medicine");
    expect(n.departments.find((d) => d.hospitalDepartmentId === deptB)?.name).toBe("Ear Nose Throat OPD");
    expect(n.hospitals).toHaveLength(2);
    expect(await getPlaceNames(sql, { hospitalIds: [], departmentIds: [] })).toEqual({ hospitals: [], departments: [] });
    expect(await getPlaceNames(sql, { hospitalIds: ["x"], departmentIds: ["y"] })).toEqual({ hospitals: [], departments: [] });
  });
  it("a RETIRED hospital still shows its name on a past appointment", async () => {
    await admin.query(`UPDATE "Hospital" SET "status" = 'RETIRED' WHERE "hospitalId" = $1`, [hospitalB]);
    const n = await getPlaceNames(sql, { hospitalIds: [hospitalB], departmentIds: [] });
    expect(n.hospitals).toHaveLength(1);
    await admin.query(`UPDATE "Hospital" SET "status" = 'DRAFT' WHERE "hospitalId" = $1`, [hospitalB]);
  });
});
