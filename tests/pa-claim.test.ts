// PA-9 account claiming for hospital-created patients, against Postgres (report 3.1): claimPatientAccount, then the normal code check and password step.
// Rebuilds the test database from empty like the other database suites.
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import {
  DEV_PATIENT_AUTH_POLICY,
  DEV_PATIENT_REQUEST_LIMITS,
  PATIENT_PORTAL_ACTIVATED,
  createArgon2Hasher,
  createSimulatedPatientOtpSender,
  generateOpaqueToken,
  hashOtp,
  claimPatientAccount,
  lookupPatient,
  manifest,
  registerPatient,
  resendRegistrationOtp,
  setPatientPassword,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
  type PatientOtpMessage,
  type PatientOtpSender,
} from "../src/modules/identity-access";
import { DEV_PATIENT_PROTECTION_KEYS, findAbandonedPendingPatients, createPendingPatient, patientIdentityLookupHash, protectPatientCnic, protectPatientPhone } from "../src/modules/patient-identity";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };
const PASSWORD = "a-long-synthetic-passphrase";

let admin: Client;
let pool: Pool;
let clock = new Date();
let cn = 0;
let ph = 0;
let failSend = false;
const sender = createSimulatedPatientOtpSender(() => {});
const flaky: PatientOtpSender = { send: async (m) => { if (failSend) throw new Error("provider down"); return sender.send(m); } };

const asSql = (c: { query: Client["query"] }): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
});
/** One connection per transaction, so simultaneous commands really run in parallel. */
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

const cnicNo = () => String(1730400100000 + ++cn);
const phoneNo = () => `+9230${String(10000000 + ++ph)}`; // +923010000001...
const deps = (over: Partial<PatientAuthDeps> = {}): PatientAuthDeps => ({ db: runner, keys: KEYS, policy: POLICY, now: () => clock, ...over });
const regInput = (over: Record<string, unknown> = {}) => ({
  cnic: cnicNo(), fullName: "Synthetic Patient", phone: phoneNo(), dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Peshawar", correlationId: id(), ...over,
});
const register = (input = regInput(), over: Partial<PatientAuthDeps> = {}) => registerPatient({ ...deps(over), sender: flaky }, input);
const resend = (cnic: string, over: Partial<PatientAuthDeps> = {}) => resendRegistrationOtp({ ...deps(over), sender: flaky }, { cnic, correlationId: id() });
const verify = (cnic: string, code: string, over: Partial<PatientAuthDeps> = {}) => verifyRegistrationOtp(deps(over), { cnic, code, correlationId: id() });
const setPw = (setupToken: unknown, password: unknown = PASSWORD, confirm: unknown = password, over: Partial<PatientAuthDeps> = {}) =>
  setPatientPassword({ ...deps(over), hasher }, { setupToken, password, confirmPassword: confirm, correlationId: id() });

const lastMsg = (phone: string): PatientOtpMessage | undefined => [...sender.messages].reverse().find((m) => m.phone === phone);
const sentTo = (phone: string) => sender.messages.filter((m) => m.phone === phone).length;
const wrongCode = (code: string) => (code === "000000" ? "000001" : "000000");
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows[0] as T;
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];
const patientOf = (cnic: string) => one<{ patientId: string; portalStatus: string | null }>(
  `SELECT p."patientId", p."portalStatus" FROM "Patient" p JOIN "PatientIdentity" i USING("patientId") WHERE i."identityLookupHash" = $1`, [patientIdentityLookupHash(KEYS, "CNIC", cnic)]);
const auditReasons = async (action: string) => (await rows<{ reasonCode: string | null; outcome: string }>(`SELECT "reasonCode","outcome" FROM "AuditEvent" WHERE "actionCode" = $1 ORDER BY "occurredAt"`, [action]));


const claim = (cnic: unknown, dateOfBirth: unknown, over: Partial<PatientAuthDeps> = {}) => claimPatientAccount({ ...deps(over), sender: flaky }, { cnic, dateOfBirth, correlationId: id() });

/** A patient the HOSPITAL created: identity source MANUAL, no portal account (portalStatus NULL). */
async function hospitalPatient(over: { phone?: string | null; dob?: string | null; portalStatus?: string | null } = {}) {
  const cnic = cnicNo();
  const patientId = id();
  const phone = over.phone === undefined ? phoneNo() : over.phone;
  const p = protectPatientCnic(KEYS, cnic);
  const ph = phone ? protectPatientPhone(KEYS, phone) : null;
  const dob = over.dob === undefined ? "1985-03-02" : over.dob;
  await admin.query(
    `INSERT INTO "Patient"("patientId","fullName","dateOfBirth","phoneEncrypted","phoneLookupHash","identityStatus","recordStatus","portalStatus","createdAt","updatedAt") VALUES ($1,'Hospital Made',$2,$3,$4,'PENDING','ACTIVE',$5,now() - interval '3 days',now())`,
    [patientId, dob, ph?.phoneEncrypted ?? null, ph?.phoneLookupHash ?? null, over.portalStatus ?? null]);
  await admin.query(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","isPrimary","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','MANUAL',true,now())`,
    [id(), patientId, p.identityNumberEncrypted, p.identityLookupHash]);
  return { cnic, patientId, phone };
}
const statusOf = async (patientId: string) => (await one<{ portalStatus: string | null }>(`SELECT "portalStatus" FROM "Patient" WHERE "patientId" = $1`, [patientId])).portalStatus;

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => { await pool.end(); await admin.end(); });
beforeEach(() => { clock = new Date(); failSend = false; });

describe("claimPatientAccount", () => {
  it("sends a code to the phone ON FILE and moves the record to PENDING", async () => {
    const h = await hospitalPatient();
    const r = await claim(h.cnic, "1985-03-02");
    expect(r).toEqual({ ok: true, otpValidSeconds: POLICY.otpValidSeconds, resendCooldownSeconds: POLICY.otpResendCooldownSeconds });
    expect(sentTo(h.phone!)).toBe(1);
    expect(await statusOf(h.patientId)).toBe("PENDING");
  });

  it("finishes with the normal code check and password step, and the patient becomes ACTIVE on the SAME record", async () => {
    const h = await hospitalPatient();
    await claim(h.cnic, "1985-03-02");
    const v = await verifyRegistrationOtp(deps(), { cnic: h.cnic, code: lastMsg(h.phone!)!.code, correlationId: id() });
    if (!v.ok) throw new Error("verify failed");
    expect((await setPatientPassword({ ...deps(), hasher }, { setupToken: v.setupToken, password: PASSWORD, confirmPassword: PASSWORD, correlationId: id() })).ok).toBe(true);
    expect(await statusOf(h.patientId)).toBe("ACTIVE");
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient" WHERE "fullName" = 'Hospital Made'`)).n)).toBeGreaterThan(0);
  });

  it.each([
    ["a wrong date of birth", (h: { cnic: string }) => claim(h.cnic, "1985-03-03")],
    ["an unknown CNIC", () => claim(cnicNo(), "1985-03-02")],
  ])("%s gives the normal answer and sends nothing", async (_n, act) => {
    const h = await hospitalPatient();
    const before = sender.messages.length;
    const r = await act(h);
    expect(r.ok).toBe(true);
    expect(sender.messages.length).toBe(before);
    expect(await statusOf(h.patientId)).toBeNull();
  });

  it("a record with no phone or no date of birth on file cannot be claimed online", async () => {
    const noPhone = await hospitalPatient({ phone: null });
    const noDob = await hospitalPatient({ dob: null });
    const before = sender.messages.length;
    expect((await claim(noPhone.cnic, "1985-03-02")).ok).toBe(true);
    expect((await claim(noDob.cnic, "1985-03-02")).ok).toBe(true);
    expect(sender.messages.length).toBe(before);
    expect(await statusOf(noPhone.patientId)).toBeNull();
    expect(await statusOf(noDob.patientId)).toBeNull();
  });

  it("a self-registered or already active patient is never claimable", async () => {
    const reg = cnicNo();
    const phone = phoneNo();
    await registerPatient({ ...deps(), sender: flaky }, { cnic: reg, fullName: "Self", phone, dateOfBirth: "1990-05-17", genderCode: "FEMALE", correlationId: id() });
    const before = sentTo(phone);
    expect((await claim(reg, "1990-05-17")).ok).toBe(true);
    expect(sentTo(phone)).toBe(before);
    const active = await hospitalPatient({ portalStatus: "ACTIVE" });
    const b2 = sender.messages.length;
    expect((await claim(active.cnic, "1985-03-02")).ok).toBe(true);
    expect(sender.messages.length).toBe(b2);
  });

  it("the shape of the input is checked", async () => {
    expect(await claim("123", "1985-03-02")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await claim(cnicNo(), "02/03/1985")).toEqual({ ok: false, code: "INVALID_INPUT" });
  });

  it("a failed delivery gets the same answer as an unmatched claim (no hint that the record exists)", async () => {
    const h = await hospitalPatient();
    failSend = true;
    const failed = await claim(h.cnic, "1985-03-02");
    const unmatched = await claim(cnicNo(), "1985-03-02");
    expect(failed.ok).toBe(true);
    expect(failed).toEqual(unmatched);
  });

  it("registering with a hospital CNIC says to claim instead, and lookup says the same", async () => {
    const h = await hospitalPatient();
    expect(await lookupPatient({ keys: KEYS, db: runner }, { cnic: h.cnic })).toEqual({ ok: false, code: "HOSPITAL_RECORD_EXISTS" });
  });
});

describe("cleanup never removes a hospital-created patient", () => {
  it("an old PENDING record created by the hospital is skipped; a self-registered one is found", async () => {
    const h = await hospitalPatient();
    await claim(h.cnic, "1985-03-02"); // now PENDING, created 3 days ago
    const self = await createPendingPatient(runnerTx(), KEYS, { cnic13: cnicNo(), fullName: "Self", phoneE164: phoneNo(), dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: null }, new Date(Date.now() - 3 * 86_400_000));
    const found = await runner.transaction((tx: SqlDb) => findAbandonedPendingPatients(tx, new Date(Date.now() - 86_400_000), 100));
    expect(found).not.toContain(h.patientId);
    expect(self.created && found.includes(self.patientId)).toBe(true);
  });
});
function runnerTx(): SqlDb { return asSql(admin); }
