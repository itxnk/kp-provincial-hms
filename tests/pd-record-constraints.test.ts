// PD-6 (D-73): every constraint on Encounter, PatientRecordFile, Medicine, MedicationOrder and MedicationOrderLine, including the same-patient
// composite foreign keys. Needs Postgres: rebuilds the test database from empty, so it also proves the two migrations apply in order.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";

let db: Client;
let hospitalA: string;
let hospitalB: string;
let doctor: string;
let medicineId: string;
let p1: string;
let p2: string;
let enc1: string; // patient 1, hospital A
beforeAll(async () => {
  db = await resetAndMigrate();
  const s = await seed(db);
  hospitalA = s.hospitalA;
  hospitalB = s.hospitalB;
  doctor = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic Doctor','ACTIVE',now())`, [doctor]);
  medicineId = id();
  await db.query(`INSERT INTO "Medicine"("medicineId","medicineCode","genericName","strength","dosageForm","updatedAt") VALUES ($1,'SYN-001','Synthetic Medicine','10 mg','Tablet',now())`, [medicineId]);
  p1 = await patient();
  p2 = await patient();
  enc1 = await encounter(p1, hospitalA);
});
afterAll(async () => { await db.end(); });

const patient = async () => {
  const patientId = id();
  await db.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','PENDING',now())`, [patientId, Buffer.alloc(32, 7)]);
  return patientId;
};
let seq = 0;
const encounter = async (patientId: string, hospitalId: string, o: { type?: string; status?: string; closed?: string | null } = {}) => {
  const e = id();
  await db.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","closedAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,'2026-11-01T08:00:00Z',$7,now())`, [e, hospitalId, patientId, `E-${++seq}`, o.type ?? "OPD", o.status ?? "OPEN", o.closed ?? null]);
  return e;
};
const record = (o: { patient?: string; hospital?: string; encounter?: string | null; type?: string; contentType?: string; key?: string } = {}) =>
  db.query(
    `INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","encounterId","recordType","recordDate","contentType","storageKey","updatedAt") VALUES ($1,$2,$3,$4,$5,'2026-11-01T08:00:00Z',$6,$7,now())`,
    [id(), o.hospital ?? hospitalA, o.patient ?? p1, o.encounter === undefined ? enc1 : o.encounter, o.type ?? "LAB_REPORT", o.contentType ?? "application/pdf", o.key ?? "records/a.pdf"],
  );
const order = (o: { patient?: string; hospital?: string; encounter?: string; status?: string; signedAt?: string | null; releasedAt?: string | null } = {}) => {
  const oid = id();
  return db.query(
    `INSERT INTO "MedicationOrder"("medicationOrderId","hospitalId","encounterId","patientId","prescriberUserId","status","signedAt","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())`,
    [oid, o.hospital ?? hospitalA, o.encounter ?? enc1, o.patient ?? p1, doctor, o.status ?? "SIGNED", o.signedAt === undefined ? "2026-11-02T08:00:00Z" : o.signedAt, o.releasedAt ?? null],
  ).then(() => oid);
};
const line = (orderId: string, o: { duration?: number | null; qty?: number } = {}) =>
  db.query(
    `INSERT INTO "MedicationOrderLine"("medicationOrderLineId","hospitalId","medicationOrderId","medicineId","doseText","routeCode","frequencyCode","durationDays","quantityPrescribed","updatedAt") VALUES ($1,$2,$3,$4,'1 tablet','ORAL','TWICE_DAILY',$5,$6,now())`,
    [id(), hospitalA, orderId, medicineId, o.duration === undefined ? 5 : o.duration, o.qty ?? 10],
  );
const rejects = async (p: Promise<unknown>, name: string) => {
  let msg = "";
  try { await p; } catch (e) { msg = String((e as Error).message); }
  expect(msg, `expected a violation of ${name}`).toContain(name);
};

describe("Encounter", () => {
  it("accepts a valid row; type, status and closed-after-opened are enforced", async () => {
    await encounter(p1, hospitalA, { type: "IPD", status: "CLOSED", closed: "2026-11-02T08:00:00Z" });
    await rejects(encounter(p1, hospitalA, { type: "ICU" }), "ck_encounter_type");
    await rejects(encounter(p1, hospitalA, { status: "DONE" }), "ck_encounter_status");
    await rejects(encounter(p1, hospitalA, { closed: "2026-10-31T08:00:00Z" }), "ck_encounter_closed_after_opened");
  });
  it("the encounter number is unique per hospital, not across hospitals", async () => {
    await db.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'DUP-1','OPD','OPEN',now(),now())`, [id(), hospitalA, p1]);
    await db.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'DUP-1','OPD','OPEN',now(),now())`, [id(), hospitalB, p1]);
    await rejects(db.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'DUP-1','OPD','OPEN',now(),now())`, [id(), hospitalA, p2]), "Encounter_hospitalId_encounterNumber_key");
  });
});

describe("PatientRecordFile", () => {
  it("accepts a valid row, with or without an encounter", async () => {
    const patientId = await patient();
    const encounterId = await encounter(patientId, hospitalA);
    expect((await record({ patient: patientId, encounter: encounterId })).rowCount).toBe(1);
    expect((await record({ patient: patientId, encounter: null })).rowCount).toBe(1);
    // What the database holds: one row linked to the encounter and one with no encounter, both for this patient and hospital.
    const r = await db.query(`SELECT "hospitalId","encounterId","recordType","contentType" FROM "PatientRecordFile" WHERE "patientId" = $1`, [patientId]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows).toEqual(expect.arrayContaining([
      { hospitalId: hospitalA, encounterId, recordType: "LAB_REPORT", contentType: "application/pdf" },
      { hospitalId: hospitalA, encounterId: null, recordType: "LAB_REPORT", contentType: "application/pdf" },
    ]));
  });
  it("record type code, content type and storage key formats", async () => {
    for (const t of ["lab_report", "L", "LAB REPORT", "1LAB"]) await rejects(record({ type: t }), "ck_patient_record_file_type");
    for (const c of ["pdf", "Application/PDF", "application/", "/pdf"]) await rejects(record({ contentType: c }), "ck_patient_record_file_content_type");
    for (const k of ["", "/etc/passwd", "records/../secret.pdf", "..", "a/..b"]) await rejects(record({ key: k }), "ck_patient_record_file_storage_key");
  });
  it("the encounter must belong to the SAME patient and the SAME hospital", async () => {
    await rejects(record({ patient: p2 }), "PatientRecordFile_hospitalId_encounterId_patientId_fkey");
    await rejects(record({ hospital: hospitalB }), "PatientRecordFile_hospitalId_encounterId_patientId_fkey");
  });
  it("an unknown patient or author is refused", async () => {
    await rejects(record({ patient: id(), encounter: null }), "PatientRecordFile_patientId_fkey");
    await rejects(db.query(`INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","authorUserId","recordType","recordDate","contentType","storageKey","updatedAt") VALUES ($1,$2,$3,$4,'LAB','2026-11-01Z','application/pdf','k',now())`, [id(), hospitalA, p1, id()]), "PatientRecordFile_authorUserId_fkey");
  });
});

describe("MedicationOrder and MedicationOrderLine", () => {
  it("status list; a signed-family order needs signedAt; a draft or cancelled one may not have it", async () => {
    await order({ status: "DRAFT", signedAt: null });
    await order({ status: "CANCELLED", signedAt: null });
    for (const s of ["SIGNED", "PARTIALLY_DISPENSED", "DISPENSED"]) {
      await order({ status: s });
      await rejects(order({ status: s, signedAt: null }), "ck_medication_order_signed_at");
    }
    await rejects(order({ status: "ACTIVE" }), "ck_medication_order_status");
  });
  it("only a signed order can be released to the patient (G-7)", async () => {
    await order({ releasedAt: "2026-11-03T00:00:00Z" });
    await rejects(order({ status: "DRAFT", signedAt: null, releasedAt: "2026-11-03T00:00:00Z" }), "ck_medication_order_release");
  });
  it("the encounter must belong to the SAME patient and hospital", async () => {
    await rejects(order({ patient: p2 }), "MedicationOrder_hospitalId_encounterId_patientId_fkey");
    await rejects(order({ hospital: hospitalB }), "MedicationOrder_hospitalId_encounterId_patientId_fkey");
  });
  it("lines: duration and quantity must be positive; a line needs a real order and medicine", async () => {
    const o = await order();
    await line(o);
    await line(o, { duration: null });
    await rejects(line(o, { duration: 0 }), "ck_medication_order_line_duration");
    await rejects(line(o, { qty: 0 }), "ck_medication_order_line_quantity");
    await rejects(line(o, { qty: -1 }), "ck_medication_order_line_quantity");
    await rejects(line(id()), "MedicationOrderLine_hospitalId_medicationOrderId_fkey");
    await rejects(db.query(`INSERT INTO "MedicationOrderLine"("medicationOrderLineId","hospitalId","medicationOrderId","medicineId","doseText","routeCode","frequencyCode","quantityPrescribed","updatedAt") VALUES ($1,$2,$3,$4,'x','ORAL','DAILY',1,now())`, [id(), hospitalA, o, id()]), "MedicationOrderLine_medicineId_fkey");
  });
  it("the medicine code is unique", async () => {
    await rejects(db.query(`INSERT INTO "Medicine"("medicineId","medicineCode","genericName","strength","dosageForm","updatedAt") VALUES ($1,'SYN-001','Other','5 mg','Tablet',now())`, [id()]), "Medicine_medicineCode_key");
  });
});
