// PA-5 patient password recovery against Postgres (report 3.8; D-58): forgotPatientPassword, verifyForgotPasswordOtp, resetPatientPassword.
// Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Client, Pool } from 'pg';
import { TEST_URL, id, resetAndMigrate } from './helpers';
import {
  DEV_PATIENT_AUTH_POLICY,
  DEV_PATIENT_REQUEST_LIMITS,
  PATIENT_PASSWORD_RESET,
  PATIENT_SESSION_REVOKED,
  createSimulatedPatientOtpSender,
  forgotPatientPassword,
  getCurrentPatient,
  hashOtp,
  issuePatientAccessToken,
  loginPatientWithPassword,
  logoutPatient,
  manifest,
  refreshPatientSession,
  registerPatient,
  resetPatientPassword,
  requestPatientLoginOtp,
  setPatientPassword,
  verifyForgotPasswordOtp,
  verifyPatientLoginOtp,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
  type PatientOtpMessage,
  type PatientOtpSender,
  type PatientSessionDeps,
} from '../src/modules/identity-access';
import {
  DEV_PATIENT_PROTECTION_KEYS,
  patientIdentityLookupHash,
  protectPatientCnic,
  protectPatientPhone,
} from '../src/modules/patient-identity';
import { createMemoryRateLimiter } from '../src/shared/rate-limit';
import type { SqlDb, TxRunner } from '../src/shared/sql';
import { compareAsText } from "@/shared/compare";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const SECRET = 't'.repeat(40);
const PASSWORD = 'a-long-synthetic-passphrase';
const WRONG = 'definitely-not-the-password';

let verifyCalls = 0;
const hasher: PasswordHasher = {
  hash: async (p) => `fake:${p}`,
  verify: async (h, p) => {
    verifyCalls++;
    return h === `fake:${p}`;
  },
};

let admin: Client;
let pool: Pool;
let clock = new Date();
let cn = 0;
let ph = 0;
const sender = createSimulatedPatientOtpSender(() => {});
const flaky: PatientOtpSender = { send: async (m) => sender.send(m) };

const asSql = (c: { query: Client['query'] }): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) =>
    (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) =>
    (await c.query(q, v)).rows) as SqlDb['$queryRawUnsafe'],
});
/** One connection per transaction, so simultaneous commands really run in parallel. */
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

const cnicNo = () => String(1730500100000 + ++cn);
const phoneNo = () => `+9230${String(20000000 + ++ph)}`;
const tick = (seconds: number) => {
  clock = new Date(clock.getTime() + seconds * 1000);
};
const deps = (over: Partial<PatientAuthDeps> = {}): PatientAuthDeps => ({
  db: runner,
  keys: KEYS,
  policy: POLICY,
  now: () => clock,
  ...over,
});
const sdeps = (over: Partial<PatientAuthDeps> = {}): PatientSessionDeps => ({
  ...deps(over),
  sessionSecret: SECRET,
});

const login = (
  cnic: unknown,
  password: unknown,
  over: Partial<PatientAuthDeps> = {},
  clientKey?: string,
) =>
  loginPatientWithPassword(
    { ...sdeps(over), hasher },
    { cnic, password, clientKey, correlationId: id() },
  );
const reqOtp = (cnic: unknown, over: Partial<PatientAuthDeps> = {}) =>
  requestPatientLoginOtp(
    { ...deps(over), sender: flaky },
    { cnic, correlationId: id() },
  );
const verifyOtp = (
  cnic: unknown,
  code: unknown,
  over: Partial<PatientAuthDeps> = {},
) => verifyPatientLoginOtp(sdeps(over), { cnic, code, correlationId: id() });
const refresh = (refreshToken: unknown, over: Partial<PatientAuthDeps> = {}) =>
  refreshPatientSession(sdeps(over), { refreshToken, correlationId: id() });
const logout = (input: { accessToken?: unknown; refreshToken?: unknown }) =>
  logoutPatient(sdeps(), { ...input, correlationId: id() });
const me = (accessToken: unknown, over: Partial<PatientAuthDeps> = {}) =>
  getCurrentPatient(sdeps(over), { accessToken });

const lastMsg = (phone: string): PatientOtpMessage | undefined =>
  [...sender.messages].reverse().find((m) => m.phone === phone);
const sentTo = (phone: string) =>
  sender.messages.filter((m) => m.phone === phone).length;
const wrongCode = (code: string) => (code === '000000' ? '000001' : '000000');
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) =>
  (await admin.query(q, v)).rows[0] as T;
const rows = async <T = Record<string, unknown>>(
  q: string,
  v: unknown[] = [],
) => (await admin.query(q, v)).rows as T[];
const cred = (patientId: string) =>
  one<{
    failedAttemptCount: number;
    lockedUntil: Date | null;
    lastLoginAt: Date | null;
  }>(
    `SELECT "failedAttemptCount","lockedUntil","lastLoginAt" FROM "PatientCredential" WHERE "patientId" = $1`,
    [patientId],
  );
const sessionsOf = (patientId: string) =>
  rows<{
    patientSessionId: string;
    authMethod: string;
    revokedAt: Date | null;
    revokeReason: string | null;
    expiresAt: Date;
  }>(
    `SELECT * FROM "PatientSession" WHERE "patientId" = $1 ORDER BY "createdAt"`,
    [patientId],
  );
const auditReasons = (action: string, patientId?: string) =>
  rows<{ reasonCode: string | null; outcome: string }>(
    `SELECT "reasonCode","outcome" FROM "AuditEvent" WHERE "actionCode" = $1 ${patientId ? `AND "resourceId" = '${patientId}'` : ''} ORDER BY "occurredAt","auditEventId"`,
    [action],
  ).then((r) => r.map((x) => `${x.outcome}:${x.reasonCode ?? ''}`));

const ALL_TABLES = [
  'Patient',
  'PatientIdentity',
  'PatientOtpVerification',
  'PatientAuthToken',
  'PatientCredential',
  'PatientSession',
  'PatientRefreshToken',
  'AuditEvent',
  'OutboxEvent',
];
/** True when a value (or its hex form) appears anywhere in the rows of the listed tables. */
async function dbContains(secret: string, tables = ALL_TABLES) {
  const hex = Buffer.from(secret).toString('hex');
  for (const t of tables) {
    const dump = (
      await rows<{ j: string }>(
        `SELECT row_to_json(x)::text AS j FROM "${t}" x`,
      )
    )
      .map((r) => r.j)
      .join('\n');
    if (dump.includes(secret) || dump.includes(hex)) return true;
  }
  return false;
}

async function pending() {
  const cnic = cnicNo();
  const phone = phoneNo();
  const r = await registerPatient(
    { ...deps(), sender: flaky },
    {
      cnic,
      fullName: 'Synthetic Patient',
      phone,
      dateOfBirth: '1990-05-17',
      genderCode: 'FEMALE',
      address: 'House 1, Peshawar',
      correlationId: id(),
    },
  );
  expect(r.ok).toBe(true);
  const p = await one<{ patientId: string }>(
    `SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`,
    [patientIdentityLookupHash(KEYS, 'CNIC', cnic)],
  );
  return { cnic, phone, patientId: p.patientId, code: lastMsg(phone)!.code };
}
/** A patient who finished registration (ACTIVE, one credential). The 60 s OTP cooldown is waited out so login OTPs can be requested at once. */
async function active() {
  const p = await pending();
  const v = await verifyRegistrationOtp(deps(), {
    cnic: p.cnic,
    code: p.code,
    correlationId: id(),
  });
  if (!v.ok) throw new Error('verify failed');
  const s = await setPatientPassword(
    { ...deps(), hasher },
    {
      setupToken: v.setupToken,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      correlationId: id(),
    },
  );
  if (!s.ok) throw new Error('set password failed');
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
  await admin.query(
    `INSERT INTO "Patient"("patientId","fullName","phoneEncrypted","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Walk In',$2,$3,'PENDING','ACTIVE',NULL,now())`,
    [patientId, p.phoneEncrypted, p.phoneLookupHash],
  );
  await admin.query(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','MANUAL',now())`,
    [id(), patientId, c.identityNumberEncrypted, c.identityLookupHash],
  );
  return { cnic, phone, patientId };
}
const signedIn = async (over: Partial<PatientAuthDeps> = {}) => {
  const p = await active();
  const r = await login(p.cnic, p.password, over);
  if (!r.ok) throw new Error('login failed');
  return { ...p, ...r };
};
const FAILED = { ok: false, code: 'AUTHENTICATION_FAILED' };

const forgot = (
  cnic: unknown,
  phone: unknown,
  over: Partial<PatientAuthDeps> = {},
  clientKey?: string,
  sendWith: PatientOtpSender = flaky,
) =>
  forgotPatientPassword(
    { ...deps(over), sender: sendWith },
    { cnic, phone, clientKey, correlationId: id() },
  );
const verifyForgot = (
  cnic: unknown,
  code: unknown,
  over: Partial<PatientAuthDeps> = {},
  clientKey?: string,
) =>
  verifyForgotPasswordOtp(deps(over), {
    cnic,
    code,
    clientKey,
    correlationId: id(),
  });
const reset = (
  token: unknown,
  password: unknown,
  confirm: unknown = password,
  over: Partial<PatientAuthDeps> = {},
  clientKey?: string,
  h: PasswordHasher = hasher,
) =>
  resetPatientPassword(
    { ...deps(over), hasher: h },
    {
      resetToken: token,
      password,
      confirmPassword: confirm,
      clientKey,
      correlationId: id(),
    },
  );
const NEW_PASSWORD = 'a-brand-new-synthetic-passphrase';
const localPhone = (e164: string) => `0${e164.slice(3)}`;
const credHash = (patientId: string) =>
  one<{
    passwordHash: string;
    passwordChangedAt: Date;
    lastLoginAt: Date | null;
  }>(
    `SELECT "passwordHash","passwordChangedAt","lastLoginAt" FROM "PatientCredential" WHERE "patientId" = $1`,
    [patientId],
  );
/** Reset tokens only: every test patient also has the SETUP_PASSWORD token from registration. */
const tokensOf = (patientId: string) =>
  rows<{ purpose: string; usedAt: Date | null; expiresAt: Date }>(
    `SELECT "purpose","usedAt","expiresAt" FROM "PatientAuthToken" WHERE "patientId" = $1 AND "purpose" = 'RESET_PASSWORD' ORDER BY "createdAt"`,
    [patientId],
  );
const otpsOf = (patientId: string, purpose: string) =>
  rows<{ attempts: number; isUsed: boolean }>(
    `SELECT "attempts","isUsed" FROM "PatientOtpVerification" WHERE "patientId" = $1 AND "purpose" = $2 ORDER BY "createdAt"`,
    [patientId, purpose],
  );
const OK_ANSWER = {
  ok: true,
  otpValidSeconds: POLICY.otpValidSeconds,
  resendCooldownSeconds: POLICY.otpResendCooldownSeconds,
};

/** Forgot -> verify: returns the reset token. Waits out the 60 s cooldown first so it can be called more than once per test. */
async function resetTokenFor(p: { cnic: string; phone: string }) {
  tick(61);
  const f = await forgot(p.cnic, p.phone);
  if (!f.ok) throw new Error('forgot failed');
  const code = lastMsg(p.phone)!.code;
  const v = await verifyForgot(p.cnic, code);
  if (!v.ok) throw new Error('verify failed');
  return { token: v.resetToken, code, expiresAt: v.expiresAt };
}

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 12 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});
beforeEach(() => {
  clock = new Date();
  verifyCalls = 0;
});

describe('manifest', () => {
  it('M01 declares patient.password.reset', () =>
    expect(manifest.publishedEvents).toContain(PATIENT_PASSWORD_RESET));
});

describe('forgotPatientPassword: who gets a code (report 3.8 steps 1-4)', () => {
  it('an ACTIVE patient whose CNIC and phone match gets one FORGOT_PASSWORD code, to the phone on file', async () => {
    const p = await active();
    const before = sentTo(p.phone);
    expect(await forgot(p.cnic, p.phone)).toEqual(OK_ANSWER);
    expect(sentTo(p.phone)).toBe(before + 1);
    const m = lastMsg(p.phone)!;
    expect(m.purpose).toBe('FORGOT_PASSWORD');
    expect(m.code).toMatch(/^\d{6}$/);
    expect(await otpsOf(p.patientId, 'FORGOT_PASSWORD')).toEqual([
      { attempts: 0, isUsed: false },
    ]);
    expect(await auditReasons('patient.password.forgot', p.patientId)).toEqual([
      'SUCCESS:',
    ]);
  });
  it('the phone may be typed in any accepted format, and the code still goes to the stored E.164 number', async () => {
    const p = await active();
    expect(await forgot(p.cnic, localPhone(p.phone))).toEqual(OK_ANSWER);
    expect(lastMsg(p.phone)!.purpose).toBe('FORGOT_PASSWORD');
  });
  it('gives the SAME answer and sends NOTHING for: unknown CNIC, wrong phone, pending, hospital-created and disabled', async () => {
    const a = await active();
    const attacker = phoneNo();
    const pend = await pending();
    const walkIn = await hospitalCreated();
    const disabled = await active();
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`,
      [disabled.patientId],
    );
    tick(61);
    const sentBefore = sender.messages.length;
    const answers = [
      await forgot(cnicNo(), phoneNo()), // unknown CNIC
      await forgot(a.cnic, attacker), // real CNIC, another phone
      await forgot(pend.cnic, pend.phone),
      await forgot(walkIn.cnic, walkIn.phone),
      await forgot(disabled.cnic, disabled.phone),
    ];
    for (const r of answers) expect(r).toEqual(OK_ANSWER);
    expect(sender.messages.length).toBe(sentBefore);
    expect(sentTo(attacker)).toBe(0);
    const reasons = await auditReasons('patient.password.forgot');
    for (const r of [
      'DENIED:UNKNOWN_IDENTIFIER',
      'DENIED:PHONE_MISMATCH',
      'DENIED:PORTAL_PENDING',
      'DENIED:PORTAL_NONE',
      'DENIED:PORTAL_DISABLED',
    ])
      expect(reasons).toContain(r);
  });
  it('rejects a malformed CNIC or phone before anything else, without saying which is wrong', async () => {
    for (const [c, ph2] of [
      ['123', '+923001234567'],
      [cnicNo(), '12345'],
      [undefined, undefined],
      [cnicNo(), 42],
      [{}, '+923001234567'],
    ] as Array<[unknown, unknown]>) {
      expect(await forgot(c, ph2)).toEqual({
        ok: false,
        code: 'INVALID_INPUT',
      });
    }
  });
  it('the 60 second cooldown holds, with the same visible answer, and a new code spends the older one', async () => {
    const p = await active();
    await forgot(p.cnic, p.phone);
    const first = lastMsg(p.phone)!.code;
    expect(await forgot(p.cnic, p.phone)).toEqual(OK_ANSWER);
    expect(sentTo(p.phone)).toBe(2); // the registration code + the first recovery code only
    expect(
      await auditReasons('patient.password.forgot', p.patientId),
    ).toContain('DENIED:COOLDOWN');
    tick(61);
    await forgot(p.cnic, p.phone);
    expect(sentTo(p.phone)).toBe(3);
    const second = lastMsg(p.phone)!.code;
    expect(await otpsOf(p.patientId, 'FORGOT_PASSWORD')).toEqual([
      { attempts: 0, isUsed: true },
      { attempts: 0, isUsed: false },
    ]);
    if (first !== second)
      expect((await verifyForgot(p.cnic, first)).ok).toBe(false);
    expect((await verifyForgot(p.cnic, second)).ok).toBe(true);
  });
  it('at most 3 codes per hour per phone', async () => {
    const p = await active();
    for (let i = 0; i < 4; i++) {
      await forgot(p.cnic, p.phone);
      tick(61);
    }
    expect(
      sender.messages.filter(
        (m) => m.phone === p.phone && m.purpose === 'FORGOT_PASSWORD',
      ).length,
    ).toBeLessThanOrEqual(2); // 1 registration code already used one of the 3
    expect(
      await auditReasons('patient.password.forgot', p.patientId),
    ).toContain('DENIED:HOURLY_LIMIT');
  });
  it('throttles per client address; the answer for an unknown CNIC is identical', async () => {
    const p = await active();
    const limiter = createMemoryRateLimiter(() => clock);
    const o = {
      limiter,
      limits: {
        ...DEV_PATIENT_REQUEST_LIMITS,
        forgotPerClient: 2,
        windowSeconds: 600,
      },
    };
    expect((await forgot(p.cnic, p.phone, o, 'ip-1')).ok).toBe(true);
    expect((await forgot(cnicNo(), phoneNo(), o, 'ip-1')).ok).toBe(true);
    for (const c of [p.cnic, cnicNo()])
      expect(await forgot(c, phoneNo(), o, 'ip-1')).toEqual({
        ok: false,
        code: 'RATE_LIMITED',
      });
    expect(await auditReasons('patient.password.forgot')).toContain(
      'DENIED:RATE_LIMITED',
    );
  });
  it('a failing SMS provider gets the SAME answer as an unmatched request (no account hint), and is audited as a delivery failure', async () => {
    const p = await active();
    const broken: PatientOtpSender = {
      send: async () => {
        throw new Error('provider down');
      },
    };
    const failed = await forgot(p.cnic, p.phone, {}, undefined, broken);
    const unmatched = await forgot(p.cnic, '+923009999999', {});
    expect(failed.ok).toBe(true);
    expect(failed).toEqual(unmatched);
    expect(await auditReasons('patient.otp.delivery', p.patientId)).toEqual([
      'FAILURE:DELIVERY_FAILED',
    ]);
  });
});

describe('verifyForgotPasswordOtp (report 3.8 steps 5-6)', () => {
  it('the right code gives a short-lived RESET_PASSWORD token, stored as a hash, and changes nothing else', async () => {
    const p = await active();
    const before = await credHash(p.patientId);
    const t = await resetTokenFor(p);
    expect(t.expiresAt.getTime()).toBe(
      clock.getTime() + POLICY.resetTokenValidSeconds * 1000,
    );
    expect(await tokensOf(p.patientId)).toEqual([
      expect.objectContaining({ purpose: 'RESET_PASSWORD', usedAt: null }),
    ]);
    expect((await otpsOf(p.patientId, 'FORGOT_PASSWORD'))[0]!.isUsed).toBe(
      true,
    );
    expect(await dbContains(t.token)).toBe(false);
    expect(await credHash(p.patientId)).toEqual(before);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    expect(
      await auditReasons('patient.password.forgot.verify', p.patientId),
    ).toEqual(['SUCCESS:']);
  });
  it('a wrong code is one generic answer and is counted; the third wrong try invalidates the code for good', async () => {
    const p = await active();
    tick(61);
    await forgot(p.cnic, p.phone);
    const code = lastMsg(p.phone)!.code;
    const bad = wrongCode(code);
    for (let i = 0; i < 3; i++)
      expect(await verifyForgot(p.cnic, bad)).toEqual({
        ok: false,
        code: 'VERIFICATION_FAILED',
      });
    expect((await otpsOf(p.patientId, 'FORGOT_PASSWORD'))[0]).toEqual({
      attempts: 3,
      isUsed: true,
    });
    expect(await verifyForgot(p.cnic, code)).toEqual({
      ok: false,
      code: 'VERIFICATION_FAILED',
    });
    expect(
      await auditReasons('patient.password.forgot.verify', p.patientId),
    ).toEqual([
      'DENIED:BAD_CODE',
      'DENIED:BAD_CODE',
      'DENIED:OTP_INVALIDATED',
      'DENIED:USED',
    ]);
    expect(await tokensOf(p.patientId)).toHaveLength(0);
  });
  it('an expired code fails', async () => {
    const p = await active();
    tick(61);
    await forgot(p.cnic, p.phone);
    const code = lastMsg(p.phone)!.code;
    tick(POLICY.otpValidSeconds + 1);
    expect(await verifyForgot(p.cnic, code)).toEqual({
      ok: false,
      code: 'VERIFICATION_FAILED',
    });
    expect(
      await auditReasons('patient.password.forgot.verify', p.patientId),
    ).toEqual(['DENIED:EXPIRED']);
  });
  it('a code works once', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    expect(await verifyForgot(p.cnic, t.code)).toEqual({
      ok: false,
      code: 'VERIFICATION_FAILED',
    });
    expect(await tokensOf(p.patientId)).toHaveLength(1);
  });
  it('purposes are separate: a LOGIN code or a REGISTRATION code can never open a reset, and a recovery code can never sign in', async () => {
    const p = await active();
    await reqOtp(p.cnic);
    const loginCode = lastMsg(p.phone)!.code;
    expect(await verifyForgot(p.cnic, loginCode)).toEqual({
      ok: false,
      code: 'VERIFICATION_FAILED',
    });
    tick(61);
    await forgot(p.cnic, p.phone);
    const recoveryCode = lastMsg(p.phone)!.code;
    expect(await verifyOtp(p.cnic, recoveryCode)).toEqual({
      ok: false,
      code: 'AUTHENTICATION_FAILED',
    });
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    expect(await tokensOf(p.patientId)).toHaveLength(0);
  });
  it('unknown, pending and disabled accounts get the same generic answer and no token', async () => {
    const pend = await pending();
    const dis = await active();
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`,
      [dis.patientId],
    );
    for (const c of [cnicNo(), pend.cnic, dis.cnic])
      expect(await verifyForgot(c, '123456')).toEqual({
        ok: false,
        code: 'VERIFICATION_FAILED',
      });
    const reasons = await auditReasons('patient.password.forgot.verify');
    for (const r of [
      'DENIED:UNKNOWN_IDENTIFIER',
      'DENIED:PORTAL_PENDING',
      'DENIED:PORTAL_DISABLED',
    ])
      expect(reasons).toContain(r);
  });
  it('a newer reset token spends the older one', async () => {
    const p = await active();
    const first = await resetTokenFor(p);
    const second = await resetTokenFor(p);
    expect(await reset(first.token, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    expect(await reset(second.token, NEW_PASSWORD)).toEqual({ ok: true });
  });
  it('rejects a malformed CNIC or code, and throttles per CNIC hash like an unknown one', async () => {
    const p = await active();
    expect(await verifyForgot('12', '123456')).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await verifyForgot(p.cnic, '12ab56')).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    const limiter = createMemoryRateLimiter(() => clock);
    const o = {
      limiter,
      limits: {
        ...DEV_PATIENT_REQUEST_LIMITS,
        forgotVerifyPerCnic: 2,
        windowSeconds: 600,
      },
    };
    const ghost = cnicNo();
    for (const c of [p.cnic, ghost]) {
      await verifyForgot(c, '123456', o);
      await verifyForgot(c, '123456', o);
      expect(await verifyForgot(c, '123456', o)).toEqual({
        ok: false,
        code: 'RATE_LIMITED',
      });
    }
    expect(await auditReasons('patient.password.forgot.verify')).toContain(
      'DENIED:RATE_LIMITED',
    );
  });
});

describe('resetPatientPassword (report 3.8 steps 7-10)', () => {
  it('sets the new password, clears the lock, spends the token, and writes audit + outbox without any secret', async () => {
    const p = await active();
    await admin.query(
      `UPDATE "PatientCredential" SET "failedAttemptCount" = 3, "lockedUntil" = $2 WHERE "patientId" = $1`,
      [p.patientId, new Date(clock.getTime() + 600_000)],
    );
    const lastLogin = (await credHash(p.patientId)).lastLoginAt;
    const t = await resetTokenFor(p);
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({ ok: true });
    const c = await credHash(p.patientId);
    expect(c.passwordHash).toBe(`fake:${NEW_PASSWORD}`);
    expect(new Date(c.passwordChangedAt).getTime()).toBe(clock.getTime());
    expect(c.lastLoginAt).toEqual(lastLogin); // a reset is not a sign-in
    expect(await cred(p.patientId)).toMatchObject({
      failedAttemptCount: 0,
      lockedUntil: null,
    });
    expect((await tokensOf(p.patientId))[0]!.usedAt).not.toBeNull();
    expect(await auditReasons('patient.password.reset', p.patientId)).toEqual([
      'SUCCESS:',
    ]);
    const ob = await rows<{
      payload: unknown;
      scopeType: string;
      idempotencyKey: string;
    }>(
      `SELECT "payload","scopeType","idempotencyKey" FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`,
      [PATIENT_PASSWORD_RESET, p.patientId],
    );
    expect(ob).toHaveLength(1);
    expect(ob[0]!.payload).toEqual({ patientId: p.patientId });
    expect(ob[0]!.scopeType).toBe('PROVINCE');
    for (const secret of [NEW_PASSWORD, t.token, t.code, p.cnic, p.phone])
      expect(
        await dbContains(
          secret,
          ALL_TABLES.filter(
            (x) => x !== 'PatientCredential' || secret === p.cnic,
          ),
        ),
      ).toBe(false);
  });
  it('the old password stops working and the new one signs in, even straight after a lock', async () => {
    const p = await active();
    await admin.query(
      `UPDATE "PatientCredential" SET "lockedUntil" = $2 WHERE "patientId" = $1`,
      [p.patientId, new Date(clock.getTime() + 600_000)],
    );
    expect(await login(p.cnic, p.password)).toEqual(FAILED); // locked
    const t = await resetTokenFor(p);
    await reset(t.token, NEW_PASSWORD);
    expect(await login(p.cnic, p.password)).toEqual(FAILED);
    expect((await login(p.cnic, NEW_PASSWORD)).ok).toBe(true);
  });
  it('ends EVERY unrevoked session and refresh token of the patient, with its own audit and event, and keeps earlier reasons', async () => {
    const s1 = await signedIn();
    const s2 = await login(s1.cnic, s1.password);
    const s3 = await login(s1.cnic, s1.password);
    if (!s2.ok || !s3.ok) throw new Error('login failed');
    await logout({ accessToken: s3.accessToken });
    const t = await resetTokenFor(s1);
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({ ok: true });
    const sessions = await sessionsOf(s1.patientId);
    expect(sessions).toHaveLength(3);
    expect(sessions.map((s) => s.revokedAt !== null)).toEqual([
      true,
      true,
      true,
    ]);
    expect(sessions.map((s) => s.revokeReason).sort(compareAsText)).toEqual([
      'LOGOUT',
      'PASSWORD_RESET',
      'PASSWORD_RESET',
    ]);
    for (const r of [s1, s2]) {
      expect((await me(r.accessToken)).ok).toBe(false);
      expect((await refresh(r.refreshToken)).ok).toBe(false);
    }
    const ended = await rows(
      `SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "payload"->>'patientId' = $2 AND "payload"->>'reason' = 'PASSWORD_RESET'`,
      [PATIENT_SESSION_REVOKED, s1.patientId],
    );
    expect(ended).toHaveLength(2);
    expect(await auditReasons('patient.session.revoke', undefined)).toEqual(
      expect.arrayContaining(['SUCCESS:PASSWORD_RESET']),
    );
  });
  it('does not sign the patient in, and a session opened AFTER the reset is not touched', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    await reset(t.token, NEW_PASSWORD);
    expect(await sessionsOf(p.patientId)).toHaveLength(0);
    const r = await login(p.cnic, NEW_PASSWORD);
    expect(r.ok).toBe(true);
    expect((await sessionsOf(p.patientId))[0]!.revokedAt).toBeNull();
  });
  it('a token works once, also when two requests race', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    const results = await Promise.all([
      reset(t.token, 'first-new-synthetic-pass'),
      reset(t.token, 'second-new-synthetic-pass'),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, code: 'RESET_FAILED' },
    ]);
    const winner = results[0]!.ok
      ? 'first-new-synthetic-pass'
      : 'second-new-synthetic-pass';
    expect((await credHash(p.patientId)).passwordHash).toBe(`fake:${winner}`);
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    expect(
      await rows(
        `SELECT 1 FROM "OutboxEvent" WHERE "eventType" = $1 AND "aggregateId" = $2`,
        [PATIENT_PASSWORD_RESET, p.patientId],
      ),
    ).toHaveLength(1);
  });
  it('an expired, unknown or wrong-purpose token gives one generic answer and changes nothing', async () => {
    const p = await active();
    const before = (await credHash(p.patientId)).passwordHash;
    const t = await resetTokenFor(p);
    tick(POLICY.resetTokenValidSeconds + 1);
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    expect(await reset('A'.repeat(43), NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    // a registration SETUP token of another patient
    const pend = await pending();
    const v = await verifyRegistrationOtp(deps(), {
      cnic: pend.cnic,
      code: pend.code,
      correlationId: id(),
    });
    if (!v.ok) throw new Error('verify failed');
    expect(await reset(v.setupToken, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    expect((await credHash(p.patientId)).passwordHash).toBe(before);
    const reasons = await auditReasons('patient.password.reset');
    for (const r of [
      'DENIED:TOKEN_EXPIRED',
      'DENIED:UNKNOWN_TOKEN',
      'DENIED:TOKEN_WRONG_PURPOSE',
    ])
      expect(reasons).toContain(r);
  });
  it('a reset token cannot be used to set up a first password', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    expect(
      await setPatientPassword(
        { ...deps(), hasher },
        {
          setupToken: t.token,
          password: NEW_PASSWORD,
          confirmPassword: NEW_PASSWORD,
          correlationId: id(),
        },
      ),
    ).toEqual({ ok: false, code: 'SETUP_FAILED' });
    expect((await credHash(p.patientId)).passwordHash).toBe(
      `fake:${p.password}`,
    );
  });
  it('a bad new password is explained, does not spend the token, and the patient can retry', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    expect(await reset(t.token, 'short')).toMatchObject({
      ok: false,
      code: 'INVALID_PASSWORD',
      field: 'password',
    });
    expect(
      await reset(t.token, NEW_PASSWORD, 'something-else-entirely'),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_PASSWORD',
      field: 'confirmPassword',
    });
    expect(await reset(t.token, p.cnic)).toMatchObject({
      ok: false,
      code: 'INVALID_PASSWORD',
      field: 'password',
    }); // the CNIC digits themselves
    expect((await tokensOf(p.patientId))[0]!.usedAt).toBeNull();
    expect((await credHash(p.patientId)).passwordHash).toBe(
      `fake:${p.password}`,
    );
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({ ok: true });
  });
  it('an account disabled after the code was verified can no longer be reset', async () => {
    const p = await active();
    const t = await resetTokenFor(p);
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`,
      [p.patientId],
    );
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'RESET_FAILED',
    });
    expect((await credHash(p.patientId)).passwordHash).toBe(
      `fake:${p.password}`,
    );
    expect(await auditReasons('patient.password.reset', p.patientId)).toContain(
      'DENIED:NOT_ELIGIBLE',
    );
  });
  it('is all-or-nothing: if hashing fails, the token, the password, the lock and the sessions are exactly as before', async () => {
    const s = await signedIn();
    await admin.query(
      `UPDATE "PatientCredential" SET "failedAttemptCount" = 2 WHERE "patientId" = $1`,
      [s.patientId],
    );
    const t = await resetTokenFor(s);
    const broken: PasswordHasher = {
      hash: async () => {
        throw new Error('hasher down');
      },
      verify: async () => false,
    };
    await expect(
      reset(t.token, NEW_PASSWORD, NEW_PASSWORD, {}, undefined, broken),
    ).rejects.toThrow('hasher down');
    expect((await tokensOf(s.patientId))[0]!.usedAt).toBeNull();
    expect((await credHash(s.patientId)).passwordHash).toBe(
      `fake:${s.password}`,
    );
    expect((await cred(s.patientId)).failedAttemptCount).toBe(2);
    expect((await sessionsOf(s.patientId))[0]!.revokedAt).toBeNull();
    expect(await reset(t.token, NEW_PASSWORD)).toEqual({ ok: true });
  });
  it('rejects a malformed token, and throttles per client address', async () => {
    expect(await reset('nope', NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    expect(await reset(undefined, NEW_PASSWORD)).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
    });
    const limiter = createMemoryRateLimiter(() => clock);
    const o = {
      limiter,
      limits: {
        ...DEV_PATIENT_REQUEST_LIMITS,
        resetPerClient: 1,
        windowSeconds: 600,
      },
    };
    expect(
      await reset('A'.repeat(43), NEW_PASSWORD, NEW_PASSWORD, o, 'ip-9'),
    ).toEqual({ ok: false, code: 'RESET_FAILED' });
    expect(
      await reset('A'.repeat(43), NEW_PASSWORD, NEW_PASSWORD, o, 'ip-9'),
    ).toEqual({ ok: false, code: 'RATE_LIMITED' });
  });
  it('the whole recovery leaves no CNIC, phone, code, token or password in audit, outbox or session tables', async () => {
    const s = await signedIn();
    const t = await resetTokenFor(s);
    await reset(t.token, NEW_PASSWORD);
    for (const secret of [
      s.cnic,
      s.phone,
      t.code,
      t.token,
      NEW_PASSWORD,
      s.password,
      s.accessToken,
      s.refreshToken,
    ]) {
      expect(
        await dbContains(secret, [
          'AuditEvent',
          'OutboxEvent',
          'PatientSession',
          'PatientRefreshToken',
          'PatientAuthToken',
          'PatientOtpVerification',
        ]),
      ).toBe(false);
    }
  });
});
