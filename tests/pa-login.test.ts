// PA-4 patient login and sessions against Postgres (report 3.7, 4D, 5, 7, 8; D-51, D-52): password login with lockout, OTP login, refresh rotation,
// logout, getCurrentPatient. Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import {
  DEV_PATIENT_AUTH_POLICY,
  DEV_PATIENT_REQUEST_LIMITS,
  PATIENT_SESSION_REVOKED,
  createSimulatedPatientOtpSender,
  getCurrentPatient,
  hashOtp,
  issuePatientAccessToken,
  loginPatientWithPassword,
  logoutPatient,
  manifest,
  refreshPatientSession,
  registerPatient,
  requestPatientLoginOtp,
  setPatientPassword,
  verifyPatientLoginOtp,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
  type PatientOtpMessage,
  type PatientOtpSender,
  type PatientSessionDeps,
} from "../src/modules/identity-access";
import { DEV_PATIENT_PROTECTION_KEYS, patientIdentityLookupHash, protectPatientCnic, protectPatientPhone } from "../src/modules/patient-identity";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const SECRET = "t".repeat(40);
const PASSWORD = "a-long-synthetic-passphrase";
const WRONG = "definitely-not-the-password";

let verifyCalls = 0;
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => { verifyCalls++; return h === `fake:${p}`; } };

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

const cnicNo = () => String(1730500100000 + ++cn);
const phoneNo = () => `+9230${String(20000000 + ++ph)}`;
const tick = (seconds: number) => { clock = new Date(clock.getTime() + seconds * 1000); };
const deps = (over: Partial<PatientAuthDeps> = {}): PatientAuthDeps => ({ db: runner, keys: KEYS, policy: POLICY, now: () => clock, ...over });
const sdeps = (over: Partial<PatientAuthDeps> = {}): PatientSessionDeps => ({ ...deps(over), sessionSecret: SECRET });

const login = (cnic: unknown, password: unknown, over: Partial<PatientAuthDeps> = {}, clientKey?: string) =>
  loginPatientWithPassword({ ...sdeps(over), hasher }, { cnic, password, clientKey, correlationId: id() });
const reqOtp = (cnic: unknown, over: Partial<PatientAuthDeps> = {}) => requestPatientLoginOtp({ ...deps(over), sender: flaky }, { cnic, correlationId: id() });
const verifyOtp = (cnic: unknown, code: unknown, over: Partial<PatientAuthDeps> = {}) => verifyPatientLoginOtp(sdeps(over), { cnic, code, correlationId: id() });
const refresh = (refreshToken: unknown, over: Partial<PatientAuthDeps> = {}) => refreshPatientSession(sdeps(over), { refreshToken, correlationId: id() });
const logout = (input: { accessToken?: unknown; refreshToken?: unknown }) => logoutPatient(sdeps(), { ...input, correlationId: id() });
const me = (accessToken: unknown, over: Partial<PatientAuthDeps> = {}) => getCurrentPatient(sdeps(over), { accessToken });

const lastMsg = (phone: string): PatientOtpMessage | undefined => [...sender.messages].reverse().find((m) => m.phone === phone);
const sentTo = (phone: string) => sender.messages.filter((m) => m.phone === phone).length;
const wrongCode = (code: string) => (code === "000000" ? "000001" : "000000");
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows[0] as T;
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];
const cred = (patientId: string) => one<{ failedAttemptCount: number; lockedUntil: Date | null; lastLoginAt: Date | null }>(`SELECT "failedAttemptCount","lockedUntil","lastLoginAt" FROM "PatientCredential" WHERE "patientId" = $1`, [patientId]);
const sessionsOf = (patientId: string) => rows<{ patientSessionId: string; authMethod: string; revokedAt: Date | null; revokeReason: string | null; expiresAt: Date }>(`SELECT * FROM "PatientSession" WHERE "patientId" = $1 ORDER BY "createdAt"`, [patientId]);
const auditReasons = (action: string, patientId?: string) =>
  rows<{ reasonCode: string | null; outcome: string }>(`SELECT "reasonCode","outcome" FROM "AuditEvent" WHERE "actionCode" = $1 ${patientId ? `AND "resourceId" = '${patientId}'` : ""} ORDER BY "occurredAt","auditEventId"`, [action]).then((r) => r.map((x) => `${x.outcome}:${x.reasonCode ?? ""}`));

const ALL_TABLES = ["Patient", "PatientIdentity", "PatientOtpVerification", "PatientAuthToken", "PatientCredential", "PatientSession", "PatientRefreshToken", "AuditEvent", "OutboxEvent"];
/** True when a value (or its hex form) appears anywhere in the rows of the listed tables. */
async function dbContains(secret: string, tables = ALL_TABLES) {
  const hex = Buffer.from(secret).toString("hex");
  for (const t of tables) {
    const dump = (await rows<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "${t}" x`)).map((r) => r.j).join("\n");
    if (dump.includes(secret) || dump.includes(hex)) return true;
  }
  return false;
}

async function pending() {
  const cnic = cnicNo();
  const phone = phoneNo();
  const r = await registerPatient({ ...deps(), sender: flaky }, { cnic, fullName: "Synthetic Patient", phone, dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Peshawar", correlationId: id() });
  expect(r.ok).toBe(true);
  const p = await one<{ patientId: string }>(`SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`, [patientIdentityLookupHash(KEYS, "CNIC", cnic)]);
  return { cnic, phone, patientId: p.patientId, code: lastMsg(phone)!.code };
}
/** A patient who finished registration (ACTIVE, one credential). The 60 s OTP cooldown is waited out so login OTPs can be requested at once. */
async function active() {
  const p = await pending();
  const v = await verifyRegistrationOtp(deps(), { cnic: p.cnic, code: p.code, correlationId: id() });
  if (!v.ok) throw new Error("verify failed");
  const s = await setPatientPassword({ ...deps(), hasher }, { setupToken: v.setupToken, password: PASSWORD, confirmPassword: PASSWORD, correlationId: id() });
  if (!s.ok) throw new Error("set password failed");
  tick(61);
  return { ...p, password: PASSWORD };
}
/** A record created by hospital staff: no portal registration at all (portalStatus NULL, no credential). */
async function hospitalCreated() {
  const cnic = cnicNo();
  const phone = phoneNo();
  const patientId = id();
  const c = protectPatientCnic(KEYS, cnic);
  const p = protectPatientPhone(KEYS, phone);
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneEncrypted","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Walk In',$2,$3,'PENDING','ACTIVE',NULL,now())`, [patientId, p.phoneEncrypted, p.phoneLookupHash]);
  await admin.query(`INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','MANUAL',now())`, [id(), patientId, c.identityNumberEncrypted, c.identityLookupHash]);
  return { cnic, phone, patientId };
}
const signedIn = async (over: Partial<PatientAuthDeps> = {}) => {
  const p = await active();
  const r = await login(p.cnic, p.password, over);
  if (!r.ok) throw new Error("login failed");
  return { ...p, ...r };
};
const FAILED = { ok: false, code: "AUTHENTICATION_FAILED" };

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 12 });
});
afterAll(async () => { await pool.end(); await admin.end(); });
beforeEach(() => { clock = new Date(); verifyCalls = 0; });

describe("manifest", () => {
  it("M01 declares patient.session.revoked", () => expect(manifest.publishedEvents).toContain(PATIENT_SESSION_REVOKED));
});

describe("loginPatientWithPassword: who may sign in (report 3.6, 3.7)", () => {
  it("an ACTIVE patient signs in: session (PASSWORD), refresh token, counter cleared, lastLoginAt set", async () => {
    const p = await active();
    await admin.query(`UPDATE "PatientCredential" SET "failedAttemptCount" = 3 WHERE "patientId" = $1`, [p.patientId]);
    const r = await login(p.cnic, p.password);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const c = await cred(p.patientId);
    expect(c.failedAttemptCount).toBe(0);
    expect(c.lockedUntil).toBeNull();
    expect(c.lastLoginAt).not.toBeNull();
    const [s] = await sessionsOf(p.patientId);
    expect(s!.authMethod).toBe("PASSWORD");
    expect(s!.revokedAt).toBeNull();
    expect(new Date(s!.expiresAt).getTime()).toBe(clock.getTime() + POLICY.sessionMaxSeconds * 1000);
    expect(r.patientSessionId).toBe(s!.patientSessionId);
    expect((await me(r.accessToken)).ok).toBe(true);
  });
  it("a PENDING patient (registered, no password yet) is rejected", async () => {
    const p = await pending();
    expect(await login(p.cnic, PASSWORD)).toEqual(FAILED);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    expect(await auditReasons("patient.login", p.patientId)).toContain("DENIED:PORTAL_PENDING");
  });
  it("a DISABLED patient is rejected, even with the right password", async () => {
    const p = await active();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [p.patientId]);
    expect(await login(p.cnic, p.password)).toEqual(FAILED);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    expect(await auditReasons("patient.login", p.patientId)).toContain("DENIED:PORTAL_DISABLED");
  });
  it("a hospital-created record (portalStatus NULL, never registered) is rejected", async () => {
    const h = await hospitalCreated();
    expect(await login(h.cnic, PASSWORD)).toEqual(FAILED);
    expect(await sessionsOf(h.patientId)).toHaveLength(0);
    expect(await auditReasons("patient.login", h.patientId)).toContain("DENIED:PORTAL_NONE");
  });
  it("shape errors are INVALID_INPUT and touch nothing", async () => {
    for (const [c, p] of [["1730A00000001", PASSWORD], ["12345", PASSWORD], [cnicNo(), ""], [cnicNo(), 12345], [cnicNo(), "x".repeat(1025)], [null, PASSWORD]] as const)
      expect(await login(c, p)).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("loginPatientWithPassword: one generic answer, decoy verification (report 3.7)", () => {
  it("unknown CNIC, wrong password, pending, disabled, never-registered and locked all answer exactly the same", async () => {
    const a = await active();
    const dis = await active();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [dis.patientId]);
    const lockedP = await active();
    await admin.query(`UPDATE "PatientCredential" SET "lockedUntil" = $2 WHERE "patientId" = $1`, [lockedP.patientId, new Date(clock.getTime() + 600_000)]);
    const answers = [
      await login(cnicNo(), PASSWORD), await login(a.cnic, WRONG), await login((await pending()).cnic, PASSWORD), await login(dis.cnic, PASSWORD),
      await login((await hospitalCreated()).cnic, PASSWORD), await login(lockedP.cnic, lockedP.password),
    ];
    for (const r of answers) expect(r).toEqual(FAILED);
  });
  it("every failure path spends one hash verification, so timing does not reveal which CNICs exist", async () => {
    const a = await active();
    const dis = await active();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [dis.patientId]);
    const h = await hospitalCreated();
    const pend = await pending();
    const lockedP = await active();
    await admin.query(`UPDATE "PatientCredential" SET "lockedUntil" = $2 WHERE "patientId" = $1`, [lockedP.patientId, new Date(clock.getTime() + 600_000)]);
    for (const [c, pw] of [[cnicNo(), PASSWORD], [a.cnic, WRONG], [dis.cnic, PASSWORD], [h.cnic, PASSWORD], [pend.cnic, PASSWORD], [lockedP.cnic, lockedP.password]] as const) {
      verifyCalls = 0;
      expect((await login(c, pw)).ok).toBe(false);
      expect(verifyCalls).toBe(1);
    }
  });
});

describe("loginPatientWithPassword: lockout (report 3.7: 5 failures, 15 minutes)", () => {
  it("each wrong password counts; the 5th locks for 15 minutes", async () => {
    const p = await active();
    for (let i = 1; i <= 4; i++) {
      expect(await login(p.cnic, WRONG)).toEqual(FAILED);
      expect((await cred(p.patientId)).failedAttemptCount).toBe(i);
    }
    expect(await login(p.cnic, WRONG)).toEqual(FAILED);
    const c = await cred(p.patientId);
    expect(new Date(c.lockedUntil!).getTime()).toBe(clock.getTime() + 900_000);
    expect(await auditReasons("patient.account.lock", p.patientId)).toEqual(["SUCCESS:"]);
  });
  it("a locked account rejects even the right password, and the rejection changes nothing", async () => {
    const p = await active();
    for (let i = 0; i < 5; i++) await login(p.cnic, WRONG);
    const before = await cred(p.patientId);
    expect(await login(p.cnic, p.password)).toEqual(FAILED);
    expect(await login(p.cnic, WRONG)).toEqual(FAILED);
    expect(await cred(p.patientId)).toEqual(before);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    expect(await auditReasons("patient.login", p.patientId)).toContain("DENIED:ACCOUNT_LOCKED");
  });
  it("the lock ends by itself after 15 minutes; success then clears everything", async () => {
    const p = await active();
    for (let i = 0; i < 5; i++) await login(p.cnic, WRONG);
    tick(899);
    expect(await login(p.cnic, p.password)).toEqual(FAILED);
    tick(2);
    const r = await login(p.cnic, p.password);
    expect(r.ok).toBe(true);
    const c = await cred(p.patientId);
    expect(c.failedAttemptCount).toBe(0);
    expect(c.lockedUntil).toBeNull();
  });
  it("a success in the middle resets the count (failures are consecutive)", async () => {
    const p = await active();
    for (let i = 0; i < 4; i++) await login(p.cnic, WRONG);
    expect((await login(p.cnic, p.password)).ok).toBe(true);
    expect((await cred(p.patientId)).failedAttemptCount).toBe(0);
    for (let i = 0; i < 4; i++) await login(p.cnic, WRONG);
    expect((await login(p.cnic, p.password)).ok).toBe(true);
  });
  it("after a lock has expired, one more wrong password starts a fresh count instead of re-locking", async () => {
    const p = await active();
    for (let i = 0; i < 5; i++) await login(p.cnic, WRONG);
    tick(901);
    expect(await login(p.cnic, WRONG)).toEqual(FAILED);
    const c = await cred(p.patientId);
    expect(c.failedAttemptCount).toBe(1);
    expect(c.lockedUntil).toBeNull();
  });
  it("simultaneous wrong guesses are all counted (no lost updates)", async () => {
    const p = await active();
    const policy = { ...POLICY, maxFailedAttempts: 20 };
    await Promise.all(Array.from({ length: 8 }, () => login(p.cnic, WRONG, { policy })));
    expect((await cred(p.patientId)).failedAttemptCount).toBe(8);
  });
  it("simultaneous guesses cannot slip past the lock: exactly 5 are counted, the rest see the lock", async () => {
    const p = await active();
    const results = await Promise.all(Array.from({ length: 9 }, () => login(p.cnic, WRONG)));
    for (const r of results) expect(r).toEqual(FAILED);
    const reasons = await auditReasons("patient.login", p.patientId);
    expect(reasons.filter((r) => r === "DENIED:WRONG_PASSWORD")).toHaveLength(5);
    expect(reasons.filter((r) => r === "DENIED:ACCOUNT_LOCKED")).toHaveLength(4);
    expect((await cred(p.patientId)).lockedUntil).not.toBeNull();
  });
});

describe("loginPatientWithPassword: throttles run BEFORE the counter (D-51)", () => {
  it("per client address: the answer is the same for an unknown CNIC and a real one, and counts nothing", async () => {
    const p = await active();
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, loginPerClient: 2, windowSeconds: 600 };
    const o = { limiter, limits };
    expect((await login(p.cnic, WRONG, o, "ip-1")).ok).toBe(false);
    expect((await login(cnicNo(), WRONG, o, "ip-1")).ok).toBe(false);
    for (const c of [p.cnic, cnicNo()]) expect(await login(c, WRONG, o, "ip-1")).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect((await cred(p.patientId)).failedAttemptCount).toBe(1);
    expect((await login(p.cnic, p.password, o, "ip-2")).ok).toBe(true);
  });
  it("per CNIC hash: many clients cannot hammer one account, and an unknown CNIC is throttled identically", async () => {
    const p = await active();
    const ghost = cnicNo();
    const limiter = createMemoryRateLimiter(() => clock);
    const limits = { ...DEV_PATIENT_REQUEST_LIMITS, loginPerCnic: 2, windowSeconds: 600 };
    const o = { limiter, limits };
    for (const c of [p.cnic, ghost]) {
      await login(c, WRONG, o, "a");
      await login(c, WRONG, o, "b");
      expect(await login(c, WRONG, o, "c")).toEqual({ ok: false, code: "RATE_LIMITED" });
    }
    expect((await cred(p.patientId)).failedAttemptCount).toBe(2); // the throttled third attempt never reached the counter
    expect(await auditReasons("patient.login")).toContain("DENIED:RATE_LIMITED");
  });
  it("throttled attempts never lock the account (an attacker cannot lock someone out through the throttle)", async () => {
    const p = await active();
    const limiter = createMemoryRateLimiter(() => clock);
    const o = { limiter, limits: { ...DEV_PATIENT_REQUEST_LIMITS, loginPerCnic: 3, windowSeconds: 600 } };
    for (let i = 0; i < 20; i++) await login(p.cnic, WRONG, o, `c${i}`);
    const c = await cred(p.patientId);
    expect(c.failedAttemptCount).toBe(3);
    expect(c.lockedUntil).toBeNull();
  });
});

describe("OTP login (report 3.7 option 2)", () => {
  it("the code goes only to the phone on file; verifying it creates an OTP session and spends the code", async () => {
    const p = await active();
    const other = await active();
    const before = sentTo(other.phone);
    const r = await reqOtp(p.cnic);
    expect(r.ok).toBe(true);
    const m = lastMsg(p.phone)!;
    expect(m.purpose).toBe("LOGIN");
    expect(sentTo(other.phone)).toBe(before);
    const v = await verifyOtp(p.cnic, m.code);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const [s] = await sessionsOf(p.patientId);
    expect(s!.authMethod).toBe("OTP");
    expect((await me(v.accessToken)).ok).toBe(true);
    const o = await one<{ isUsed: boolean; verifiedAt: Date | null }>(`SELECT "isUsed","verifiedAt" FROM "PatientOtpVerification" WHERE "patientId" = $1 AND "purpose" = 'LOGIN'`, [p.patientId]);
    expect(o.isUsed).toBe(true);
    expect(o.verifiedAt).not.toBeNull();
    expect((await cred(p.patientId)).lastLoginAt).not.toBeNull();
  });
  it("a failing SMS provider gets the same answer as an unknown CNIC (a delivery error must not reveal an account)", async () => {
    const p = await active();
    const broken: PatientOtpSender = { send: async () => { throw new Error("provider down"); } };
    const failed = await requestPatientLoginOtp({ ...deps(), sender: broken }, { cnic: p.cnic, correlationId: id() });
    const unknown = await reqOtp(cnicNo());
    expect(failed.ok).toBe(true);
    expect(failed).toEqual(unknown);
    expect(await auditReasons("patient.otp.delivery", p.patientId)).toEqual(["FAILURE:DELIVERY_FAILED"]);
  });

  it("the request answers identically for unknown, pending, disabled and never-registered CNICs and sends nothing to them", async () => {
    const a = await active();
    const pend = await pending();
    const dis = await active();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [dis.patientId]);
    const h = await hospitalCreated();
    const real = await reqOtp(a.cnic);
    const counts = [pend.phone, dis.phone, h.phone].map(sentTo);
    for (const c of [cnicNo(), pend.cnic, dis.cnic, h.cnic]) expect(await reqOtp(c)).toEqual(real);
    expect([pend.phone, dis.phone, h.phone].map(sentTo)).toEqual(counts);
  });
  it("a repeat request inside the 60 s cooldown sends nothing and looks the same", async () => {
    const p = await active();
    const first = await reqOtp(p.cnic);
    const n = sentTo(p.phone);
    expect(await reqOtp(p.cnic)).toEqual(first);
    expect(sentTo(p.phone)).toBe(n);
  });
  it("an OTP issued for another purpose is rejected (wrong purpose)", async () => {
    const p = await active();
    const otpId = id();
    const phone = protectPatientPhone(KEYS, p.phone);
    await admin.query(
      `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","expiresAt","createdAt") VALUES ($1,$2,$3,$4,$5,'FORGOT_PASSWORD',$6,$7)`,
      [otpId, p.patientId, phone.phoneEncrypted, phone.phoneLookupHash, hashOtp(KEYS, otpId, "FORGOT_PASSWORD", "123456"), new Date(clock.getTime() + 300_000), clock],
    );
    expect(await verifyOtp(p.cnic, "123456")).toEqual(FAILED);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    // And a LOGIN row whose hash was made for another purpose can never verify either.
    const otp2 = id();
    await admin.query(
      `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","expiresAt","createdAt") VALUES ($1,$2,$3,$4,$5,'LOGIN',$6,$7)`,
      [otp2, p.patientId, phone.phoneEncrypted, phone.phoneLookupHash, hashOtp(KEYS, otp2, "REGISTRATION", "654321"), new Date(clock.getTime() + 300_000), new Date(clock.getTime() + 1)],
    );
    expect(await verifyOtp(p.cnic, "654321")).toEqual(FAILED);
  });
  it("a used code cannot be used again", async () => {
    const p = await active();
    await reqOtp(p.cnic);
    const code = lastMsg(p.phone)!.code;
    expect((await verifyOtp(p.cnic, code)).ok).toBe(true);
    expect(await verifyOtp(p.cnic, code)).toEqual(FAILED);
    expect(await auditReasons("patient.login.otp.verify", p.patientId)).toContain("DENIED:USED");
  });
  it("3 wrong tries invalidate the code; even the right one then fails", async () => {
    const p = await active();
    await reqOtp(p.cnic);
    const code = lastMsg(p.phone)!.code;
    for (let i = 0; i < 3; i++) expect(await verifyOtp(p.cnic, wrongCode(code))).toEqual(FAILED);
    expect(await verifyOtp(p.cnic, code)).toEqual(FAILED);
    const o = await one<{ attempts: number; isUsed: boolean }>(`SELECT "attempts","isUsed" FROM "PatientOtpVerification" WHERE "patientId" = $1 AND "purpose" = 'LOGIN'`, [p.patientId]);
    expect(o).toEqual({ attempts: 3, isUsed: true });
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
  });
  it("an expired code is rejected", async () => {
    const p = await active();
    await reqOtp(p.cnic);
    const code = lastMsg(p.phone)!.code;
    tick(POLICY.otpValidSeconds + 1);
    expect(await verifyOtp(p.cnic, code)).toEqual(FAILED);
    expect(await auditReasons("patient.login.otp.verify", p.patientId)).toContain("DENIED:EXPIRED");
  });
  it("only the newest code works: asking again replaces the older one", async () => {
    const p = await active();
    const policy = { ...POLICY, otpMaxSendsPerHour: 50 };
    await reqOtp(p.cnic, { policy });
    const first = lastMsg(p.phone)!.code;
    tick(61);
    await reqOtp(p.cnic, { policy });
    const second = lastMsg(p.phone)!.code;
    if (first !== second) expect(await verifyOtp(p.cnic, first)).toEqual(FAILED);
    expect((await verifyOtp(p.cnic, second)).ok).toBe(true);
  });
  it("unknown CNIC, pending and disabled patients fail verification with the same answer", async () => {
    const pend = await pending();
    const dis = await active();
    await reqOtp(dis.cnic);
    const code = lastMsg(dis.phone)!.code;
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [dis.patientId]);
    for (const [c, k] of [[cnicNo(), "123456"], [pend.cnic, pend.code], [dis.cnic, code]] as const) expect(await verifyOtp(c, k)).toEqual(FAILED);
    expect(await verifyOtp("abc", "123456")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await verifyOtp(cnicNo(), "12345")).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
  it("a successful OTP login clears a password lock (D-51, PROPOSED)", async () => {
    const p = await active();
    for (let i = 0; i < 5; i++) await login(p.cnic, WRONG);
    expect((await cred(p.patientId)).lockedUntil).not.toBeNull();
    expect(await login(p.cnic, p.password)).toEqual(FAILED);
    await reqOtp(p.cnic);
    expect((await verifyOtp(p.cnic, lastMsg(p.phone)!.code)).ok).toBe(true);
    const c = await cred(p.patientId);
    expect(c.lockedUntil).toBeNull();
    expect(c.failedAttemptCount).toBe(0);
    expect((await login(p.cnic, p.password)).ok).toBe(true);
  });
  it("verification is throttled by CNIC hash and client without revealing existence", async () => {
    const p = await active();
    const limiter = createMemoryRateLimiter(() => clock);
    const o = { limiter, limits: { ...DEV_PATIENT_REQUEST_LIMITS, loginOtpVerifyPerCnic: 2, windowSeconds: 600 } };
    for (const c of [p.cnic, cnicNo()]) {
      await verifyOtp(c, "123456", o);
      await verifyOtp(c, "123456", o);
      expect(await verifyOtp(c, "123456", o)).toEqual({ ok: false, code: "RATE_LIMITED" });
    }
  });
  it("two simultaneous right codes make one session, not two", async () => {
    const p = await active();
    await reqOtp(p.cnic);
    const code = lastMsg(p.phone)!.code;
    const rs = await Promise.all([verifyOtp(p.cnic, code), verifyOtp(p.cnic, code)]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(await sessionsOf(p.patientId)).toHaveLength(1);
  });
});

describe("refresh: rotation, reuse detection, expiry (report 4D)", () => {
  it("each refresh gives a new refresh token and marks the old one rotated; the new one works", async () => {
    const s = await signedIn();
    const r1 = await refresh(s.refreshToken);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.refreshToken).not.toBe(s.refreshToken);
    expect(r1.patientSessionId).toBe(s.patientSessionId);
    expect((await me(r1.accessToken)).ok).toBe(true);
    const n = await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientRefreshToken" WHERE "patientSessionId" = $1 AND "rotatedAt" IS NOT NULL`, [s.patientSessionId]);
    expect(Number(n.n)).toBe(1);
    expect((await refresh(r1.refreshToken)).ok).toBe(true);
  });
  it("the old refresh token is rejected after rotation", async () => {
    const s = await signedIn();
    expect((await refresh(s.refreshToken)).ok).toBe(true);
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
  });
  it("REUSE of a rotated token revokes the whole session: the newer token and the access token stop working", async () => {
    const s = await signedIn();
    const r1 = await refresh(s.refreshToken);
    if (!r1.ok) throw new Error("refresh failed");
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" }); // replay
    const [row] = await sessionsOf(s.patientId);
    expect(row!.revokedAt).not.toBeNull();
    expect(row!.revokeReason).toBe("REFRESH_REUSE");
    expect(await refresh(r1.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
    expect(await me(r1.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
    expect(await auditReasons("patient.session.refresh", s.patientSessionId)).toContain("DENIED:TOKEN_REUSED");
    expect((await rows(`SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`, [PATIENT_SESSION_REVOKED, s.patientSessionId]))).toHaveLength(1);
  });
  it("PD-1 (V1.2 s.6, D-67): REUSE revokes ALL of the patient's sessions, not only the replayed one", async () => {
    const s = await signedIn();
    const other = await login(s.cnic, s.password); // a second device of the same patient
    if (!other.ok) throw new Error("second login failed");
    const r1 = await refresh(s.refreshToken);
    if (!r1.ok) throw new Error("refresh failed");
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" }); // replay
    const all = await sessionsOf(s.patientId);
    expect(all).toHaveLength(2);
    expect(all.every((r) => r.revokedAt !== null && r.revokeReason === "REFRESH_REUSE")).toBe(true);
    expect(await me(other.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
    expect(await refresh(other.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
  });
  it("PD-1 (V1.2 s.2): refresh is limited to 10 per minute per patient id, after the IP limit; the refused call is a RATE_LIMITED, not a dead session", async () => {
    const s = await signedIn();
    const limiter = createMemoryRateLimiter(() => clock);
    let token = s.refreshToken;
    for (let i = 0; i < 10; i++) {
      const r = await refresh(token, { limiter });
      if (!r.ok) throw new Error(`refresh ${i + 1} failed`);
      token = r.refreshToken;
    }
    expect(await refresh(token, { limiter })).toEqual({ ok: false, code: "RATE_LIMITED" });
    tick(61);
    expect((await refresh(token, { limiter })).ok).toBe(true); // the token was not spent by the refused call
  });
  it("PD-1 (V1.2 s.9, D-64): login, refresh and logout audit rows carry the patient id, the IP and the User-Agent", async () => {
    const p = await active();
    const l = await loginPatientWithPassword({ ...sdeps(), hasher }, { cnic: p.cnic, password: p.password, clientKey: "203.0.113.9", userAgent: "TestAgent/1.0", correlationId: id() });
    if (!l.ok) throw new Error("login failed");
    const r = await refreshPatientSession(sdeps(), { refreshToken: l.refreshToken, clientKey: "203.0.113.9", userAgent: "TestAgent/1.0", correlationId: id() });
    if (!r.ok) throw new Error("refresh failed");
    await logoutPatient(sdeps(), { refreshToken: r.refreshToken, clientKey: "203.0.113.9", userAgent: "TestAgent/1.0", correlationId: id() });
    for (const code of ["patient.login", "patient.session.refresh", "patient.session.revoke"]) {
      const [a] = await rows<{ actorPatientId: string; ipAddress: string; userAgent: string; outcome: string }>(
        `SELECT "actorPatientId","ipAddress","userAgent",outcome FROM "AuditEvent" WHERE "actionCode" = $1 AND "actorPatientId" = $2`, [code, p.patientId]);
      expect(a, code).toMatchObject({ actorPatientId: p.patientId, ipAddress: "203.0.113.9", userAgent: "TestAgent/1.0", outcome: "SUCCESS" });
    }
    const leaked = await rows(`SELECT 1 FROM "AuditEvent" WHERE "actorPatientId" = $1 AND ("changeSummary"::text LIKE $2 OR "changeSummary"::text LIKE $3)`, [p.patientId, `%${p.cnic}%`, `%${l.refreshToken}%`]);
    expect(leaked).toHaveLength(0);
  });
  it("an expired refresh token is rejected", async () => {
    const s = await signedIn();
    tick(POLICY.refreshTokenValidSeconds + 1);
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
    expect(await auditReasons("patient.session.refresh", s.patientSessionId)).toContain("DENIED:TOKEN_EXPIRED");
  });
  it("an unknown or malformed refresh token is rejected", async () => {
    expect(await refresh("x".repeat(43))).toEqual({ ok: false, code: "REFRESH_FAILED" });
    expect(await refresh("short")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await refresh(null)).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
  it("a session cannot be kept alive past sessionMaxSeconds by refreshing", async () => {
    const policy = { ...POLICY, sessionMaxSeconds: 1000, refreshTokenValidSeconds: 5000, accessTokenValidSeconds: 600 };
    const s = await signedIn({ policy });
    const r1 = await refresh(s.refreshToken, { policy });
    if (!r1.ok) throw new Error("refresh failed");
    const end = new Date(s.sessionExpiresAt).getTime();
    expect(new Date(r1.refreshExpiresAt).getTime()).toBeLessThanOrEqual(end);
    expect(new Date(r1.accessExpiresAt).getTime()).toBeLessThanOrEqual(end);
    tick(1001);
    expect(await refresh(r1.refreshToken, { policy })).toEqual({ ok: false, code: "REFRESH_FAILED" });
    expect(await me(r1.accessToken, { policy })).toEqual({ ok: false, code: "UNAUTHENTICATED" });
  });
  it("a patient who is no longer ACTIVE cannot refresh and the session is ended", async () => {
    const s = await signedIn();
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [s.patientId]);
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
    const [row] = await sessionsOf(s.patientId);
    expect(row!.revokeReason).toBe("ACCOUNT_NOT_ACTIVE");
  });
  it("two simultaneous refreshes with the same token end with exactly one winner", async () => {
    const s = await signedIn();
    const rs = await Promise.all([refresh(s.refreshToken), refresh(s.refreshToken)]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok)).toHaveLength(1);
    const n = await one<{ n: string }>(`SELECT count(*) AS n FROM "PatientRefreshToken" WHERE "patientSessionId" = $1`, [s.patientSessionId]);
    expect(Number(n.n)).toBe(2); // the original (rotated) and exactly one successor
  });
});

describe("logout and getCurrentPatient: the server-side gate (report 4D, 5, 8)", () => {
  it("logout (by refresh token) revokes the session; the access token then fails at once", async () => {
    const s = await signedIn();
    expect((await me(s.accessToken)).ok).toBe(true);
    expect(await logout({ refreshToken: s.refreshToken })).toEqual({ ok: true });
    expect(await me(s.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
    expect(await refresh(s.refreshToken)).toEqual({ ok: false, code: "REFRESH_FAILED" });
    const [row] = await sessionsOf(s.patientId);
    expect(row!.revokeReason).toBe("LOGOUT");
    expect(await auditReasons("patient.session.revoke", s.patientSessionId)).toEqual(["SUCCESS:LOGOUT"]);
    expect((await rows(`SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`, [PATIENT_SESSION_REVOKED, s.patientSessionId]))).toHaveLength(1);
  });
  it("logout by access token alone works, and logging out twice is harmless (one event only)", async () => {
    const s = await signedIn();
    expect(await logout({ accessToken: s.accessToken })).toEqual({ ok: true });
    expect(await logout({ accessToken: s.accessToken })).toEqual({ ok: true });
    expect(await me(s.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
    expect((await rows(`SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`, [PATIENT_SESSION_REVOKED, s.patientSessionId]))).toHaveLength(1);
  });
  it("logout ends only that session, not the patient's other sessions", async () => {
    const a = await signedIn();
    const b = await login(a.cnic, a.password);
    if (!b.ok) throw new Error("second login failed");
    await logout({ refreshToken: a.refreshToken });
    expect((await me(b.accessToken)).ok).toBe(true);
  });
  it("logout with nothing usable is INVALID_INPUT; an unknown token still ends signed-out", async () => {
    expect(await logout({})).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await logout({ refreshToken: "x".repeat(43) })).toEqual({ ok: true });
  });
  it("getCurrentPatient rejects a missing, malformed, tampered, foreign-secret and expired token", async () => {
    const s = await signedIn();
    const bad = { ok: false, code: "UNAUTHENTICATED" };
    for (const t of [undefined, null, "", "garbage", "a.b", s.accessToken.slice(0, -2) + "xx", 42]) expect(await me(t)).toEqual(bad);
    expect(await me(issuePatientAccessToken(s.patientSessionId, 600, "z".repeat(40), clock))).toEqual(bad);
    tick(POLICY.accessTokenValidSeconds + 1);
    expect(await me(s.accessToken)).toEqual(bad);
  });
  it("a correctly signed token for a session that does not exist is rejected", async () => {
    expect(await me(issuePatientAccessToken(id(), 600, SECRET, clock))).toEqual({ ok: false, code: "UNAUTHENTICATED" });
  });
  it("a session past its end is rejected even with a valid token", async () => {
    const s = await signedIn();
    await admin.query(`UPDATE "PatientSession" SET "expiresAt" = $2 WHERE "patientSessionId" = $1`, [s.patientSessionId, new Date(clock.getTime() + 1000)]);
    expect((await me(s.accessToken)).ok).toBe(true);
    tick(1);
    expect(await me(s.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
  });
  it("a disabled patient is cut off at once, before the token expires", async () => {
    const s = await signedIn();
    expect((await me(s.accessToken)).ok).toBe(true);
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [s.patientId]);
    expect(await me(s.accessToken)).toEqual({ ok: false, code: "UNAUTHENTICATED" });
  });
  it("a staff session token is not accepted as a patient token", async () => {
    // Different label, different payload: a staff cookie value must never authorise a patient route.
    expect(await me("eyJ2IjoxfQ.AAAA")).toEqual({ ok: false, code: "UNAUTHENTICATED" });
  });
});

describe("audit and secrets (report 4E, 8)", () => {
  it("login, lockout, refresh and logout are audited as actorType PATIENT with no staff user", async () => {
    const s = await signedIn();
    await login(s.cnic, WRONG);
    await refresh(s.refreshToken);
    await logout({ accessToken: s.accessToken });
    const kinds = await rows<{ actorType: string; actorUserId: string | null }>(`SELECT DISTINCT "actorType","actorUserId" FROM "AuditEvent" WHERE "actionCode" LIKE 'patient.%'`);
    expect(kinds).toEqual([{ actorType: "PATIENT", actorUserId: null }]);
    const actions = (await rows<{ actionCode: string }>(`SELECT DISTINCT "actionCode" FROM "AuditEvent" WHERE "actionCode" LIKE 'patient.%'`)).map((r) => r.actionCode);
    for (const a of ["patient.login", "patient.session.refresh", "patient.session.revoke"]) expect(actions).toContain(a);
  });
  it("no plaintext CNIC, password, OTP, access token, refresh token or phone is stored in any table", async () => {
    const s = await signedIn();
    await login(s.cnic, WRONG);
    await reqOtp(s.cnic);
    const otp = lastMsg(s.phone)!.code;
    const v = await verifyOtp(s.cnic, otp);
    const second = await refresh(s.refreshToken);
    if (!v.ok || !second.ok) throw new Error("flow failed");
    for (const secret of [s.cnic, s.phone, s.accessToken, s.refreshToken, v.accessToken, v.refreshToken, second.accessToken, second.refreshToken, WRONG]) expect(await dbContains(secret)).toBe(false);
    // The fake hasher used in these tests embeds the password in its "hash", so the credential table is the one place it cannot be checked here.
    expect(await dbContains(PASSWORD, ALL_TABLES.filter((t) => t !== "PatientCredential"))).toBe(false);
    expect(await dbContains(otp, ["PatientOtpVerification", "AuditEvent", "OutboxEvent", "PatientSession", "PatientRefreshToken"])).toBe(false);
  });
  it("the refresh token exists only as a 32-byte hash", async () => {
    const s = await signedIn();
    const r = await one<{ len: number }>(`SELECT octet_length("tokenHash") AS len FROM "PatientRefreshToken" WHERE "patientSessionId" = $1`, [s.patientSessionId]);
    expect(r.len).toBe(32);
  });
});
