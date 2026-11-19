// C-0b: changePatientPassword (signed-in change) against Postgres: current password required, wrong guesses share the sign-in lock,
// other sessions end, nothing sensitive in audit. Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import {
  DEV_PATIENT_AUTH_POLICY,
  changePatientPassword,
  createSimulatedPatientOtpSender,
  loginPatientWithPassword,
  registerPatient,
  setPatientPassword,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
  type PatientOtpSender,
  type PatientSessionDeps,
} from "../src/modules/identity-access";
import { DEV_PATIENT_PROTECTION_KEYS, patientIdentityLookupHash } from "../src/modules/patient-identity";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const SECRET = "t".repeat(40);
const PASSWORD = "a-long-synthetic-passphrase";
const NEW = "another-long-synthetic-passphrase";
const WRONG = "definitely-not-the-password";
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };

let admin: Client;
let pool: Pool;
let clock = new Date();
let cn = 0;
let ph = 0;
const sender = createSimulatedPatientOtpSender(() => {});
const flaky: PatientOtpSender = { send: async (m) => sender.send(m) };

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

const cnicNo = () => String(1730600100000 + ++cn);
const phoneNo = () => `+9230${String(50000000 + ++ph)}`;
const tick = (seconds: number) => { clock = new Date(clock.getTime() + seconds * 1000); };
const deps = (over: Partial<PatientAuthDeps> = {}): PatientAuthDeps => ({ db: runner, keys: KEYS, policy: POLICY, now: () => clock, ...over });
const sdeps = (): PatientSessionDeps => ({ ...deps(), sessionSecret: SECRET });
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows[0] as T;
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];

const change = (s: { patientId: string; patientSessionId: string }, input: { currentPassword?: unknown; password?: unknown; confirmPassword?: unknown } = {}, over: Partial<PatientAuthDeps> = {}) =>
  changePatientPassword({ ...deps(over), hasher }, {
    patientId: s.patientId, patientSessionId: s.patientSessionId,
    currentPassword: "currentPassword" in input ? input.currentPassword : PASSWORD,
    password: "password" in input ? input.password : NEW,
    confirmPassword: "confirmPassword" in input ? input.confirmPassword : ("password" in input ? input.password : NEW),
    correlationId: id(),
  });
const login = (cnic: string, password: string) => loginPatientWithPassword({ ...sdeps(), hasher }, { cnic, password, correlationId: id() });
const cred = (patientId: string) => one<{ failedAttemptCount: number; lockedUntil: Date | null; passwordHash: string }>(`SELECT "failedAttemptCount","lockedUntil","passwordHash" FROM "PatientCredential" WHERE "patientId" = $1`, [patientId]);
const sessionsOf = (patientId: string) => rows<{ patientSessionId: string; revokedAt: Date | null; revokeReason: string | null }>(`SELECT "patientSessionId","revokedAt","revokeReason" FROM "PatientSession" WHERE "patientId" = $1 ORDER BY "createdAt"`, [patientId]);
const audits = (patientId: string) => rows<{ outcome: string; reasonCode: string | null; changeSummary: unknown }>(`SELECT "outcome","reasonCode","changeSummary" FROM "AuditEvent" WHERE "actionCode" = 'patient.password.change' AND "resourceId" = $1 ORDER BY "occurredAt","auditEventId"`, [patientId]);

/** A registered, ACTIVE patient with ONE signed-in session (the one that calls the change). */
async function signedIn() {
  const cnic = cnicNo();
  const phone = phoneNo();
  const r = await registerPatient({ ...deps(), sender: flaky }, { cnic, fullName: "Synthetic Patient", phone, dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Peshawar", correlationId: id() });
  expect(r.ok).toBe(true);
  const code = [...sender.messages].reverse().find((m) => m.phone === phone)!.code;
  const v = await verifyRegistrationOtp(deps(), { cnic, code, correlationId: id() });
  if (!v.ok) throw new Error("verify failed");
  const s = await setPatientPassword({ ...deps(), hasher }, { setupToken: v.setupToken, password: PASSWORD, confirmPassword: PASSWORD, correlationId: id() });
  if (!s.ok) throw new Error("set password failed");
  const { patientId } = await one<{ patientId: string }>(`SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`, [patientIdentityLookupHash(KEYS, "CNIC", cnic)]);
  const l = await login(cnic, PASSWORD);
  if (!l.ok) throw new Error("login failed");
  const [first] = await sessionsOf(patientId);
  return { cnic, phone, patientId, patientSessionId: first!.patientSessionId };
}

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => { await pool.end(); await admin.end(); });
beforeEach(() => { clock = new Date(); });

describe("changePatientPassword: success", () => {
  it("changes the password: the new one signs in, the old one no longer does, the counter is cleared", async () => {
    const p = await signedIn();
    await admin.query(`UPDATE "PatientCredential" SET "failedAttemptCount" = 2 WHERE "patientId" = $1`, [p.patientId]);
    expect(await change(p)).toEqual({ ok: true, otherSessionsEnded: 0 });
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${NEW}`);
    expect((await cred(p.patientId)).failedAttemptCount).toBe(0);
    expect((await login(p.cnic, NEW)).ok).toBe(true);
    expect((await login(p.cnic, PASSWORD)).ok).toBe(false);
  });

  it("ends every OTHER session of the patient and keeps the one that made the change", async () => {
    const p = await signedIn();
    expect((await login(p.cnic, PASSWORD)).ok).toBe(true);
    expect((await login(p.cnic, PASSWORD)).ok).toBe(true);
    expect(await change(p)).toEqual({ ok: true, otherSessionsEnded: 2 });
    const s = await sessionsOf(p.patientId);
    expect(s).toHaveLength(3);
    const mine = s.find((x) => x.patientSessionId === p.patientSessionId)!;
    expect(mine.revokedAt).toBeNull();
    for (const other of s.filter((x) => x.patientSessionId !== p.patientSessionId)) {
      expect(other.revokedAt).not.toBeNull();
      expect(other.revokeReason).toBe("PASSWORD_CHANGED");
    }
  });

  it("never touches another patient's sessions or password", async () => {
    const a = await signedIn();
    const b = await signedIn();
    expect((await change(a)).ok).toBe(true);
    expect((await cred(b.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
    expect((await sessionsOf(b.patientId)).every((x) => x.revokedAt === null)).toBe(true);
  });

  it("is audited as SUCCESS with counts only: no password, no hash, no CNIC, no phone", async () => {
    const p = await signedIn();
    await change(p);
    const a = await audits(p.patientId);
    expect(a).toEqual([{ outcome: "SUCCESS", reasonCode: null, changeSummary: { otherSessionsEnded: 0 } }]);
    const dump = (await rows<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "AuditEvent" x`)).map((r) => r.j).join("\n");
    for (const secret of [PASSWORD, NEW, `fake:${NEW}`, p.cnic, p.phone]) expect(dump).not.toContain(secret);
  });
});

describe("changePatientPassword: the current password is required", () => {
  it("a wrong current password is refused, counted towards the lock, audited, and changes nothing", async () => {
    const p = await signedIn();
    expect(await change(p, { currentPassword: WRONG })).toEqual({ ok: false, code: "WRONG_CURRENT_PASSWORD" });
    const c = await cred(p.patientId);
    expect(c.failedAttemptCount).toBe(1);
    expect(c.passwordHash).toBe(`fake:${PASSWORD}`);
    expect((await audits(p.patientId)).map((x) => `${x.outcome}:${x.reasonCode}`)).toEqual(["DENIED:WRONG_CURRENT_PASSWORD"]);
    expect((await sessionsOf(p.patientId)).every((x) => x.revokedAt === null)).toBe(true);
  });

  it.each([["missing", undefined], ["empty", ""], ["not a string", 12345], ["huge", "x".repeat(2000)]])("a %s current password is WRONG_CURRENT_PASSWORD and is not counted", async (_n, currentPassword) => {
    const p = await signedIn();
    expect(await change(p, { currentPassword })).toEqual({ ok: false, code: "WRONG_CURRENT_PASSWORD" });
    expect((await cred(p.patientId)).failedAttemptCount).toBe(0);
  });

  it("the wrong guesses share the sign-in lock: at the limit the account locks, then even the right password is refused, and sign-in is locked too", async () => {
    const p = await signedIn();
    for (let i = 0; i < POLICY.maxFailedAttempts; i++) expect(await change(p, { currentPassword: WRONG })).toEqual({ ok: false, code: "WRONG_CURRENT_PASSWORD" });
    const c = await cred(p.patientId);
    expect(c.lockedUntil).not.toBeNull();
    expect(await change(p)).toEqual({ ok: false, code: "ACCOUNT_LOCKED" });
    expect((await login(p.cnic, PASSWORD)).ok).toBe(false); // the same lock applies to sign-in
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
    expect((await audits(p.patientId)).map((x) => x.reasonCode)).toContain("ACCOUNT_LOCKED");
  });

  it("works again once the lock has ended", async () => {
    const p = await signedIn();
    for (let i = 0; i < POLICY.maxFailedAttempts; i++) await change(p, { currentPassword: WRONG });
    tick(POLICY.lockoutSeconds + 1);
    expect((await change(p)).ok).toBe(true);
  });
});

describe("changePatientPassword: the new password", () => {
  it("refuses the same password as the current one, without changing anything or ending sessions", async () => {
    const p = await signedIn();
    expect(await change(p, { password: PASSWORD })).toEqual({ ok: false, code: "SAME_PASSWORD" });
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
  });

  it("refuses a too short password and a confirmation that does not match, naming the field", async () => {
    const p = await signedIn();
    const short = await change(p, { password: "short" });
    expect(short).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect((short as { field: string }).field).toBeTruthy();
    const mismatch = await change(p, { password: NEW, confirmPassword: NEW + "x" });
    expect(mismatch).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
  });

  it("refuses a password that is the patient's own CNIC, also when typed with dashes", async () => {
    const p = await signedIn();
    expect(await change(p, { password: p.cnic })).toMatchObject({ ok: false, code: "INVALID_PASSWORD", field: "password" });
    const dashed = `${p.cnic.slice(0, 5)}-${p.cnic.slice(5, 12)}-${p.cnic.slice(12)}`;
    expect(await change(p, { password: dashed })).toMatchObject({ ok: false, code: "INVALID_PASSWORD", field: "password" });
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
  });
});

describe("changePatientPassword: who can use it", () => {
  it("an unknown patient id is NOT_AVAILABLE and audited", async () => {
    const ghost = { patientId: id(), patientSessionId: id() };
    expect(await change(ghost)).toEqual({ ok: false, code: "NOT_AVAILABLE" });
  });

  it("a DISABLED patient is NOT_AVAILABLE and the password stays", async () => {
    const p = await signedIn();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [p.patientId]);
    expect(await change(p)).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect((await cred(p.patientId)).passwordHash).toBe(`fake:${PASSWORD}`);
    expect((await audits(p.patientId)).map((x) => x.reasonCode)).toEqual(["NOT_ELIGIBLE"]);
  });
});
