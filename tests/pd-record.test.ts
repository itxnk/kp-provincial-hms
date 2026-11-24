// PD-6 against Postgres: the patient's own released records and prescriptions (listOwnRecords, getOwnRecord, listOwnPrescriptions, getOwnPrescription),
// the release gate (G-7), the signed link, and the name lookups they are composed with (V1.2 s.5, s.7, s.10; D-62, D-65, D-73).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import { createDevFileUrlSigner, getOwnRecord, listOwnRecords, type OwnRecordsQuery } from "../src/modules/patient-care";
import { getOwnPrescription, listOwnPrescriptions, type OwnPrescriptionsQuery } from "../src/modules/pharmacy-stores";
import { listUserNames } from "../src/modules/identity-access";
import type { SqlDb } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

let admin: Client;
const sql: SqlDb = {
  $executeRawUnsafe: async (q, ...v) => (await admin.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await admin.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
};
const signer = createDevFileUrlSigner({ key: Buffer.alloc(32, 5), baseUrl: "https://files.example.invalid/dev" });
const NOW = new Date("2026-11-17T10:00:00Z");
const ids: Record<string, string> = {};
let hospitalA: string;
let hospitalB: string;
let doc1: string;
let doc2: string;
let p1: string;
let p2: string;
let medA: string;
let medB: string;
const keyOf = (rid: string) => Object.keys(ids).find((k) => ids[k] === rid);
const patient = async () => {
  const patientId = id();
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','PENDING',now())`, [patientId, Buffer.from(id().replace(/-/g, "").slice(0, 32).padEnd(32, "0"))]);
  return patientId;
};
const user = async (name: string) => {
  const u = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [u, name, `${u}@example.invalid`]);
  return u;
};
const encounter = async (patientId: string, hospitalId: string) => {
  const e = id();
  await admin.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,$4,'OPD','OPEN','2026-11-01Z',now())`, [e, hospitalId, patientId, `E-${id()}`]);
  return e;
};
interface Rec { key: string; patient: string; hospital: string; doctor: string | null; type?: string; date: string; created?: string; released?: string | null; storageKey?: string }
const rec = async (r: Rec) => {
  const rid = id();
  ids[r.key] = rid;
  await admin.query(
    `INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","authorUserId","recordType","recordDate","contentType","storageKey","releasedToPatientAt","createdAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6::timestamptz,'application/pdf',$7,$8::timestamptz,$9::timestamptz,now())`,
    [rid, r.hospital, r.patient, r.doctor, r.type ?? "LAB_REPORT", r.date, r.storageKey ?? `records/${r.key}.pdf`, r.released === undefined ? "2026-11-01T00:00:00Z" : r.released, r.created ?? "2026-11-01T00:00:00Z"],
  );
};
interface Rx { key: string; patient: string; hospital: string; doctor: string; status?: string; signed: string | null; released?: string | null; lines?: Array<[string, number, number | null]> }
const rx = async (r: Rx) => {
  const oid = id();
  ids[r.key] = oid;
  const enc = await encounter(r.patient, r.hospital);
  await admin.query(
    `INSERT INTO "MedicationOrder"("medicationOrderId","hospitalId","encounterId","patientId","prescriberUserId","status","signedAt","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,now())`,
    [oid, r.hospital, enc, r.patient, r.doctor, r.status ?? "SIGNED", r.signed, r.released === undefined ? "2026-11-01T00:00:00Z" : r.released],
  );
  for (const [med, qty, days] of r.lines ?? []) {
    await admin.query(`INSERT INTO "MedicationOrderLine"("medicationOrderLineId","hospitalId","medicationOrderId","medicineId","doseText","routeCode","frequencyCode","durationDays","quantityPrescribed","updatedAt") VALUES ($1,$2,$3,$4,'1 tablet','ORAL','TWICE_DAILY',$5,$6,now())`, [id(), r.hospital, oid, med, days, qty]);
  }
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  const s = await seed(admin);
  hospitalA = s.hospitalA;
  hospitalB = s.hospitalB;
  doc1 = await user("Dr Synthetic One");
  doc2 = await user("Dr Synthetic Two");
  p1 = await patient();
  p2 = await patient();
  medA = id();
  medB = id();
  await admin.query(`INSERT INTO "Medicine"("medicineId","medicineCode","genericName","strength","dosageForm","updatedAt") VALUES ($1,'SYN-A','Synthetic Alpha','10 mg','Tablet',now()),($2,'SYN-B','Synthetic Beta','5 ml','Syrup',now())`, [medA, medB]);
  // patient 1 records: released at two hospitals, plus NOT released, released in the future, and another patient's
  await rec({ key: "r1", patient: p1, hospital: hospitalA, doctor: doc1, type: "LAB_REPORT", date: "2026-11-01T08:00:00Z", created: "2026-11-02T00:00:00Z" });
  await rec({ key: "r2", patient: p1, hospital: hospitalA, doctor: doc2, type: "DISCHARGE", date: "2026-11-05T08:00:00Z", created: "2026-11-01T00:00:00Z" });
  await rec({ key: "r3", patient: p1, hospital: hospitalB, doctor: doc1, type: "LAB_REPORT", date: "2026-10-01T08:00:00Z", created: "2026-11-03T00:00:00Z" });
  await rec({ key: "r4", patient: p1, hospital: hospitalA, doctor: doc1, date: "2026-11-06T08:00:00Z", released: null });
  await rec({ key: "r5", patient: p1, hospital: hospitalA, doctor: doc1, date: "2026-11-07T08:00:00Z", released: "2099-01-01T00:00:00Z" });
  await rec({ key: "r6", patient: p1, hospital: hospitalA, doctor: null, type: "XRAY", date: "2026-09-01T08:00:00Z", created: "2026-10-31T00:00:00Z" });
  await rec({ key: "x1", patient: p2, hospital: hospitalA, doctor: doc1, date: "2026-11-01T08:00:00Z" });
  // prescriptions
  await rx({ key: "m1", patient: p1, hospital: hospitalA, doctor: doc1, signed: "2026-11-02T08:00:00Z", lines: [[medA, 10, 5], [medB, 1.5, null]] });
  await rx({ key: "m2", patient: p1, hospital: hospitalB, doctor: doc2, status: "DISPENSED", signed: "2026-11-04T08:00:00Z", lines: [[medA, 20, 10]] });
  await rx({ key: "m3", patient: p1, hospital: hospitalA, doctor: doc1, status: "DRAFT", signed: null, released: null, lines: [[medA, 1, 1]] });
  await rx({ key: "m4", patient: p1, hospital: hospitalA, doctor: doc1, signed: "2026-11-06T08:00:00Z", released: null, lines: [[medA, 1, 1]] });
  await rx({ key: "m5", patient: p1, hospital: hospitalA, doctor: doc1, signed: "2026-11-07T08:00:00Z", released: "2099-01-01T00:00:00Z", lines: [[medA, 1, 1]] });
  await rx({ key: "m6", patient: p1, hospital: hospitalA, doctor: doc1, status: "CANCELLED", signed: "2026-10-01T08:00:00Z", lines: [] });
  await rx({ key: "y1", patient: p2, hospital: hospitalA, doctor: doc1, signed: "2026-11-02T08:00:00Z", lines: [[medA, 3, 3]] });
});
afterAll(async () => { await admin.end(); });

const RQ = (o: Partial<OwnRecordsQuery> = {}): OwnRecordsQuery => ({ sort: { field: "record_date", direction: "asc" }, limit: 10, offset: 0, ...o });
const PQ = (o: Partial<OwnPrescriptionsQuery> = {}): OwnPrescriptionsQuery => ({ sort: { field: "issued_at", direction: "asc" }, limit: 10, offset: 0, ...o });
const rkeys = (items: Array<{ recordId: string }>) => items.map((i) => keyOf(i.recordId));
const pkeys = (items: Array<{ prescriptionId: string }>) => items.map((i) => keyOf(i.prescriptionId));

describe("listOwnRecords", () => {
  it("returns only the patient's own RELEASED rows, across hospitals, with a total (not released and future-released rows are hidden)", async () => {
    const r = await listOwnRecords(sql, p1, RQ());
    expect(rkeys(r.items)).toEqual(["r6", "r3", "r1", "r2"]);
    expect(r.total).toBe(4);
    expect(rkeys((await listOwnRecords(sql, p2, RQ())).items)).toEqual(["x1"]);
  });
  it("an unknown patient id gets an empty page", async () => {
    expect(await listOwnRecords(sql, id(), RQ())).toEqual({ items: [], total: 0 });
  });
  it("never returns the patient id or the storage key; exact field set", async () => {
    const r = await listOwnRecords(sql, p1, RQ());
    const text = JSON.stringify(r);
    expect(text).not.toContain(p1);
    expect(text).not.toMatch(/storageKey|records\/r1\.pdf|patientId/);
    expect(Object.keys(r.items[0]!).sort(compareAsText)).toEqual(["authorUserId", "contentType", "createdAt", "hospitalId", "recordDate", "recordId", "type"]);
  });
  it("filters: type (any case), doctor, date range (from inclusive, before exclusive)", async () => {
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ type: "lab_report" }))).items)).toEqual(["r3", "r1"]);
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ doctorId: doc2 }))).items)).toEqual(["r2"]);
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ recordFrom: new Date("2026-10-01T08:00:00Z"), recordBefore: new Date("2026-11-05T08:00:00Z") }))).items)).toEqual(["r3", "r1"]);
    expect((await listOwnRecords(sql, p1, RQ({ type: "NOPE" }))).total).toBe(0);
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ type: "LAB_REPORT", doctorId: doc1, recordFrom: new Date("2026-10-15T00:00:00Z") }))).items)).toEqual(["r1"]);
  });
  it("sorts by record_date and created_at, both directions; pages never repeat or skip", async () => {
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ sort: { field: "record_date", direction: "desc" } }))).items)).toEqual(["r2", "r1", "r3", "r6"]);
    expect(rkeys((await listOwnRecords(sql, p1, RQ({ sort: { field: "created_at", direction: "asc" } }))).items)).toEqual(["r6", "r2", "r1", "r3"]);
    const a = await listOwnRecords(sql, p1, RQ({ limit: 3, offset: 0 }));
    const b = await listOwnRecords(sql, p1, RQ({ limit: 3, offset: 3 }));
    expect([...rkeys(a.items), ...rkeys(b.items)]).toEqual(["r6", "r3", "r1", "r2"]);
    expect(b.total).toBe(4);
  });
  it("a filter value is data, never SQL", async () => {
    expect((await listOwnRecords(sql, p1, RQ({ type: "x' OR '1'='1" }))).total).toBe(0);
  });
});

describe("getOwnRecord and the signed link", () => {
  it("returns the patient's released record with a link bound to that patient and record, valid 15 minutes", async () => {
    const r = await getOwnRecord(sql, { signer, now: () => NOW }, p1, ids.r1!);
    expect(r!.record.recordId).toBe(ids.r1);
    expect(r!.file.expiresAt).toBe("2026-11-17T10:15:00.000Z");
    const input = { patientId: p1, recordId: ids.r1!, storageKey: "records/r1.pdf", now: NOW };
    expect(signer.verify(r!.file.url, input)).toBe("ok");
    expect(signer.verify(r!.file.url, { ...input, now: new Date(NOW.getTime() + 900_000) })).toBe("expired");
    expect(signer.verify(r!.file.url, { ...input, patientId: p2 })).toBe("invalid");
    expect(JSON.stringify(r)).not.toMatch(/storageKey|records\/r1\.pdf/);
  });
  it("a second call gives a different link", async () => {
    const a = await getOwnRecord(sql, { signer, now: () => NOW }, p1, ids.r1!);
    const b = await getOwnRecord(sql, { signer, now: () => NOW }, p1, ids.r1!);
    expect(a!.file.url).not.toBe(b!.file.url);
  });
  it("another patient's, an unreleased, a future-released, an unknown and a malformed id are all null (and sign nothing)", async () => {
    let signed = 0;
    const counting = { sign: (i: Parameters<typeof signer.sign>[0]) => { signed++; return signer.sign(i); } };
    for (const rid of [ids.x1!, ids.r4!, ids.r5!, id(), "not-a-uuid", `${ids.r1}' OR '1'='1`]) expect(await getOwnRecord(sql, { signer: counting, now: () => NOW }, p1, rid), rid).toBeNull();
    expect(await getOwnRecord(sql, { signer: counting, now: () => NOW }, p2, ids.r1!)).toBeNull();
    expect(signed).toBe(0);
  });
  it("an upper-case id is accepted for the owner", async () => {
    expect(await getOwnRecord(sql, { signer, now: () => NOW }, p1, ids.r1!.toUpperCase())).not.toBeNull();
  });
});

describe("listOwnPrescriptions", () => {
  it("returns only the patient's own released, signed rows (drafts, unreleased and future-released are hidden; a cancelled released one shows)", async () => {
    const r = await listOwnPrescriptions(sql, p1, PQ());
    expect(pkeys(r.items)).toEqual(["m6", "m1", "m2"]);
    expect(r.total).toBe(3);
    expect(pkeys((await listOwnPrescriptions(sql, p2, PQ())).items)).toEqual(["y1"]);
    expect(await listOwnPrescriptions(sql, id(), PQ())).toEqual({ items: [], total: 0 });
  });
  it("builds `medicines` from the lines, with medicine details, in line order; an order with no lines has an empty list", async () => {
    const r = await listOwnPrescriptions(sql, p1, PQ());
    const m1 = r.items.find((i) => i.prescriptionId === ids.m1)!;
    expect(m1.medicines).toEqual([
      { name: "Synthetic Alpha", strength: "10 mg", dosageForm: "Tablet", dose: "1 tablet", route: "ORAL", frequency: "TWICE_DAILY", durationDays: 5, quantity: 10 },
      { name: "Synthetic Beta", strength: "5 ml", dosageForm: "Syrup", dose: "1 tablet", route: "ORAL", frequency: "TWICE_DAILY", durationDays: null, quantity: 1.5 },
    ]);
    expect(r.items.find((i) => i.prescriptionId === ids.m6)!.medicines).toEqual([]);
  });
  it("status is lower case; issuedAt is the signing time; no patient id", async () => {
    const r = await listOwnPrescriptions(sql, p1, PQ());
    expect(r.items.map((i) => i.status)).toEqual(["cancelled", "signed", "dispensed"]);
    expect(r.items[1]!.issuedAt).toBe("2026-11-02T08:00:00.000Z");
    expect(JSON.stringify(r)).not.toMatch(/patientId/);
    expect(JSON.stringify(r)).not.toContain(p1);
  });
  it("filters: doctor, date range; sort issued_at both directions; paging", async () => {
    expect(pkeys((await listOwnPrescriptions(sql, p1, PQ({ doctorId: doc2 }))).items)).toEqual(["m2"]);
    expect(pkeys((await listOwnPrescriptions(sql, p1, PQ({ issuedFrom: new Date("2026-11-02T08:00:00Z"), issuedBefore: new Date("2026-11-04T08:00:00Z") }))).items)).toEqual(["m1"]);
    expect(pkeys((await listOwnPrescriptions(sql, p1, PQ({ sort: { field: "issued_at", direction: "desc" } }))).items)).toEqual(["m2", "m1", "m6"]);
    const a = await listOwnPrescriptions(sql, p1, PQ({ limit: 2 }));
    const b = await listOwnPrescriptions(sql, p1, PQ({ limit: 2, offset: 2 }));
    expect([...pkeys(a.items), ...pkeys(b.items)]).toEqual(["m6", "m1", "m2"]);
    expect(b.total).toBe(3);
  });
});

describe("getOwnPrescription", () => {
  it("returns the patient's released prescription with its medicines", async () => {
    const r = await getOwnPrescription(sql, p1, ids.m2!);
    expect(r).toMatchObject({ prescriptionId: ids.m2, status: "dispensed", hospitalId: hospitalB, prescriberUserId: doc2 });
    expect(r!.medicines).toHaveLength(1);
  });
  it("another patient's, a draft, an unreleased, a future-released, an unknown and a malformed id are all null", async () => {
    for (const pid of [ids.y1!, ids.m3!, ids.m4!, ids.m5!, id(), "nope", `${ids.m1}' OR '1'='1`]) expect(await getOwnPrescription(sql, p1, pid), pid).toBeNull();
    expect(await getOwnPrescription(sql, p2, ids.m1!)).toBeNull();
  });
});

describe("listUserNames (M01)", () => {
  it("returns id and full name only, once per user; malformed ids are dropped; empty in means empty out", async () => {
    const r = await listUserNames(sql, [doc1, doc1, doc2, "nope"]);
    expect(r.map((u) => u.userId).sort(compareAsText)).toEqual([doc1, doc2].sort(compareAsText));
    expect(Object.keys(r[0]!).sort(compareAsText)).toEqual(["fullName", "userId"]);
    expect(await listUserNames(sql, [])).toEqual([]);
    expect(await listUserNames(sql, ["nope"])).toEqual([]);
  });
});
