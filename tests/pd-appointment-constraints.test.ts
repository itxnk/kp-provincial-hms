// PD-4 (D-64, D-71): every constraint on DepartmentTemplate, HospitalDepartment and OPDAppointment, including the partial unique slot index.
// Needs Postgres: rebuilds the test database from empty, so it also proves the two migrations apply in order.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed, TEST_URL } from "./helpers";

let db: Client;
let hospitalId: string;
let otherHospitalId: string;
let deptId: string;
let doctorUser: string;
let deploymentId: string;
beforeAll(async () => {
  db = await resetAndMigrate();
  const s = await seed(db);
  hospitalId = s.hospitalA;
  otherHospitalId = s.hospitalB;
  const tpl = id();
  await db.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,'OPD_MED','General Medicine','MEDICAL',now())`, [tpl]);
  deptId = id();
  await db.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [deptId, hospitalId, tpl]);
  doctorUser = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic Doctor','ACTIVE',now())`, [doctorUser]);
  deploymentId = await deploy(hospitalId);
});
afterAll(async () => { await db.end(); });

const deploy = async (hid: string) => {
  const d = id();
  await db.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","jobTitleCode","employmentStatus","effectiveFrom","updatedAt") VALUES ($1,$2,$3,'MEDICAL_OFFICER','ACTIVE','2026-01-01',now())`, [d, hid, doctorUser]);
  return d;
};
const patient = async () => {
  const patientId = id();
  await db.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','PENDING',now())`, [patientId, Buffer.alloc(32, 7)]);
  return patientId;
};
const rejects = async (p: Promise<unknown>, name: string) => {
  let msg = "";
  try { await p; } catch (e) { msg = String((e as Error).message); }
  expect(msg, "expected the database to refuse this").toContain(name);
};

interface Row {
  hospitalId?: string;
  hospitalDepartmentId?: string;
  staffDeploymentId?: string | null;
  start?: string;
  end?: string | null;
  selectionMode?: string;
  status?: string;
  idempotencyKey?: string;
  cancelReason?: string | null;
  cancelledAt?: string | null;
}
const T0 = "2026-12-01T09:00:00Z";
/** A valid BOOKED appointment for `patientId`, with any column overridden. */
const insert = (patientId: string, o: Row = {}) =>
  db.query(
    `INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","scheduledEndAt","selectionMode","status","idempotencyKey","cancelReason","cancelledAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6::timestamptz,$7::timestamptz,$8,$9,$10,$11,$12::timestamptz,now())`,
    [
      id(),
      o.hospitalId ?? hospitalId,
      patientId,
      o.hospitalDepartmentId ?? deptId,
      o.staffDeploymentId === undefined ? deploymentId : o.staffDeploymentId,
      o.start ?? T0,
      o.end === undefined ? null : o.end,
      o.selectionMode ?? "PATIENT_CHOICE",
      o.status ?? "BOOKED",
      o.idempotencyKey ?? id(),
      o.cancelReason ?? null,
      o.cancelledAt ?? null,
    ],
  );
const at = (n: number) => new Date(Date.parse(T0) + n * 3_600_000).toISOString();

describe("PD-4 HospitalDepartment", () => {
  it("accepts the four canonical statuses and refuses any other", async () => {
    const tpl = id();
    await db.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,'OPD_ST','Status test','MEDICAL',now())`, [tpl]);
    const put = (hid: string, status: string) => db.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,$4,now())`, [id(), hid, tpl, status]);
    await put(hospitalId, "PLANNED");
    await rejects(put(hospitalId, "ACTIVE"), "HospitalDepartment_hospitalId_departmentTemplateId_key"); // one row per hospital and template
    await rejects(put(otherHospitalId, "OPEN"), "ck_hospital_department_status");
    await put(otherHospitalId, "RETIRED");
  });
  it("a department code is unique", async () => {
    await rejects(db.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,'OPD_MED','Again','MEDICAL',now())`, [id()]), "DepartmentTemplate_departmentCode_key");
  });
});

describe("PD-4 OPDAppointment value lists, times and cancellation", () => {
  it("accepts every canonical status and selection mode, and refuses others", async () => {
    const p = await patient();
    let n = 100;
    for (const status of ["BOOKED", "CONFIRMED", "ARRIVED", "IN_CONSULTATION", "COMPLETED", "NO_SHOW"]) await insert(p, { status, start: at(n++) });
    for (const status of ["CANCELLED", "RESCHEDULED"]) await insert(p, { status, start: at(n++), ...(status === "CANCELLED" ? { cancelledAt: T0 } : {}) });
    for (const selectionMode of ["PATIENT_CHOICE", "SYSTEM_RECOMMENDED", "STAFF_ASSISTED", "FOLLOW_UP"]) await insert(p, { selectionMode, start: at(n++) });
    await rejects(insert(p, { status: "booked", start: at(n++) }), "ck_opd_appointment_status");
    await rejects(insert(p, { status: "PENDING", start: at(n++) }), "ck_opd_appointment_status");
    await rejects(insert(p, { selectionMode: "ANY", start: at(n++) }), "ck_opd_appointment_selection_mode");
  });
  it("the end must be after the start", async () => {
    const p = await patient();
    await insert(p, { start: at(300), end: at(301) });
    await rejects(insert(p, { start: at(302), end: at(302) }), "ck_opd_appointment_end_after_start");
    await rejects(insert(p, { start: at(304), end: at(303) }), "ck_opd_appointment_end_after_start");
  });
  it("status CANCELLED and cancelledAt always go together", async () => {
    const p = await patient();
    await rejects(insert(p, { status: "CANCELLED", start: at(310) }), "ck_opd_appointment_cancelled_at");
    await rejects(insert(p, { status: "BOOKED", cancelledAt: T0, start: at(311) }), "ck_opd_appointment_cancelled_at");
    await insert(p, { status: "CANCELLED", cancelledAt: T0, cancelReason: "Not needed", start: at(312) });
  });
  it("a cancel reason exists only on a cancelled row", async () => {
    const p = await patient();
    await rejects(insert(p, { cancelReason: "x", start: at(320) }), "ck_opd_appointment_cancel_reason");
  });
});

describe("PD-4 OPDAppointment keys", () => {
  it("the patient, the department and the doctor must exist, and the department and doctor must belong to the SAME hospital", async () => {
    const p = await patient();
    await rejects(insert(id(), { start: at(400) }), "OPDAppointment_patientId_fkey");
    await rejects(insert(p, { hospitalDepartmentId: id(), start: at(401) }), "OPDAppointment_hospitalId_hospitalDepartmentId_fkey");
    await rejects(insert(p, { staffDeploymentId: id(), start: at(402) }), "OPDAppointment_hospitalId_staffDeploymentId_fkey");
    // The doctor's deployment and the department are in hospital A; an appointment in hospital B naming them is refused.
    await rejects(insert(p, { hospitalId: otherHospitalId, start: at(403) }), "OPDAppointment_hospitalId_hospitalDepartmentId_fkey");
    const bDeployment = await deploy(otherHospitalId);
    await rejects(insert(p, { staffDeploymentId: bDeployment, start: at(404) }), "OPDAppointment_hospitalId_staffDeploymentId_fkey");
  });
  it("the doctor may be unassigned (null)", async () => {
    const p = await patient();
    await insert(p, { staffDeploymentId: null, start: at(410) });
    await insert(p, { staffDeploymentId: null, start: at(410) }); // no doctor, no slot to protect
    const r = await db.query(`SELECT "staffDeploymentId" FROM "OPDAppointment" WHERE "patientId" = $1`, [p]);
    expect(r.rows).toEqual([{ staffDeploymentId: null }, { staffDeploymentId: null }]);
  });
  it("an idempotency key is unique within a hospital", async () => {
    const p = await patient();
    const key = id();
    await insert(p, { idempotencyKey: key, start: at(420) });
    await rejects(insert(p, { idempotencyKey: key, start: at(421) }), "OPDAppointment_hospitalId_idempotencyKey_key");
    // The refused duplicate stored nothing: exactly one row carries the key.
    const r = await db.query(`SELECT count(*)::int AS n FROM "OPDAppointment" WHERE "hospitalId" = $1 AND "idempotencyKey" = $2`, [hospitalId, key]);
    expect(r.rows[0].n).toBe(1);
  });
});

describe("PD-4 the doctor slot (V1.2 s.3 and s.4)", () => {
  it("two active appointments cannot hold the same doctor and time", async () => {
    const a = await patient();
    const b = await patient();
    await insert(a, { start: at(500) });
    await rejects(insert(b, { start: at(500) }), "uq_opd_appointment_active_slot");
  });
  it("the same time with another doctor, or another time with the same doctor, is fine", async () => {
    const p = await patient();
    await insert(p, { start: at(510) });
    await insert(p, { start: at(511) });
    await insert(p, { start: at(510), staffDeploymentId: await deploy(hospitalId) });
  });
  it("a cancelled appointment gives the slot back", async () => {
    const a = await patient();
    const b = await patient();
    await insert(a, { start: at(520), status: "CANCELLED", cancelledAt: T0 });
    await insert(b, { start: at(520) }); // the slot is free again
    await rejects(insert(a, { start: at(520) }), "uq_opd_appointment_active_slot");
  });
  it("a rescheduled appointment gives the slot back; a completed or no-show one still holds it", async () => {
    const p = await patient();
    await insert(p, { start: at(530), status: "RESCHEDULED" });
    await insert(p, { start: at(530) });
    await insert(p, { start: at(531), status: "COMPLETED" });
    await rejects(insert(p, { start: at(531) }), "uq_opd_appointment_active_slot");
    await insert(p, { start: at(532), status: "NO_SHOW" });
    await rejects(insert(p, { start: at(532) }), "uq_opd_appointment_active_slot");
  });
  it("of two parallel bookings for one slot exactly one wins", async () => {
    const people: string[] = [];
    for (let i = 0; i < 6; i++) people.push(await patient());
    const { Client } = await import("pg");
    const clients = await Promise.all(people.map(async () => { const c = new Client({ connectionString: TEST_URL }); await c.connect(); return c; }));
    try {
      const results = await Promise.allSettled(
        clients.map((c, i) =>
          c.query(
            `INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","selectionMode","status","idempotencyKey","updatedAt")
             VALUES ($1,$2,$3,$4,$5,$6::timestamptz,'PATIENT_CHOICE','BOOKED',$7,now())`,
            [id(), hospitalId, people[i], deptId, deploymentId, at(600), id()],
          ),
        ),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      for (const r of results) if (r.status === "rejected") expect(String(r.reason.message)).toContain("uq_opd_appointment_active_slot");
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  });
});
