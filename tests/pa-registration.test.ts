// PA-3 registration commands against Postgres (report 3.1, 3.4, 3.5, 4E, 7, 8): lookup, register, resend, verify OTP, set password.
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
import { DEV_PATIENT_PROTECTION_KEYS, createPendingPatient, patientIdentityLookupHash, protectPatientCnic, protectPatientPhone } from "../src/modules/patient-identity";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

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

/** True when a value (or its hex form) appears anywhere in the rows of the listed tables. */
async function dbContains(secret: string, tables = ["Patient", "PatientIdentity", "PatientOtpVerification", "PatientAuthToken", "PatientCredential", "AuditEvent", "OutboxEvent"]) {
  const hex = Buffer.from(secret).toString("hex");
  for (const t of tables) {
    const dump = (await rows<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "${t}" x`)).map((r) => r.j).join("\n");
    if (dump.includes(secret) || dump.includes(hex)) return true;
  }
  return false;
}

/** Register a fresh patient and return what the tests need to continue the flow. */
async function registered(over: Record<string, unknown> = {}) {
  const input = regInput(over);
  const r = await register(input);
  expect(r.ok).toBe(true);
  const cnic = String(input.cnic).replace(/\D/g, "");
  const phone = String(input.phone);
  return { cnic, phone, input, code: lastMsg(phone)!.code, patientId: (await patientOf(cnic)).patientId };
}
const verified = async () => {
  const p = await registered();
  const v = await verify(p.cnic, p.code);
  if (!v.ok) throw new Error("verify failed");
  return { ...p, token: v.setupToken };
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => { await pool.end(); await admin.end(); });
beforeEach(() => { clock = new Date(); failSend = false; });

describe("manifest", () => {
  it("M01 declares the activation event and depends on M03", () => {
    expect(manifest.publishedEvents).toContain(PATIENT_PORTAL_ACTIVATED);
    expect(manifest.dependsOn).toContain("M03");
  });
});

describe("lookupPatient (POST, rate limited, never reveals existence)", () => {
  it("answers `proceed` for a new CNIC and for a registered one, identically", async () => {
    const p = await registered();
    const keysOnly = { keys: KEYS };
    expect(await lookupPatient(keysOnly, { cnic: p.cnic })).toEqual({ ok: true, proceed: true });
    expect(await lookupPatient(keysOnly, { cnic: cnicNo() })).toEqual({ ok: true, proceed: true });
    expect(await lookupPatient(keysOnly, { cnic: "17301-1234567" })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await lookupPatient(keysOnly, { cnic: "1730A12345671" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
  it("is rate limited per client and per CNIC", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, windowSeconds: 60, lookupPerClient: 2, registerPerClient: 9, registerPerCnic: 9, verifyPerClient: 9, verifyPerCnic: 9, setPasswordPerClient: 9 };
    const d = { keys: KEYS, limiter, limits };
    expect((await lookupPatient(d, { cnic: cnicNo(), clientKey: "ip-1" })).ok).toBe(true);
    expect((await lookupPatient(d, { cnic: cnicNo(), clientKey: "ip-1" })).ok).toBe(true);
    expect(await lookupPatient(d, { cnic: cnicNo(), clientKey: "ip-1" })).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect((await lookupPatient(d, { cnic: cnicNo(), clientKey: "ip-2" })).ok).toBe(true);
    const same = cnicNo();
    await lookupPatient(d, { cnic: same, clientKey: "a" });
    await lookupPatient(d, { cnic: same, clientKey: "b" });
    expect(await lookupPatient(d, { cnic: same, clientKey: "c" })).toEqual({ ok: false, code: "RATE_LIMITED" });
  });
});

describe("registerPatient", () => {
  it("rejects bad input and creates nothing (CNIC with letters, wrong length)", async () => {
    const before = Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n);
    for (const cnic of ["1730A00000001", "123", "173040010000099999"]) {
      const r = await register(regInput({ cnic }));
      expect(r).toEqual({ ok: false, code: "INVALID_INPUT", invalidFields: ["cnic"] });
    }
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n)).toBe(before);
  });

  it("creates a PENDING patient, a self-declared (not verified) CNIC, one hashed OTP and sends the code; no session", async () => {
    const p = await registered();
    const patient = await one<Record<string, unknown>>(`SELECT * FROM "Patient" WHERE "patientId" = $1`, [p.patientId]);
    expect(patient).toMatchObject({ portalStatus: "PENDING", identityStatus: "PENDING", recordStatus: "ACTIVE", fullName: "Synthetic Patient" });
    const ident = await one<Record<string, unknown>>(`SELECT * FROM "PatientIdentity" WHERE "patientId" = $1`, [p.patientId]);
    expect(ident).toMatchObject({ identityType: "CNIC", verificationStatus: "UNAVAILABLE", verificationSource: "SELF_DECLARED", isPrimary: true });
    const otp = await one<Record<string, unknown>>(`SELECT * FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp).toMatchObject({ purpose: "REGISTRATION", attempts: 0, isUsed: false, verifiedAt: null });
    expect((otp.otpHash as Buffer).length).toBe(32);
    expect(p.code).toMatch(/^\d{6}$/);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientSession" WHERE "patientId" = $1`, [p.patientId])).n)).toBe(0);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId])).n)).toBe(0);
  });

  it("OTP appears in the database as plaintext: must not happen; CNIC, phone, address are not stored or audited in clear", async () => {
    const p = await registered();
    expect(await dbContains(p.code, ["PatientOtpVerification", "AuditEvent", "OutboxEvent"])).toBe(false);
    expect(await dbContains(p.cnic)).toBe(false);
    expect(await dbContains(p.phone)).toBe(false);
    expect(await dbContains("House 1, Peshawar")).toBe(false);
    // The stored hash is the purpose-bound keyed hash, and only that.
    const otp = await one<{ patientOtpVerificationId: string; otpHash: Buffer }>(`SELECT "patientOtpVerificationId", "otpHash" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp.otpHash.equals(hashOtp(KEYS, otp.patientOtpVerificationId, "REGISTRATION", p.code))).toBe(true);
    expect(otp.otpHash.equals(createHash("sha256").update(p.code).digest())).toBe(false);
  });

  it("a taken CNIC is rejected with CNIC_ALREADY_REGISTERED, creates nothing and sends nothing, even with another phone (no claim by phone)", async () => {
    const first = await verified();
    expect((await setPw(first.token)).ok).toBe(true); // ACTIVE with a password
    const patients = Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n);
    const otherPhone = phoneNo();
    const fresh = await register(regInput({ cnic: cnicNo() }));
    const again = await register(regInput({ cnic: first.cnic, phone: otherPhone }));
    expect(fresh.ok).toBe(true);
    expect(again).toEqual({ ok: false, code: "CNIC_ALREADY_REGISTERED" });
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n)).toBe(patients + 1); // only the fresh one
    expect(sentTo(otherPhone)).toBe(0);
    expect((await auditReasons("patient.registration.start")).map((a) => a.reasonCode)).toContain("IDENTITY_EXISTS");
    // the original phone on file is untouched
    const stored = await one<{ phoneLookupHash: Buffer }>(`SELECT "phoneLookupHash" FROM "Patient" WHERE "patientId" = $1`, [first.patientId]);
    expect(stored.phoneLookupHash.equals(protectPatientPhone(KEYS, first.phone).phoneLookupHash)).toBe(true);
  });

  it("an unfinished (PENDING) registration is resumed only by the same phone: a new code goes to the phone on file, nothing new is created", async () => {
    const first = await registered();
    const patients = Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n);
    const sentBefore = sentTo(first.phone);
    clock = new Date(clock.getTime() + 120_000); // past the resend cooldown
    const again = await register(regInput({ cnic: first.cnic, phone: first.phone }));
    expect(again.ok).toBe(true);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "Patient"`)).n)).toBe(patients);
    expect(sentTo(first.phone)).toBe(sentBefore + 1);
  });

  it("a second person with the same CNIC but another phone and name is refused while the first registration is unfinished", async () => {
    const first = await registered();
    const otherPhone = phoneNo();
    clock = new Date(clock.getTime() + 120_000);
    const again = await register(regInput({ cnic: first.cnic, phone: otherPhone, fullName: "Someone Else" }));
    expect(again).toEqual({ ok: false, code: "CNIC_ALREADY_REGISTERED" });
    expect(sentTo(otherPhone)).toBe(0);
  });

  it("a hospital-created patient (no portal status) is never touched or messaged by self-registration", async () => {
    const cnic = cnicNo();
    const patientId = id();
    const p = protectPatientCnic(KEYS, cnic);
    await admin.query(`INSERT INTO "Patient"("patientId","fullName","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Hospital Made','PENDING','ACTIVE',NULL,now())`, [patientId]);
    await admin.query(
      `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','MANUAL',now())`,
      [id(), patientId, p.identityNumberEncrypted, p.identityLookupHash]);
    const phone = phoneNo();
    const r = await register(regInput({ cnic, phone }));
    // The person is told to claim the hospital record instead; nothing is sent, nothing is created, the record is untouched.
    expect(r).toEqual({ ok: false, code: "HOSPITAL_RECORD_EXISTS" });
    expect(sentTo(phone)).toBe(0);
    expect((await one<{ portalStatus: string | null }>(`SELECT "portalStatus" FROM "Patient" WHERE "patientId" = $1`, [patientId])).portalStatus).toBeNull();
    // ...and resend / verify do not work for it either
    expect((await resend(cnic)).ok).toBe(true);
    expect(sentTo(phone)).toBe(0);
  });

  it("simultaneous requests for the same CNIC from different phones create exactly one patient: one wins and one code is sent, the rest are told the CNIC is registered", async () => {
    const input = regInput();
    const phones = Array.from({ length: 8 }, () => phoneNo());
    const results = await Promise.all(phones.map((phone) => register({ ...input, phone, correlationId: id() })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual(Array.from({ length: 7 }, () => ({ ok: false, code: "CNIC_ALREADY_REGISTERED" })));
    const cnic = String(input.cnic);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientIdentity" WHERE "identityLookupHash" = $1`, [patientIdentityLookupHash(KEYS, "CNIC", cnic)])).n)).toBe(1);
    expect(phones.reduce((n, p) => n + sentTo(p), 0)).toBe(1);
  });

  it("two patients may share one phone number when their CNICs differ (a code is withheld during the 60 s cooldown, then resend works)", async () => {
    const shared = phoneNo();
    const a = await registered({ phone: shared });
    const bIn = regInput({ phone: shared });
    clock = new Date(clock.getTime() + 10_000);
    // The phone is inside its cooldown, so the code is withheld and the caller is told so (never "sent"); the patient row is kept so Resend works.
    const first = await register(bIn);
    expect(first).toMatchObject({ ok: false, code: "OTP_COOLDOWN" });
    expect((first as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
    const bCnic = String(bIn.cnic);
    expect((await patientOf(bCnic)).portalStatus).toBe("PENDING");
    expect(sentTo(shared)).toBe(1); // only a's code so far: the phone is inside its cooldown
    clock = new Date(clock.getTime() + 61_000);
    await resend(bCnic);
    expect(sentTo(shared)).toBe(2);
    expect((await verify(bCnic, lastMsg(shared)!.code)).ok).toBe(true);
    expect((await verify(a.cnic, a.code)).ok).toBe(true); // a's own code still stands: it is a different patient's OTP
  });

  it("registration itself never creates an authenticated session and returns no token", async () => {
    const r = await register();
    expect(Object.keys(r).sort(compareAsText)).toEqual(["ok", "otpValidSeconds", "resendCooldownSeconds"]);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientSession"`)).n)).toBe(0);
  });

  it("rolls the patient back when a later step fails (patient and OTP commit together)", async () => {
    const input = regInput();
    await expect(register(input, { policy: { ...POLICY, otpValidSeconds: 0 } })).rejects.toThrow(/ck_patient_otp_expiry/);
    expect(await patientOf(String(input.cnic))).toBeUndefined();
  });

  it("a delivery failure is reported as OTP_SEND_FAILED (never as success) and is audited without the code", async () => {
    failSend = true;
    const input = regInput();
    expect(await register(input)).toEqual({ ok: false, code: "OTP_SEND_FAILED" });
    const a = await auditReasons("patient.otp.delivery");
    expect(a.at(-1)).toMatchObject({ outcome: "FAILURE", reasonCode: "DELIVERY_FAILED" });
  });

  it("is rate limited per CNIC and per client, and the limit says nothing about existence", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, windowSeconds: 3600, lookupPerClient: 9, registerPerClient: 2, registerPerCnic: 9, verifyPerClient: 9, verifyPerCnic: 9, setPasswordPerClient: 9 };
    const d = { limiter, limits };
    const reg = (clientKey: string, over = {}) => registerPatient({ ...deps(d), sender: flaky }, { ...regInput(over), clientKey });
    expect((await reg("c1")).ok).toBe(true);
    expect((await reg("c1")).ok).toBe(true);
    expect(await reg("c1")).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect((await reg("c2")).ok).toBe(true);
    expect((await auditReasons("patient.registration.start")).some((a) => a.reasonCode === "RATE_LIMITED")).toBe(true);
  });

  it("audit events are PATIENT-actor events and contain no CNIC, phone, code or token", async () => {
    const p = await registered();
    const actor = await rows<{ actorType: string; actorUserId: string | null }>(`SELECT DISTINCT "actorType","actorUserId" FROM "AuditEvent" WHERE "actionCode" LIKE 'patient.%'`);
    expect(actor).toEqual([{ actorType: "PATIENT", actorUserId: null }]);
    expect(await dbContains(p.code, ["AuditEvent", "OutboxEvent"])).toBe(false);
  });
});

describe("resendRegistrationOtp", () => {
  it("a failed delivery gets the same answer as an unknown CNIC (a delivery error must not reveal a pending registration)", async () => {
    const p = await registered();
    clock = new Date(clock.getTime() + 61_000);
    failSend = true;
    const failed = await resend(p.cnic);
    const unknown = await resend(cnicNo());
    expect(failed.ok).toBe(true);
    expect(failed).toEqual(unknown);
  });
  it("holds the 60 s cooldown and the 3-per-hour limit in the database, sends only to the phone on file, and spends the older code", async () => {
    const p = await registered();
    expect(sentTo(p.phone)).toBe(1);
    clock = new Date(clock.getTime() + 30_000);
    expect((await resend(p.cnic)).ok).toBe(true);
    expect(sentTo(p.phone)).toBe(1); // inside the cooldown: nothing sent (same answer)
    clock = new Date(clock.getTime() + 31_000);
    await resend(p.cnic);
    expect(sentTo(p.phone)).toBe(2);
    const second = lastMsg(p.phone)!.code;
    clock = new Date(clock.getTime() + 61_000);
    await resend(p.cnic);
    expect(sentTo(p.phone)).toBe(3);
    clock = new Date(clock.getTime() + 61_000);
    await resend(p.cnic);
    expect(sentTo(p.phone)).toBe(3); // 4th inside one hour: withheld
    expect((await auditReasons("patient.otp.resend")).map((a) => a.reasonCode)).toEqual(expect.arrayContaining(["COOLDOWN", "HOURLY_LIMIT"]));
    // the previous code was invalidated when the replacement was issued
    expect((await verify(p.cnic, p.code)).ok).toBe(false);
    expect((await verify(p.cnic, second)).ok).toBe(false);
    expect((await verify(p.cnic, lastMsg(p.phone)!.code)).ok).toBe(true);
  });

  it("gives the same answer for an unknown CNIC and for a CNIC that is already ACTIVE, and sends nothing", async () => {
    const known = await verified();
    await setPw(known.token);
    const before = sender.messages.length;
    const a = await resend(cnicNo());
    const b = await resend(known.cnic);
    expect(a).toEqual(b);
    expect(a.ok).toBe(true);
    expect(sender.messages.length).toBe(before);
  });

  it("the limiter's uniform cooldown answers RATE_LIMITED for any CNIC, existing or not", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const p = await registered();
    const unknown = cnicNo();
    expect((await resend(unknown, { limiter })).ok).toBe(true);
    expect(await resend(unknown, { limiter })).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect((await resend(p.cnic, { limiter })).ok).toBe(true);
    expect(await resend(p.cnic, { limiter })).toEqual({ ok: false, code: "RATE_LIMITED" });
  });
});

describe("verifyRegistrationOtp", () => {
  it("accepts the right code once, spends the OTP and returns a setup token that is stored only as a hash", async () => {
    const p = await registered();
    const v = await verify(p.cnic, p.code);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.setupToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(v.expiresAt.getTime()).toBe(clock.getTime() + POLICY.setupTokenValidSeconds * 1000);
    const otp = await one<{ isUsed: boolean; verifiedAt: Date | null }>(`SELECT "isUsed","verifiedAt" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp.isUsed).toBe(true);
    expect(otp.verifiedAt).not.toBeNull();
    const tok = await one<{ tokenHash: Buffer; purpose: string; usedAt: Date | null }>(`SELECT "tokenHash","purpose","usedAt" FROM "PatientAuthToken" WHERE "patientId" = $1`, [p.patientId]);
    expect(tok).toMatchObject({ purpose: "SETUP_PASSWORD", usedAt: null });
    expect(tok.tokenHash.equals(createHash("sha256").update(v.setupToken).digest())).toBe(true);
    expect(await dbContains(v.setupToken, ["PatientAuthToken", "AuditEvent", "OutboxEvent"])).toBe(false);
    expect((await one<{ portalStatus: string }>(`SELECT "portalStatus" FROM "Patient" WHERE "patientId" = $1`, [p.patientId])).portalStatus).toBe("PENDING"); // OTP is not identity proof
  });

  it("an OTP reused after successful verification is rejected", async () => {
    const p = await registered();
    expect((await verify(p.cnic, p.code)).ok).toBe(true);
    expect(await verify(p.cnic, p.code)).toEqual({ ok: false, code: "VERIFICATION_FAILED" });
    expect((await auditReasons("patient.otp.verify")).at(-1)?.reasonCode).toBe("USED");
  });

  it("an OTP exceeding the maximum attempts is invalidated, even the right code afterwards", async () => {
    const p = await registered();
    const bad = wrongCode(p.code);
    expect((await verify(p.cnic, bad)).ok).toBe(false);
    expect((await verify(p.cnic, bad)).ok).toBe(false);
    expect((await verify(p.cnic, bad)).ok).toBe(false); // third wrong try
    const otp = await one<{ attempts: number; isUsed: boolean; verifiedAt: Date | null }>(`SELECT "attempts","isUsed","verifiedAt" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp).toMatchObject({ attempts: 3, isUsed: true, verifiedAt: null });
    expect(await verify(p.cnic, p.code)).toEqual({ ok: false, code: "VERIFICATION_FAILED" });
    const reasons = (await auditReasons("patient.otp.verify")).map((a) => a.reasonCode);
    expect(reasons.slice(-4)).toEqual(["BAD_CODE", "BAD_CODE", "OTP_INVALIDATED", "USED"]);
    expect((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientAuthToken" WHERE "patientId" = $1`, [p.patientId])).n).toBe("0");
  });

  it("an OTP from another purpose is rejected (a LOGIN code, and a REGISTRATION row whose hash was made for LOGIN)", async () => {
    const p = await registered();
    // a newer LOGIN OTP for the same patient and a known code
    const loginOtp = id();
    await admin.query(
      `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","expiresAt","createdAt") VALUES ($1,$2,$3,$4,$5,'LOGIN',$6,$7)`,
      [loginOtp, p.patientId, Buffer.alloc(40), Buffer.alloc(32), hashOtp(KEYS, loginOtp, "LOGIN", "123456"), new Date(clock.getTime() + 300_000), new Date(clock.getTime() + 1000)]);
    expect((await verify(p.cnic, "123456")).ok).toBe(false);
    // a registration row carrying a hash computed for the LOGIN purpose cannot verify
    const row = await one<{ patientOtpVerificationId: string }>(`SELECT "patientOtpVerificationId" FROM "PatientOtpVerification" WHERE "patientId" = $1 AND "purpose" = 'REGISTRATION'`, [p.patientId]);
    await admin.query(`UPDATE "PatientOtpVerification" SET "otpHash" = $2 WHERE "patientOtpVerificationId" = $1`, [row.patientOtpVerificationId, hashOtp(KEYS, row.patientOtpVerificationId, "LOGIN", p.code)]);
    expect((await verify(p.cnic, p.code)).ok).toBe(false);
  });

  it("an expired OTP is rejected", async () => {
    const p = await registered();
    clock = new Date(clock.getTime() + POLICY.otpValidSeconds * 1000);
    expect((await verify(p.cnic, p.code)).ok).toBe(false);
    expect((await auditReasons("patient.otp.verify")).at(-1)?.reasonCode).toBe("EXPIRED");
  });

  it("every failure is one answer: unknown CNIC, active patient, malformed code give the same shape (or a pure input error)", async () => {
    const done = await verified();
    await setPw(done.token);
    const fail = { ok: false, code: "VERIFICATION_FAILED" };
    expect(await verify(cnicNo(), "123456")).toEqual(fail);
    expect(await verify(done.cnic, done.code)).toEqual(fail);
    expect(await verify(done.cnic, "12345")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await verify("bad", "123456")).toEqual({ ok: false, code: "INVALID_INPUT" });
  });

  it("simultaneous wrong guesses are counted one after the other (cannot beat the attempt limit)", async () => {
    const p = await registered();
    const bad = wrongCode(p.code);
    await Promise.all([1, 2, 3, 4, 5].map(() => verify(p.cnic, bad)));
    const otp = await one<{ attempts: number }>(`SELECT "attempts" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp.attempts).toBe(3);
  });

  it("is rate limited by CNIC regardless of existence", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, windowSeconds: 3600, lookupPerClient: 9, registerPerClient: 9, registerPerCnic: 9, verifyPerClient: 9, verifyPerCnic: 2, setPasswordPerClient: 9 };
    const unknown = cnicNo();
    expect((await verify(unknown, "123456", { limiter, limits })).ok).toBe(false);
    expect((await verify(unknown, "123456", { limiter, limits })).ok).toBe(false);
    expect(await verify(unknown, "123456", { limiter, limits })).toEqual({ ok: false, code: "RATE_LIMITED" });
  });
});

describe("setPatientPassword", () => {
  it("password setup without a setup token is rejected (nothing, garbage, a patient id, a front-end flag)", async () => {
    const p = await registered();
    for (const t of [undefined, null, "", "verified=true", p.patientId, "x".repeat(43), { verified: true }]) {
      const r = await setPw(t);
      expect(r.ok, String(t)).toBe(false);
    }
    expect((await patientOf(p.cnic)).portalStatus).toBe("PENDING");
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId])).n)).toBe(0);
  });

  it("an expired setup token is rejected", async () => {
    const p = await verified();
    clock = new Date(clock.getTime() + POLICY.setupTokenValidSeconds * 1000);
    expect(await setPw(p.token)).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect((await auditReasons("patient.password.set")).at(-1)?.reasonCode).toBe("TOKEN_EXPIRED");
    expect((await patientOf(p.cnic)).portalStatus).toBe("PENDING");
  });

  it("success: Argon2-style hash stored, patient ACTIVE, token spent, outbox event with the patient id only, and NO session", async () => {
    const p = await verified();
    expect(await setPw(p.token)).toEqual({ ok: true });
    expect((await patientOf(p.cnic)).portalStatus).toBe("ACTIVE");
    const cred = await one<{ passwordHash: string; hashAlgorithm: string; failedAttemptCount: number }>(`SELECT * FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId]);
    expect(cred).toMatchObject({ passwordHash: `fake:${PASSWORD}`, hashAlgorithm: "ARGON2ID_V1", failedAttemptCount: 0 });
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientSession"`)).n)).toBe(0);
    const ob = await rows<{ eventType: string; payload: unknown }>(`SELECT "eventType","payload" FROM "OutboxEvent" WHERE "aggregateId" = $1`, [p.patientId]);
    expect(ob).toEqual([{ eventType: PATIENT_PORTAL_ACTIVATED, payload: { patientId: p.patientId } }]);
    expect(await dbContains(PASSWORD, ["AuditEvent", "OutboxEvent"])).toBe(false);
    expect(await dbContains(p.token, ["AuditEvent", "OutboxEvent", "PatientAuthToken"])).toBe(false);
  });

  it("a setup token works once", async () => {
    const p = await verified();
    expect((await setPw(p.token)).ok).toBe(true);
    expect(await setPw(p.token)).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect((await auditReasons("patient.password.set")).at(-1)?.reasonCode).toBe("TOKEN_USED");
  });

  it("a weak or mismatched password is refused WITHOUT using up the token, so the patient can retry", async () => {
    const p = await verified();
    expect(await setPw(p.token, "short", "short")).toMatchObject({ ok: false, code: "INVALID_PASSWORD", field: "password" });
    expect(await setPw(p.token, PASSWORD, "something-else-entirely")).toMatchObject({ ok: false, code: "INVALID_PASSWORD", field: "confirmPassword" });
    expect(await setPw(p.token, p.cnic, p.cnic)).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect(await setPw(p.token, `${p.cnic.slice(0, 5)}-${p.cnic.slice(5)}`.replace("-", ""), p.cnic)).toMatchObject({ ok: false });
    expect((await setPw(p.token)).ok).toBe(true);
  });

  it("a RESET_PASSWORD token cannot set up an account, and an unknown well-formed token fails like any other", async () => {
    const p = await registered();
    const v = await verify(p.cnic, p.code);
    if (!v.ok) throw new Error("verify");
    const { token, hash } = generateOpaqueToken();
    const otpId = (await one<{ patientOtpVerificationId: string }>(`SELECT "patientOtpVerificationId" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId])).patientOtpVerificationId;
    await admin.query(`INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientOtpVerificationId","purpose","tokenHash","expiresAt","createdAt") VALUES ($1,$2,$3,'RESET_PASSWORD',$4,$5,$6)`,
      [id(), p.patientId, otpId, hash, new Date(clock.getTime() + 600_000), clock]);
    expect(await setPw(token)).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect((await auditReasons("patient.password.set")).at(-1)?.reasonCode).toBe("TOKEN_WRONG_PURPOSE");
    expect(await setPw(generateOpaqueToken().token)).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect((await patientOf(p.cnic)).portalStatus).toBe("PENDING");
  });

  it("a newer setup token replaces the older one", async () => {
    const p = await registered();
    const v1 = await verify(p.cnic, p.code);
    clock = new Date(clock.getTime() + 61_000);
    await resend(p.cnic);
    const v2 = await verify(p.cnic, lastMsg(p.phone)!.code);
    if (!v1.ok || !v2.ok) throw new Error("verify");
    expect(await setPw(v1.setupToken)).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect((await setPw(v2.setupToken)).ok).toBe(true);
  });

  it("two simultaneous uses of one token create exactly one credential", async () => {
    const p = await verified();
    const r = await Promise.all([setPw(p.token), setPw(p.token), setPw(p.token)]);
    expect(r.filter((x) => x.ok).length).toBe(1);
    expect(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId])).n)).toBe(1);
  });

  it("a real Argon2id hash is stored when the real hasher is used", async () => {
    const p = await verified();
    expect((await setPatientPassword({ ...deps(), hasher: createArgon2Hasher() }, { setupToken: p.token, password: PASSWORD, confirmPassword: PASSWORD, correlationId: id() })).ok).toBe(true);
    const cred = await one<{ passwordHash: string }>(`SELECT "passwordHash" FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId]);
    expect(cred.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await createArgon2Hasher().verify(cred.passwordHash, PASSWORD)).toBe(true);
  });

  it("is rate limited per client", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, windowSeconds: 3600, lookupPerClient: 9, registerPerClient: 9, registerPerCnic: 9, verifyPerClient: 9, verifyPerCnic: 9, setPasswordPerClient: 2 };
    const call = () => setPatientPassword({ ...deps({ limiter, limits }), hasher }, { setupToken: generateOpaqueToken().token, password: PASSWORD, confirmPassword: PASSWORD, clientKey: "ip", correlationId: id() });
    expect((await call()).ok).toBe(false);
    expect((await call()).ok).toBe(false);
    expect(await call()).toEqual({ ok: false, code: "RATE_LIMITED" });
  });
});

describe("createPendingPatient (M03 write path) and the end to end flow", () => {
  it("the same CNIC cannot be created twice even called directly (UNIQUE hash is the backstop)", async () => {
    const cnic = cnicNo();
    const value = { cnic13: cnic, fullName: "Direct Patient", phoneE164: phoneNo(), dateOfBirth: null, genderCode: null, address: null };
    const a = await runner.transaction((tx) => createPendingPatient(tx, KEYS, value, clock));
    const b = await runner.transaction((tx) => createPendingPatient(tx, KEYS, value, clock));
    expect(a.created).toBe(true);
    expect(b).toEqual({ created: false });
  });

  it("register -> OTP -> setup token -> password -> ACTIVE, with no CNIC, phone, code, token or password anywhere in audit or outbox", async () => {
    const p = await registered();
    const v = await verify(p.cnic, p.code);
    if (!v.ok) throw new Error("verify");
    expect((await setPw(v.setupToken)).ok).toBe(true);
    expect((await patientOf(p.cnic)).portalStatus).toBe("ACTIVE");
    for (const s of [p.cnic, p.phone, p.code, v.setupToken, PASSWORD, "House 1, Peshawar"]) expect(await dbContains(s, ["AuditEvent", "OutboxEvent"]), s).toBe(false);
    const actions = (await rows<{ actionCode: string }>(`SELECT DISTINCT "actionCode" FROM "AuditEvent" WHERE "resourceId" = $1 ORDER BY 1`, [p.patientId])).map((r) => r.actionCode);
    expect(actions).toEqual(["patient.otp.verify", "patient.password.set", "patient.registration.start"]);
  });
});
