// PD-2 against Postgres: getPatientProfile and updatePatientContact (V1.2 s.9, s.10; D-62, D-64). Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import {
  DEV_PATIENT_PROTECTION_KEYS,
  PATIENT_CONTACT_UPDATED,
  decryptPatientField,
  encryptPatientField,
  getPatientProfile,
  manifest,
  patientPhoneLookupHash,
  protectPatientCnic,
  protectPatientPhone,
  updatePatientContact,
} from "../src/modules/patient-identity";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const CNIC = "3520212345671";
const PHONE = "+923001234567";
const NEW_PHONE = "+923451112223";
const ADDRESS = "House 1, Street 2, Mardan";
const NOW = new Date("2026-11-16T10:00:00.000Z");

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
const deps = { db: runner, keys: KEYS, now: () => NOW };
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];

let n = 0;
async function makePatient(over: { cnic?: string; phone?: string | null; address?: string | null } = {}) {
  const patientId = id();
  const cnic = over.cnic ?? String(3520200000000 + ++n);
  const phone = over.phone === undefined ? PHONE : over.phone;
  const p = phone ? protectPatientPhone(KEYS, phone) : null;
  const c = protectPatientCnic(KEYS, cnic);
  await admin.query(
    `INSERT INTO "Patient"("patientId","fullName","dateOfBirth","genderCode","phoneEncrypted","phoneLookupHash","addressEncrypted","identityStatus","recordStatus","portalStatus","updatedAt")
     VALUES ($1,'Synthetic Patient','1990-01-02','FEMALE',$2,$3,$4,'PENDING','ACTIVE','ACTIVE',now())`,
    [patientId, p?.phoneEncrypted ?? null, p?.phoneLookupHash ?? null, over.address === null ? null : encryptPatientField(KEYS, over.address ?? ADDRESS)],
  );
  await admin.query(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","isPrimary","updatedAt")
     VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','SELF_DECLARED',true,now())`,
    [id(), patientId, c.identityNumberEncrypted, c.identityLookupHash],
  );
  return { patientId, cnic };
}
const patientRow = async (patientId: string) => (await rows<Record<string, Buffer | string | null>>(`SELECT * FROM "Patient" WHERE "patientId" = $1`, [patientId]))[0]!;
const update = (patientId: string, body: Record<string, unknown>, extra: { ip?: string; ua?: string } = {}) =>
  updatePatientContact(deps, { patientId, body, correlationId: id(), ipAddress: extra.ip ?? "203.0.113.9", userAgent: extra.ua ?? "TestAgent/1.0" });

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});

describe("getPatientProfile", () => {
  it("returns the patient's own profile with the CNIC masked", async () => {
    const p = await makePatient({ cnic: CNIC });
    const r = await runner.transaction((tx) => getPatientProfile(tx, KEYS, p.patientId));
    expect(r).toEqual({ patientId: p.patientId, fullName: "Synthetic Patient", dateOfBirth: "1990-01-02", genderCode: "FEMALE", cnicMasked: "35202-*******-1", phone: PHONE, address: ADDRESS });
    expect(JSON.stringify(r)).not.toContain(CNIC);
  });
  it("a patient without a phone or address has nulls; an unknown patient is null", async () => {
    const p = await makePatient({ phone: null, address: null });
    expect(await runner.transaction((tx) => getPatientProfile(tx, KEYS, p.patientId))).toMatchObject({ phone: null, address: null });
    expect(await runner.transaction((tx) => getPatientProfile(tx, KEYS, id()))).toBeNull();
  });
});

describe("updatePatientContact", () => {
  it("the module declares its event", () => {
    expect(manifest.publishedEvents).toContain(PATIENT_CONTACT_UPDATED);
  });
  it("changes the phone: encrypted value and lookup hash both follow the new number, and the old number's hash no longer matches", async () => {
    const p = await makePatient();
    const r = await update(p.patientId, { phone: "03451112223" });
    expect(r).toMatchObject({ ok: true, changedFields: ["phone"], profile: { phone: NEW_PHONE, address: ADDRESS } });
    const row = await patientRow(p.patientId);
    expect(decryptPatientField(KEYS, row.phoneEncrypted as Buffer)).toBe(NEW_PHONE);
    expect(Buffer.compare(row.phoneLookupHash as Buffer, patientPhoneLookupHash(KEYS, NEW_PHONE))).toBe(0);
    expect(Buffer.compare(row.phoneLookupHash as Buffer, patientPhoneLookupHash(KEYS, PHONE))).not.toBe(0);
  });
  it("changes the address only; the phone columns are untouched", async () => {
    const p = await makePatient();
    const before = await patientRow(p.patientId);
    const r = await update(p.patientId, { address: "Flat 9, Bank Road, Mardan" });
    expect(r).toMatchObject({ ok: true, changedFields: ["address"], profile: { address: "Flat 9, Bank Road, Mardan", phone: PHONE } });
    const after = await patientRow(p.patientId);
    expect(Buffer.compare(after.phoneEncrypted as Buffer, before.phoneEncrypted as Buffer)).toBe(0);
    expect(Buffer.compare(after.phoneLookupHash as Buffer, before.phoneLookupHash as Buffer)).toBe(0);
  });
  it("never touches the CNIC, name, date of birth, gender or any status", async () => {
    const p = await makePatient();
    const idBefore = (await rows(`SELECT "identityNumberEncrypted","identityLookupHash" FROM "PatientIdentity" WHERE "patientId" = $1`, [p.patientId]))[0];
    const before = await patientRow(p.patientId);
    await update(p.patientId, { phone: "03451112223", address: "Flat 9, Bank Road, Mardan" });
    const after = await patientRow(p.patientId);
    for (const k of ["fullName", "dateOfBirth", "genderCode", "identityStatus", "recordStatus", "portalStatus", "createdAt"]) expect(after[k], k).toEqual(before[k]);
    expect((await rows(`SELECT "identityNumberEncrypted","identityLookupHash" FROM "PatientIdentity" WHERE "patientId" = $1`, [p.patientId]))[0]).toEqual(idBefore);
  });
  it("a CNIC (or any other field) in the body is refused and NOTHING is written, not even the allowed fields beside it", async () => {
    const p = await makePatient();
    const before = await patientRow(p.patientId);
    const r = await update(p.patientId, { phone: "03451112223", cnic: "3520299999999" });
    expect(r).toEqual({ ok: false, code: "VALIDATION", errors: [{ field: "cnic", message: "This field cannot be changed." }] });
    expect(await patientRow(p.patientId)).toEqual(before);
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "resourceId" = $1 AND "actionCode" = 'patient.profile.update'`, [p.patientId])).toHaveLength(0);
  });
  it("another patient's row is never touched", async () => {
    const a = await makePatient();
    const b = await makePatient();
    const beforeB = await patientRow(b.patientId);
    await update(a.patientId, { phone: "03451112223", address: "Flat 9, Bank Road, Mardan" });
    expect(await patientRow(b.patientId)).toEqual(beforeB);
  });
  it("an unknown patient is NOT_FOUND and writes nothing", async () => {
    const ghost = id();
    expect(await update(ghost, { phone: "03451112223" })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "actorPatientId" = $1`, [ghost].slice(0, 1))).toHaveLength(0);
  });
  it("audit (V1.2 s.9): action, resource type profile, resource id, patient id, IP, user agent, outcome; field NAMES only", async () => {
    const p = await makePatient();
    await update(p.patientId, { phone: "03451112223", address: "Flat 9, Bank Road, Mardan" }, { ip: "198.51.100.7", ua: "AuditAgent/2.0" });
    const [a] = await rows<{ actionCode: string; resourceType: string; resourceId: string; actorType: string; actorPatientId: string; ipAddress: string; userAgent: string; outcome: string; scopeType: string; changeSummary: unknown }>(
      `SELECT * FROM "AuditEvent" WHERE "actorPatientId" = $1 AND "actionCode" = 'patient.profile.update'`, [p.patientId]);
    expect(a).toMatchObject({ actionCode: "patient.profile.update", resourceType: "profile", resourceId: p.patientId, actorType: "PATIENT", actorPatientId: p.patientId, ipAddress: "198.51.100.7", userAgent: "AuditAgent/2.0", outcome: "SUCCESS", scopeType: "PATIENT" });
    expect(a!.changeSummary).toEqual({ changedFields: ["phone", "address"] });
    const text = JSON.stringify(a);
    expect(text).not.toMatch(/345111|Bank Road|3520/);
  });
  it("outbox: one patient.contact.updated event with the patient id and field names, never the values", async () => {
    const p = await makePatient();
    await update(p.patientId, { phone: "03451112223" });
    const ev = await rows<{ payload: unknown; scopeType: string }>(`SELECT "payload","scopeType" FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`, [PATIENT_CONTACT_UPDATED, p.patientId]);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.payload).toEqual({ patientId: p.patientId, changedFields: ["phone"] });
    expect(JSON.stringify(ev[0])).not.toMatch(/345111/);
  });
  it("an update that changes nothing is still audited (V1.2 s.9) but writes no outbox event and leaves updatedAt alone", async () => {
    const p = await makePatient();
    const before = await patientRow(p.patientId);
    const r = await update(p.patientId, { phone: "+923001234567", address: ADDRESS });
    expect(r).toMatchObject({ ok: true, changedFields: [] });
    expect((await patientRow(p.patientId)).updatedAt).toEqual(before.updatedAt);
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "actorPatientId" = $1 AND "actionCode" = 'patient.profile.update'`, [p.patientId])).toHaveLength(1);
    expect(await rows(`SELECT 1 FROM "OutboxEvent" WHERE "aggregateId" = $1`, [p.patientId])).toHaveLength(0);
  });
  it("a failure after the write rolls the whole command back (no half-update, no audit)", async () => {
    const p = await makePatient();
    const before = await patientRow(p.patientId);
    const failing: TxRunner = { transaction: (fn) => runner.transaction(async (tx) => { await fn(tx); throw new Error("simulated crash after the command"); }) };
    await expect(updatePatientContact({ ...deps, db: failing }, { patientId: p.patientId, body: { phone: "03451112223" }, correlationId: id() })).rejects.toThrow("simulated crash");
    expect(await patientRow(p.patientId)).toEqual(before);
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "actorPatientId" = $1`, [p.patientId])).toHaveLength(0);
  });
  it("two simultaneous updates both succeed and leave a consistent row (phone and hash agree)", async () => {
    const p = await makePatient();
    await Promise.all([update(p.patientId, { phone: "03451112223" }), update(p.patientId, { phone: "03009998887" })]);
    const row = await patientRow(p.patientId);
    const phone = decryptPatientField(KEYS, row.phoneEncrypted as Buffer);
    expect(["+923451112223", "+923009998887"]).toContain(phone);
    expect(Buffer.compare(row.phoneLookupHash as Buffer, patientPhoneLookupHash(KEYS, phone))).toBe(0);
    expect(await rows(`SELECT 1 FROM "AuditEvent" WHERE "actorPatientId" = $1 AND "actionCode" = 'patient.profile.update'`, [p.patientId])).toHaveLength(2);
  });
  it("the new phone is where the next login or recovery code goes (the phone on file is the one just saved)", async () => {
    const p = await makePatient();
    await update(p.patientId, { phone: "03451112223" });
    const view = await runner.transaction((tx) => getPatientProfile(tx, KEYS, p.patientId));
    expect(view?.phone).toBe(NEW_PHONE);
  });
});
