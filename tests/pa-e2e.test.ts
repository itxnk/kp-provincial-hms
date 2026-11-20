// PA-8: the patient API end to end, through the REAL route handlers, the REAL commands and Postgres (nothing stubbed except the password hasher,
// which is a fast fake, and the SMS sender, which is the simulated one). Proves what the stubbed pa-api suite cannot: the HTTP layer and the
// commands agree on the whole journey, and no secret reaches the database in the clear, a log line or a response it should not be in.
// Rebuilds the test database from empty like the other database suites.
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createHash } from 'node:crypto';
import { Client, Pool } from 'pg';
import { TEST_URL, id, resetAndMigrate } from './helpers';
import {
  DEV_PATIENT_AUTH_POLICY,
  claimPatientAccount,
  forgotPatientPassword,
  getCurrentPatient,
  loginPatientWithPassword,
  logoutPatient,
  lookupPatient,
  refreshPatientSession,
  registerPatient,
  requestPatientLoginOtp,
  resendRegistrationOtp,
  resetPatientPassword,
  setPatientPassword,
  verifyAssistedRecovery,
  verifyForgotPasswordOtp,
  verifyPatientLoginOtp,
  verifyRegistrationOtp,
  createSimulatedPatientOtpSender,
  type PasswordHasher,
} from '../src/modules/identity-access';
import {
  DEV_PATIENT_PROTECTION_KEYS,
  patientIdentityLookupHash,
} from '../src/modules/patient-identity';
import {
  createPatientApi,
  type ApiLogEntry,
  type PatientApiCommands,
} from '../src/lib/patient-api/handlers';
import { refreshCookieName } from '../src/lib/patient-api/http';
import type { SqlDb, TxRunner } from '../src/shared/sql';

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const ORIGIN = 'http://localhost:3000';
// A fast fake that, like a real hasher, does NOT keep the password in its output (a `fake:${password}` hash would trip the plaintext check below).
const fakeHash = (p: string) =>
  `fake:${createHash('sha256').update(p).digest('hex')}`;
const hasher: PasswordHasher = {
  hash: async (p) => fakeHash(p),
  verify: async (h, p) => h === fakeHash(p),
};
const PASSWORD = 'a-long-synthetic-passphrase';
const NEW_PASSWORD = 'another-long-synthetic-passphrase';
const COOKIE = refreshCookieName(false);

let admin: Client;
let pool: Pool;
let clock = new Date();
let cn = 0;
let ph = 0;
const logs: ApiLogEntry[] = [];
const sender = createSimulatedPatientOtpSender(() => {});

const asSql = (c: { query: Client['query'] }): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) =>
    (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) =>
    (await c.query(q, v)).rows) as SqlDb['$queryRawUnsafe'],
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

const commands: PatientApiCommands = {
  lookupPatient,
  registerPatient,
  resendRegistrationOtp,
  verifyRegistrationOtp,
  setPatientPassword,
  loginPatientWithPassword,
  requestPatientLoginOtp,
  verifyPatientLoginOtp,
  refreshPatientSession,
  logoutPatient,
  getCurrentPatient,
  forgotPatientPassword,
  verifyForgotPasswordOtp,
  verifyAssistedRecovery,
  resetPatientPassword,
  claimPatientAccount,
};
const api = () =>
  createPatientApi({
    commands,
    base: {
      db: runner,
      keys: KEYS,
      policy: { ...DEV_PATIENT_AUTH_POLICY },
      now: () => clock,
    },
    sender,
    hasher,
    sessionSecret: 'x'.repeat(40),
    allowedOrigins: [ORIGIN],
    secureCookies: false,
    log: (e) => logs.push(e),
    now: () => clock,
  });
let A = api();

type Res = { status: number; body: any; cookies: string[]; text: string };
async function call(
  handler: (r: Request) => Promise<Response>,
  path: string,
  opts: {
    method?: 'POST' | 'GET';
    body?: unknown;
    bearer?: string;
    cookie?: string;
    origin?: string | null;
  } = {},
): Promise<Res> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': '203.0.113.7',
  };
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  if (opts.cookie) headers.cookie = `${COOKIE}=${opts.cookie}`;
  const res = await handler(
    new Request(`http://localhost:3000/api/v1/${path}`, {
      method: opts.method ?? 'POST',
      headers,
      body: opts.method === 'GET' ? undefined : JSON.stringify(opts.body ?? {}),
    }),
  );
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    cookies: res.headers.getSetCookie(),
    text,
  };
}
const refreshOf = (r: Res) =>
  decodeURIComponent(
    r.cookies
      .find((c) => c.startsWith(`${COOKIE}=`))!
      .split(';')[0]!
      .slice(COOKIE.length + 1),
  );

const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) =>
  (await admin.query(q, v)).rows[0] as T;
const lastCode = (phone: string) =>
  [...sender.messages].reverse().find((m) => m.phone === phone)!.code;
const advance = (seconds: number) => {
  clock = new Date(clock.getTime() + seconds * 1000);
};

interface Person {
  cnic: string;
  phone: string;
  code: string;
  setupToken?: string;
}
const newPerson = (): Person => ({
  cnic: String(1730600100000 + ++cn),
  phone: `+9230${String(30000000 + ++ph)}`,
  code: '',
});
const registerBody = (p: Person) => ({
  cnic: p.cnic,
  fullName: 'Synthetic Patient',
  phone: p.phone,
  dateOfBirth: '1990-05-17',
  genderCode: 'FEMALE',
  address: 'House 1, Peshawar',
});
const statusOf = async (cnic: string) =>
  (
    await one<{ portalStatus: string | null }>(
      `SELECT p."portalStatus" FROM "Patient" p JOIN "PatientIdentity" i USING("patientId") WHERE i."identityLookupHash" = $1`,
      [patientIdentityLookupHash(KEYS, 'CNIC', cnic)],
    )
  ).portalStatus;

/** Register + verify + set password, all through the routes. Leaves the patient ACTIVE. */
async function activePatient(): Promise<Person> {
  const p = newPerson();
  expect(
    (await call(A.register, 'patients/register', { body: registerBody(p) }))
      .status,
  ).toBe(200);
  p.code = lastCode(p.phone);
  const v = await call(A.otpVerify, 'otp/verify', {
    body: { cnic: p.cnic, code: p.code },
  });
  expect(v.status).toBe(200);
  p.setupToken = v.body.data.setupToken;
  const s = await call(A.setPassword, 'auth/set-password', {
    body: {
      setupToken: p.setupToken,
      password: PASSWORD,
      confirmPassword: PASSWORD,
    },
  });
  expect(s.status).toBe(200);
  advance(120);
  return p;
}
const login = (p: Person, password = PASSWORD) =>
  call(A.login, 'auth/login', { body: { cnic: p.cnic, password } });

/** Every value that must never be stored in the clear or written to a log, gathered while the tests run. */
const secrets = new Set<string>();
const spies: Array<ReturnType<typeof vi.spyOn>> = [];
const consoleLines: string[] = [];

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});
beforeEach(() => {
  clock = new Date();
  A = api();
  for (const m of ['log', 'error', 'warn', 'info', 'debug'] as const)
    spies.push(
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        consoleLines.push(
          a
            .map((x) =>
              typeof x === 'string'
                ? x
                : JSON.stringify(x, (_k, v) =>
                    v instanceof Error
                      ? { name: v.name, message: v.message, stack: v.stack }
                      : v,
                  ),
            )
            .join(' '),
        );
      }),
    );
});
afterEach(() => {
  spies.splice(0).forEach((s) => s.mockRestore());
});

describe('the whole journey through the real routes', () => {
  it('lookup, register, verify, set password, login, me, refresh, logout', async () => {
    const p = newPerson();
    expect(
      await call(A.lookup, 'patients/lookup', { body: { cnic: p.cnic } }),
    ).toMatchObject({
      status: 200,
      body: { ok: true, data: { proceed: true } },
    });
    const reg = await call(A.register, 'patients/register', {
      body: registerBody(p),
    });
    expect(reg).toMatchObject({
      status: 200,
      body: {
        ok: true,
        data: { otpValidSeconds: 300, resendCooldownSeconds: 60 },
      },
    });
    expect(await statusOf(p.cnic)).toBe('PENDING');
    p.code = lastCode(p.phone);
    expect(p.code).toMatch(/^\d{6}$/);

    // A pending patient cannot sign in.
    expect((await login(p)).status).toBe(401);

    const v = await call(A.otpVerify, 'otp/verify', {
      body: { cnic: p.cnic, code: p.code },
    });
    expect(v.status).toBe(200);
    const setup = v.body.data.setupToken as string;
    secrets.add(p.code);
    secrets.add(setup);
    expect(await statusOf(p.cnic)).toBe('PENDING'); // verifying the phone is not activation
    const s = await call(A.setPassword, 'auth/set-password', {
      body: {
        setupToken: setup,
        password: PASSWORD,
        confirmPassword: PASSWORD,
      },
    });
    expect(s.status).toBe(200);
    expect(s.cookies).toEqual([]); // set-password creates NO session (report 3.5)
    expect(await statusOf(p.cnic)).toBe('ACTIVE');

    const l = await login(p);
    expect(l.status).toBe(200);
    const access = l.body.data.accessToken as string;
    const refresh = refreshOf(l);
    secrets.add(access);
    secrets.add(refresh);
    expect(l.text).not.toContain(refresh); // the refresh token is in the cookie only
    expect(l.cookies[0]).toMatch(/HttpOnly/);
    expect(l.cookies[0]).toMatch(/SameSite=Strict/);

    const me = await call(A.me, 'auth/me', { method: 'GET', bearer: access });
    expect(me).toMatchObject({
      status: 200,
      body: { ok: true, data: { authMethod: 'PASSWORD' } },
    });
    expect(me.text).not.toContain(p.cnic);
    expect(me.text).not.toContain(p.phone);

    const r1 = await call(A.refresh, 'auth/refresh', { cookie: refresh });
    expect(r1.status).toBe(200);
    const refresh2 = refreshOf(r1);
    expect(refresh2).not.toBe(refresh);
    secrets.add(refresh2);

    // Reusing the OLD refresh token is theft: refused, and it ends the whole session, so even the new token is dead.
    expect(
      (await call(A.refresh, 'auth/refresh', { cookie: refresh })).status,
    ).toBe(401);
    expect(
      (await call(A.refresh, 'auth/refresh', { cookie: refresh2 })).status,
    ).toBe(401);

    // A fresh login, then logout kills it.
    const l2 = await login(p);
    const out = await call(A.logout, 'auth/logout', {
      bearer: l2.body.data.accessToken,
      cookie: refreshOf(l2),
    });
    expect(out.status).toBe(200);
    expect(out.cookies[0]).toMatch(/Max-Age=0/);
    expect(
      (
        await call(A.me, 'auth/me', {
          method: 'GET',
          bearer: l2.body.data.accessToken,
        })
      ).status,
    ).toBe(401);
    expect(
      (await call(A.refresh, 'auth/refresh', { cookie: refreshOf(l2) })).status,
    ).toBe(401);
  });

  it('OTP login (report 3.7) gives a session without a password', async () => {
    const p = await activePatient();
    expect(
      (
        await call(A.loginOtpRequest, 'auth/login/otp/request', {
          body: { cnic: p.cnic },
        })
      ).status,
    ).toBe(200);
    const code = lastCode(p.phone);
    const v = await call(A.loginOtpVerify, 'auth/login/otp/verify', {
      body: { cnic: p.cnic, code },
    });
    expect(v.status).toBe(200);
    const me = await call(A.me, 'auth/me', {
      method: 'GET',
      bearer: v.body.data.accessToken,
    });
    expect(me.body.data.authMethod).toBe('OTP');
  });

  it('password recovery: old sessions die, the old password stops working, the new one works', async () => {
    const p = await activePatient();
    const l = await login(p);
    const access = l.body.data.accessToken as string;
    const refresh = refreshOf(l);
    expect(
      (await call(A.me, 'auth/me', { method: 'GET', bearer: access })).status,
    ).toBe(200);

    advance(120);
    expect(
      (
        await call(A.forgot, 'auth/forgot-password', {
          body: { cnic: p.cnic, phone: p.phone },
        })
      ).status,
    ).toBe(200);
    const code = lastCode(p.phone);
    const v = await call(A.forgotVerify, 'auth/forgot-password/verify', {
      body: { cnic: p.cnic, code },
    });
    expect(v.status).toBe(200);
    const resetToken = v.body.data.resetToken as string;
    secrets.add(resetToken);
    expect(
      (
        await call(A.reset, 'auth/reset-password', {
          body: {
            resetToken,
            password: NEW_PASSWORD,
            confirmPassword: NEW_PASSWORD,
          },
        })
      ).status,
    ).toBe(200);

    expect(
      (await call(A.me, 'auth/me', { method: 'GET', bearer: access })).status,
    ).toBe(401); // old access token
    expect(
      (await call(A.refresh, 'auth/refresh', { cookie: refresh })).status,
    ).toBe(401); // old refresh token
    expect((await login(p, PASSWORD)).status).toBe(401);
    expect((await login(p, NEW_PASSWORD)).status).toBe(200);
    // The reset token is single use.
    expect(
      (
        await call(A.reset, 'auth/reset-password', {
          body: { resetToken, password: PASSWORD, confirmPassword: PASSWORD },
        })
      ).status,
    ).toBe(400);
  });
});

describe('protected API without a valid session is rejected (report 8)', () => {
  it.each([
    ['no credentials', undefined],
    ['garbage', 'not-a-token'],
    ['an empty-looking token', 'a.b.c'],
  ])('auth/me with %s', async (_n, bearer) => {
    const r = await call(A.me, 'auth/me', { method: 'GET', bearer });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('a refresh token is not an access token', async () => {
    const p = await activePatient();
    const l = await login(p);
    expect(
      (await call(A.me, 'auth/me', { method: 'GET', bearer: refreshOf(l) }))
        .status,
    ).toBe(401);
  });

  it('an access token from another signing secret is rejected', async () => {
    const p = await activePatient();
    const l = await login(p);
    const other = createPatientApi({
      ...{
        commands,
        base: {
          db: runner,
          keys: KEYS,
          policy: { ...DEV_PATIENT_AUTH_POLICY },
          now: () => clock,
        },
        sender,
        hasher,
        allowedOrigins: [ORIGIN],
        secureCookies: false,
        now: () => clock,
      },
      sessionSecret: 'y'.repeat(40),
    });
    expect(
      (
        await call(other.me, 'auth/me', {
          method: 'GET',
          bearer: l.body.data.accessToken,
        })
      ).status,
    ).toBe(401);
  });

  it('an access token stops working when its session is revoked in the database', async () => {
    const p = await activePatient();
    const l = await login(p);
    await admin.query(
      `UPDATE "PatientSession" SET "revokedAt" = now(), "revokeReason" = 'TEST' WHERE "patientId" = (SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1)`,
      [patientIdentityLookupHash(KEYS, 'CNIC', p.cnic)],
    );
    expect(
      (
        await call(A.me, 'auth/me', {
          method: 'GET',
          bearer: l.body.data.accessToken,
        })
      ).status,
    ).toBe(401);
  });

  it('an access token stops working when the patient is DISABLED', async () => {
    const p = await activePatient();
    const l = await login(p);
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = (SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1)`,
      [patientIdentityLookupHash(KEYS, 'CNIC', p.cnic)],
    );
    expect(
      (
        await call(A.me, 'auth/me', {
          method: 'GET',
          bearer: l.body.data.accessToken,
        })
      ).status,
    ).toBe(401);
  });

  it('a request from a browser origin that is not allowed never reaches a command', async () => {
    const r = await call(A.login, 'auth/login', {
      body: { cnic: '1', password: 'x' },
      origin: 'https://evil.example',
    });
    expect(r.status).toBe(403);
    expect(r.cookies).toEqual([]);
  });
});

describe('sign-in failures are indistinguishable (report 3.1, 3.7)', () => {
  it('unknown CNIC, wrong password, PENDING and DISABLED patients get the same status and the same body (except the request id)', async () => {
    const active = await activePatient();
    const pending = newPerson();
    await call(A.register, 'patients/register', {
      body: registerBody(pending),
    });
    const disabled = await activePatient();
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = (SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1)`,
      [patientIdentityLookupHash(KEYS, 'CNIC', disabled.cnic)],
    );
    const attempts = [
      await login(newPerson()), // unknown
      await login(active, 'wrong-password-value'),
      await login(pending, PASSWORD),
      await login(disabled, PASSWORD),
    ];
    const shape = (r: Res) =>
      JSON.stringify({
        s: r.status,
        c: r.body.error.code,
        m: r.body.error.message,
      });
    expect(new Set(attempts.map(shape)).size).toBe(1);
    expect(attempts[0]!.status).toBe(401);
    expect(attempts.every((r) => r.cookies.length === 0)).toBe(true);
  });

  it('a patient locked after repeated wrong passwords is refused even with the right password', async () => {
    const p = await activePatient();
    for (let i = 0; i < DEV_PATIENT_AUTH_POLICY.maxFailedAttempts; i++)
      await login(p, 'wrong-password-value');
    const r = await login(p, PASSWORD);
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('AUTHENTICATION_FAILED');
  });
});

describe('two simultaneous registrations of one CNIC over HTTP (report 8)', () => {
  it('create exactly one patient: one caller gets the normal answer, the other is told the CNIC is registered', async () => {
    const p = newPerson();
    const other = {
      ...registerBody(p),
      phone: `+9230${String(39000000 + ++ph)}`,
      fullName: 'Second Caller',
    };
    const [a, b] = await Promise.all([
      call(A.register, 'patients/register', { body: registerBody(p) }),
      call(A.register, 'patients/register', { body: other }),
    ]);
    expect([a.status, b.status].filter((x) => x === 200)).toHaveLength(1);
    const loser = a.status === 200 ? b : a;
    expect(loser.status).toBe(409);
    expect(loser.body.error?.code ?? loser.body.code).toBe('CNIC_ALREADY_REGISTERED');
    const n = await one<{ n: string }>(
      `SELECT count(*) AS n FROM "PatientIdentity" WHERE "identityLookupHash" = $1`,
      [patientIdentityLookupHash(KEYS, 'CNIC', p.cnic)],
    );
    expect(Number(n.n)).toBe(1);
  });

  it('two patients may share a phone number when their CNICs differ', async () => {
    const a = newPerson();
    const b = { ...newPerson(), phone: a.phone };
    expect(
      (await call(A.register, 'patients/register', { body: registerBody(a) }))
        .status,
    ).toBe(200);
    advance(120);
    expect(
      (await call(A.register, 'patients/register', { body: registerBody(b) }))
        .status,
    ).toBe(200);
    expect(await statusOf(a.cnic)).toBe('PENDING');
    expect(await statusOf(b.cnic)).toBe('PENDING');
  });
});

describe('no secret is stored in the clear or written to a log (report 7, 8)', () => {
  it('passwords, OTP codes, setup/reset/refresh/access tokens are not in any patient table, audit or outbox row', async () => {
    // Everything above already ran; add one more full flow here so this test stands alone.
    const p = await activePatient();
    const l = await login(p);
    secrets.add(PASSWORD);
    secrets.add(NEW_PASSWORD);
    secrets.add(p.code);
    secrets.add(p.setupToken!);
    secrets.add(l.body.data.accessToken);
    secrets.add(refreshOf(l));
    for (const m of sender.messages) secrets.add(m.code);
    const tables = [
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
    const dump = (
      await Promise.all(
        tables.map(async (t) =>
          (
            await admin.query(`SELECT row_to_json(x)::text AS j FROM "${t}" x`)
          ).rows
            .map((r) => r.j)
            .join('\n'),
        ),
      )
    ).join('\n');
    // The long ones are unique enough to search for directly; a 6-digit code is only searched as a quoted JSON value, so a random digit run elsewhere is not a false alarm.
    for (const s of secrets) {
      if (/^\d{6}$/.test(s)) {
        expect(
          dump,
          `OTP ${s.length} digits stored as a JSON string`,
        ).not.toContain(`"${s}"`);
        expect(dump).not.toContain(Buffer.from(s).toString('hex'));
      } else {
        expect(dump).not.toContain(s);
        expect(dump).not.toContain(Buffer.from(s).toString('hex'));
      }
    }
    // The password column holds the hasher's output, never the password.
    const cred = await one<{ passwordHash: string }>(
      `SELECT "passwordHash" FROM "PatientCredential" LIMIT 1`,
    );
    expect(cred.passwordHash).not.toBe(PASSWORD);
    // The OTP column is a keyed hash, and it is not the code.
    const otp = await one<{ otpHash: Buffer }>(
      `SELECT "otpHash" FROM "PatientOtpVerification" ORDER BY "createdAt" DESC LIMIT 1`,
    );
    expect(otp.otpHash.length).toBe(32);
  });

  it('the CNIC, phone, password, code and tokens never reach the console or the API log, on success, on failure or on a crash', async () => {
    const p = newPerson();
    await call(A.register, 'patients/register', { body: registerBody(p) });
    p.code = lastCode(p.phone);
    const v = await call(A.otpVerify, 'otp/verify', {
      body: { cnic: p.cnic, code: p.code },
    });
    await call(A.setPassword, 'auth/set-password', {
      body: {
        setupToken: v.body.data.setupToken,
        password: PASSWORD,
        confirmPassword: PASSWORD,
      },
    });
    const l = await login(p);
    await login(p, 'wrong-password-value');
    await call(A.me, 'auth/me', {
      method: 'GET',
      bearer: l.body.data.accessToken,
    });
    await call(A.refresh, 'auth/refresh', { cookie: refreshOf(l) });
    // A crash inside a command: its message holds every secret, and none of it may be logged.
    const crashing = createPatientApi({
      commands: {
        ...commands,
        loginPatientWithPassword: async () => {
          throw new Error(
            `boom cnic=${p.cnic} phone=${p.phone} password=${PASSWORD} code=${p.code}`,
          );
        },
      },
      base: { db: runner, keys: KEYS, policy: { ...DEV_PATIENT_AUTH_POLICY } },
      sender,
      hasher,
      sessionSecret: 'x'.repeat(40),
      allowedOrigins: [ORIGIN],
      secureCookies: false,
      log: (e) => logs.push(e),
    });
    const crash = await call(crashing.login, 'auth/login', {
      body: { cnic: p.cnic, password: PASSWORD },
    });
    expect(crash.status).toBe(500);
    expect(crash.text).not.toContain(p.cnic);

    const everything = [...consoleLines, JSON.stringify(logs)].join('\n');
    for (const s of [
      p.cnic,
      p.phone,
      PASSWORD,
      p.code,
      v.body.data.setupToken,
      l.body.data.accessToken,
      refreshOf(l),
      'Synthetic Patient',
      'House 1',
    ])
      expect(everything).not.toContain(s);
    // The log entries that exist are the fixed shape: ids and names only.
    for (const e of logs)
      expect(
        Object.keys(e).every((k) =>
          [
            'correlationId',
            'route',
            'event',
            'errorName',
            'errorCode',
          ].includes(k),
        ),
      ).toBe(true);
  });
});
