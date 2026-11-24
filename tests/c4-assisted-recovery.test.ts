// C-4 (D-77) hospital-assisted recovery against Postgres: issueAssistedRecovery (staff) and verifyAssistedRecovery (patient), then the normal reset step.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Client, Pool } from 'pg';
import { TEST_URL, id, resetAndMigrate, seed } from './helpers';
import {
  ASSISTED_RECOVERY_PERMISSION,
  DEV_PATIENT_AUTH_POLICY,
  DEV_PATIENT_REQUEST_LIMITS,
  PATIENT_RECOVERY_ISSUED,
  createSimulatedPatientOtpSender,
  isRecoveryCodeShape,
  issueAssistedRecovery,
  loginPatientWithPassword,
  manifest,
  registerPatient,
  resetPatientPassword,
  setPatientPassword,
  verifyAssistedRecovery,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
} from '../src/modules/identity-access';
import { DEV_PATIENT_PROTECTION_KEYS, patientIdentityLookupHash, protectPatientCnic, protectPatientPhone } from '../src/modules/patient-identity';
import { ForbiddenError, ValidationError } from '../src/shared/errors';
import { createMemoryRateLimiter } from '../src/shared/rate-limit';
import type { Authorizer } from '../src/shared/authorization';
import type { RequestContext } from '../src/shared/request-context';
import type { SqlDb, TxRunner } from '../src/shared/sql';

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const PASSWORD = 'a-long-synthetic-passphrase';
const NEW_PASSWORD = 'another-long-synthetic-phrase';
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };
const sender = createSimulatedPatientOtpSender(() => {});

let admin: Client;
let pool: Pool;
let clock = new Date();
let cn = 0;
let ph = 0;
let world: Awaited<ReturnType<typeof seed>>;

const asSql = (c: { query: Client['query'] }): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb['$queryRawUnsafe'],
});
const runner: TxRunner = {
  async transaction(fn) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      try {
        const r = await fn(asSql(c));
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      }
    } finally {
      c.release();
    }
  },
};
const tick = (s: number) => { clock = new Date(clock.getTime() + s * 1000); };
const deps = (over: Partial<PatientAuthDeps> = {}): PatientAuthDeps => ({ db: runner, keys: KEYS, policy: POLICY, now: () => clock, ...over });
const allow: Authorizer = { require: async () => {} };
const calls: Array<[string, unknown]> = [];
const recording: Authorizer = { require: async (_c, code, scope) => { calls.push([code, scope]); } };
const deny: Authorizer = { require: async () => { throw new ForbiddenError('Not permitted'); } };
const staffCtx = (hospitalId: string | null = world.hospitalA): RequestContext => ({ principal: { kind: 'USER', userId: world.adminId, sessionVersion: 1n }, activeHospitalId: hospitalId, correlationId: id() });
const issue = (cnic: unknown, over: Record<string, unknown> = {}, authorizer: Authorizer = allow, ctx = staffCtx(), extra: Record<string, unknown> = {}) =>
  issueAssistedRecovery({ db: runner, authorizer, keys: KEYS, policy: POLICY, now: () => clock, ...extra }, ctx, { cnic, reasonCode: 'PHONE_LOST', identityChecked: true, ...over });
const verify = (cnic: unknown, code: unknown, over: Partial<PatientAuthDeps> = {}, clientKey?: string) =>
  verifyAssistedRecovery(deps(over), { cnic, code, clientKey, correlationId: id() });
const reset = (resetToken: unknown, password = NEW_PASSWORD) =>
  resetPatientPassword({ ...deps(), hasher }, { resetToken, password, confirmPassword: password, correlationId: id() });
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows[0] as T;
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];
const wrong = (c: string) => (c === '00000000' ? '00000001' : '00000000');

async function active() {
  const cnic = String(1730600100000 + ++cn);
  const phone = `+9230${String(30000000 + ++ph)}`;
  const r = await registerPatient({ ...deps(), sender }, { cnic, fullName: 'Synthetic Patient', phone, dateOfBirth: '1990-05-17', genderCode: 'FEMALE', address: 'House 1, Peshawar', correlationId: id() });
  expect(r.ok).toBe(true);
  const code = [...sender.messages].reverse().find((m) => m.phone === phone)!.code;
  const v = await verifyRegistrationOtp(deps(), { cnic, code, correlationId: id() });
  if (!v.ok) throw new Error('verify failed');
  const s = await setPatientPassword({ ...deps(), hasher }, { setupToken: v.setupToken, password: PASSWORD, confirmPassword: PASSWORD, correlationId: id() });
  if (!s.ok) throw new Error('set password failed');
  const p = await one<{ patientId: string }>(`SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`, [patientIdentityLookupHash(KEYS, 'CNIC', cnic)]);
  return { cnic, phone, patientId: p.patientId };
}
async function hospitalCreated() {
  const cnic = String(1730600100000 + ++cn);
  const patientId = id();
  const c = protectPatientCnic(KEYS, cnic);
  const p = protectPatientPhone(KEYS, `+9230${String(30000000 + ++ph)}`);
  await admin.query(`INSERT INTO "Patient"("patientId","fullName","phoneEncrypted","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Walk In',$2,$3,'PENDING','ACTIVE',NULL,now())`, [patientId, p.phoneEncrypted, p.phoneLookupHash]);
  await admin.query(`INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','MANUAL',now())`, [id(), patientId, c.identityNumberEncrypted, c.identityLookupHash]);
  return { cnic, patientId };
}
const issued = async (p: { cnic: string }) => {
  const r = await issue(p.cnic);
  if (!r.ok) throw new Error('issue failed');
  return r;
};

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
  world = await seed(admin);
});
afterAll(async () => { await pool.end(); await admin.end(); });
beforeEach(() => { clock = new Date(); calls.length = 0; });

describe('manifest and rules', () => {
  it('declares the proposed permission and event', () => {
    expect(manifest.permissions.map((p) => p.code)).toContain(ASSISTED_RECOVERY_PERMISSION);
    expect(manifest.publishedEvents).toContain(PATIENT_RECOVERY_ISSUED);
    expect(manifest.ownedModels).toContain('PatientAssistedRecovery');
  });
});

describe('issueAssistedRecovery (staff)', () => {
  it('checks patient.portal.recover at the ACTIVE hospital and returns an 8-digit code once, stored only as a hash', async () => {
    const p = await active();
    const r = await issue(p.cnic, {}, recording);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(calls).toEqual([[ASSISTED_RECOVERY_PERMISSION, { type: 'HOSPITAL', hospitalId: world.hospitalA }]]);
    expect(isRecoveryCodeShape(r.code)).toBe(true);
    expect(r.expiresAt.getTime()).toBe(clock.getTime() + POLICY.assistedRecoveryValidSeconds * 1000);
    const row = await one<{ codeHash: Buffer; hospitalId: string; issuedByUserId: string; reasonCode: string }>(`SELECT * FROM "PatientAssistedRecovery" WHERE "patientAssistedRecoveryId" = $1`, [r.recoveryId]);
    expect(row.codeHash.length).toBe(32);
    expect(row.hospitalId).toBe(world.hospitalA);
    expect(row.issuedByUserId).toBe(world.adminId);
    expect(row.reasonCode).toBe('PHONE_LOST');
  });
  it('writes audit and outbox without the code or the CNIC', async () => {
    const p = await active();
    const r = await issued(p);
    const a = await one<{ outcome: string; scopeType: string; hospitalId: string; reasonCode: string }>(`SELECT * FROM "AuditEvent" WHERE "actionCode" = 'patient.recovery.assisted.issue' AND "resourceId" = $1 AND outcome = 'SUCCESS'`, [p.patientId]);
    expect(a.scopeType).toBe('HOSPITAL');
    expect(a.hospitalId).toBe(world.hospitalA);
    expect(a.reasonCode).toBe('PHONE_LOST');
    const dump = JSON.stringify(await rows(`SELECT * FROM "AuditEvent"`)) + JSON.stringify(await rows(`SELECT * FROM "OutboxEvent"`));
    expect(dump).not.toContain(r.code);
    expect(dump).not.toContain(p.cnic);
    expect((await rows(`SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`, [PATIENT_RECOVERY_ISSUED, p.patientId])).length).toBe(1);
  });
  it('refuses without permission, without an active hospital, without the identity confirmation, with a bad CNIC or reason; nothing is written', async () => {
    const p = await active();
    const before = Number((await one<{ n: string }>(`SELECT count(*) n FROM "PatientAssistedRecovery"`)).n);
    await expect(issue(p.cnic, {}, deny)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issue(p.cnic, {}, allow, staffCtx(null))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issue(p.cnic, { identityChecked: false })).rejects.toBeInstanceOf(ValidationError);
    await expect(issue(p.cnic, { identityChecked: 'true' })).rejects.toBeInstanceOf(ValidationError);
    await expect(issue('123')).rejects.toBeInstanceOf(ValidationError);
    await expect(issue(p.cnic, { reasonCode: 'BECAUSE' })).rejects.toBeInstanceOf(ValidationError);
    expect(Number((await one<{ n: string }>(`SELECT count(*) n FROM "PatientAssistedRecovery"`)).n)).toBe(before);
  });
  it('a patient principal cannot issue', async () => {
    const p = await active();
    const ctx: RequestContext = { principal: { kind: 'PATIENT', userId: null, sessionVersion: null }, activeHospitalId: world.hospitalA, correlationId: id() };
    await expect(issue(p.cnic, {}, allow, ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('an unknown CNIC and a hospital record with no account are NOT_ELIGIBLE and audited as DENIED', async () => {
    const h = await hospitalCreated();
    expect(await issue(h.cnic)).toEqual({ ok: false, code: 'NOT_ELIGIBLE' });
    expect(await issue('1730699999999')).toEqual({ ok: false, code: 'NOT_ELIGIBLE' });
    expect((await rows(`SELECT 1 FROM "PatientAssistedRecovery" WHERE "patientId" = $1`, [h.patientId])).length).toBe(0);
    const reasons = (await rows<{ reasonCode: string }>(`SELECT "reasonCode" FROM "AuditEvent" WHERE "actionCode" = 'patient.recovery.assisted.issue' AND outcome = 'DENIED'`)).map((r) => r.reasonCode);
    expect(reasons).toContain('UNKNOWN_IDENTIFIER');
    expect(reasons).toContain('PORTAL_NONE');
  });
  it('a new code closes the older one', async () => {
    const p = await active();
    const a = await issued(p);
    const b = await issued(p);
    expect((await verify(p.cnic, a.code)).ok).toBe(false);
    expect((await verify(p.cnic, b.code)).ok).toBe(true);
  });
  it('limits how many codes one staff member can issue per hour', async () => {
    const p = await active();
    const limiter = createMemoryRateLimiter();
    const ctx = staffCtx();
    for (let i = 0; i < 30; i++) expect((await issue(p.cnic, {}, allow, ctx, { limiter })).ok).toBe(true);
    expect(await issue(p.cnic, {}, allow, ctx, { limiter })).toEqual({ ok: false, code: 'RATE_LIMITED' });
  });
});

describe('verifyAssistedRecovery (patient) and the reset', () => {
  it('right CNIC and code give a reset token; the normal reset then changes the password and ends every session', async () => {
    const p = await active();
    const s = await loginPatientWithPassword({ ...deps(), sessionSecret: 'x'.repeat(40), hasher }, { cnic: p.cnic, password: PASSWORD, correlationId: id() });
    expect(s.ok).toBe(true);
    const r = await issued(p);
    const v = await verify(p.cnic, r.code);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(await reset(v.resetToken)).toEqual({ ok: true });
    const open = await rows(`SELECT 1 FROM "PatientSession" WHERE "patientId" = $1 AND "revokedAt" IS NULL`, [p.patientId]);
    expect(open.length).toBe(0);
    const cred = await one<{ passwordHash: string }>(`SELECT "passwordHash" FROM "PatientCredential" WHERE "patientId" = $1`, [p.patientId]);
    expect(cred.passwordHash).toBe(`fake:${NEW_PASSWORD}`);
    const t = await one<{ patientAssistedRecoveryId: string | null; patientOtpVerificationId: string | null }>(`SELECT * FROM "PatientAuthToken" WHERE "patientId" = $1 AND "purpose" = 'RESET_PASSWORD' ORDER BY "createdAt" DESC LIMIT 1`, [p.patientId]);
    expect(t.patientAssistedRecoveryId).toBe(r.recoveryId);
    expect(t.patientOtpVerificationId).toBeNull();
  });
  it('a code works once', async () => {
    const p = await active();
    const r = await issued(p);
    expect((await verify(p.cnic, r.code)).ok).toBe(true);
    expect(await verify(p.cnic, r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
  });
  it('the third wrong try closes the code; the right code then fails too', async () => {
    const p = await active();
    const r = await issued(p);
    for (let i = 0; i < POLICY.otpMaxAttempts; i++) expect(await verify(p.cnic, wrong(r.code))).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
    expect(await verify(p.cnic, r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
    const row = await one<{ invalidatedAt: Date | null }>(`SELECT "invalidatedAt" FROM "PatientAssistedRecovery" WHERE "patientAssistedRecoveryId" = $1`, [r.recoveryId]);
    expect(row.invalidatedAt).not.toBeNull();
  });
  it('an expired code fails (exactly at expiry is expired)', async () => {
    const p = await active();
    const r = await issued(p);
    tick(POLICY.assistedRecoveryValidSeconds);
    expect(await verify(p.cnic, r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
  });
  it('a code for one patient never works for another, and the answer is the same for an unknown CNIC', async () => {
    const a = await active();
    const b = await active();
    const r = await issued(a);
    expect(await verify(b.cnic, r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
    expect(await verify('1730699999998', r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
  });
  it('bad shapes are INVALID_INPUT', async () => {
    const p = await active();
    expect(await verify(p.cnic, '123456')).toEqual({ ok: false, code: 'INVALID_INPUT' });
    expect(await verify('abc', '12345678')).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });
  it('is rate limited per CNIC', async () => {
    const p = await active();
    const r = await issued(p);
    const over = { limiter: createMemoryRateLimiter(), limits: { ...DEV_PATIENT_REQUEST_LIMITS, forgotVerifyPerCnic: 2 } };
    await verify(p.cnic, wrong(r.code), over);
    await verify(p.cnic, wrong(r.code), over);
    expect(await verify(p.cnic, r.code, over)).toEqual({ ok: false, code: 'RATE_LIMITED' });
  });
  it('a disabled account cannot use a code', async () => {
    const p = await active();
    const r = await issued(p);
    await admin.query(`UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`, [p.patientId]);
    expect(await verify(p.cnic, r.code)).toEqual({ ok: false, code: 'VERIFICATION_FAILED' });
  });
});

describe('constraints', () => {
  it('an auth token needs exactly one source', async () => {
    const p = await active();
    const r = await issued(p);
    const otp = await one<{ id: string }>(`SELECT "patientOtpVerificationId" AS id FROM "PatientOtpVerification" WHERE "patientId" = $1 LIMIT 1`, [p.patientId]);
    const ins = (a: string | null, b: string | null) =>
      admin.query(`INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientOtpVerificationId","patientAssistedRecoveryId","purpose","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,'RESET_PASSWORD',$5,now() + interval '1 minute')`, [id(), p.patientId, a, b, Buffer.alloc(32, Math.floor(Math.random() * 250))]);
    await expect(ins(otp.id, r.recoveryId)).rejects.toThrow();
    await expect(ins(null, null)).rejects.toThrow();
  });
  it('an assisted token can only be a reset token, and the table checks hold', async () => {
    const p = await active();
    const r = await issued(p);
    await expect(admin.query(`INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientAssistedRecoveryId","purpose","tokenHash","expiresAt") VALUES ($1,$2,$3,'SETUP_PASSWORD',$4,now() + interval '1 minute')`, [id(), p.patientId, r.recoveryId, Buffer.alloc(32, 7)])).rejects.toThrow();
    const bad = (sql: string) => admin.query(`UPDATE "PatientAssistedRecovery" SET ${sql} WHERE "patientAssistedRecoveryId" = $1`, [r.recoveryId]);
    await expect(bad(`"reasonCode" = 'BECAUSE'`)).rejects.toThrow();
    await expect(bad(`"attempts" = -1`)).rejects.toThrow();
    await expect(bad(`"codeHash" = '\\x00'::bytea`)).rejects.toThrow();
    await expect(bad(`"expiresAt" = "createdAt"`)).rejects.toThrow();
    await expect(bad(`"usedAt" = now(), "invalidatedAt" = now()`)).rejects.toThrow();
  });
});
