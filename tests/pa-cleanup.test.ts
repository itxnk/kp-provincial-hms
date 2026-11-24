// PA-8: abandoned-registration cleanup (report 3.6) against Postgres. Rebuilds the test database from empty like the other database suites.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Client, Pool } from 'pg';
import { TEST_URL, id, resetAndMigrate } from './helpers';
import {
  DEV_PATIENT_AUTH_POLICY,
  MIN_PENDING_RETENTION_SECONDS,
  createSimulatedPatientOtpSender,
  registerPatient,
  removeAbandonedRegistrations,
  runAbandonedRegistrationCleanup,
  setPatientPassword,
  verifyRegistrationOtp,
  type PasswordHasher,
  type PatientAuthDeps,
} from '../src/modules/identity-access';
import {
  DEV_PATIENT_PROTECTION_KEYS,
  findAbandonedPendingPatients,
  patientIdentityLookupHash,
  removePendingPatients,
} from '../src/modules/patient-identity';
import type { SqlDb, TxRunner } from '../src/shared/sql';

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const hasher: PasswordHasher = {
  hash: async (p) => `fake:${p}`,
  verify: async (h, p) => h === `fake:${p}`,
};
const PASSWORD = 'a-long-synthetic-passphrase';
const HOUR = 3600_000;

let admin: Client;
let pool: Pool;
let cn = 0;
let ph = 0;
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

const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) =>
  (await admin.query(q, v)).rows[0] as T;
const count = async (table: string) =>
  Number((await one<{ n: string }>(`SELECT count(*) AS n FROM "${table}"`)).n);
const exists = async (cnic: string) =>
  !!(
    await admin.query(
      `SELECT 1 FROM "PatientIdentity" WHERE "identityLookupHash" = $1`,
      [patientIdentityLookupHash(KEYS, 'CNIC', cnic)],
    )
  ).rowCount;
const deps = (at: Date): PatientAuthDeps => ({
  db: runner,
  keys: KEYS,
  policy: { ...DEV_PATIENT_AUTH_POLICY },
  now: () => at,
});

/** Registers a patient as if the request arrived `ageHours` ago. Returns the CNIC and the code that was "sent". */
async function registerAged(ageHours: number) {
  const at = new Date(Date.now() - ageHours * HOUR);
  const cnic = String(1730500100000 + ++cn);
  const phone = `+9230${String(20000000 + ++ph)}`;
  const r = await registerPatient(
    { ...deps(at), sender },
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
  return {
    cnic,
    phone,
    at,
    code: [...sender.messages].reverse().find((m) => m.phone === phone)!.code,
  };
}
const DAY = DEV_PATIENT_AUTH_POLICY.pendingRetentionSeconds;
const run = (
  retentionSeconds = DAY,
  batchSize?: number,
  correlationId = id(),
) =>
  removeAbandonedRegistrations(
    { db: runner },
    { retentionSeconds, batchSize, correlationId },
  );

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 8 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});
beforeEach(async () => {
  // Every test starts from an empty patient world (the audit table is append-only and is kept).
  await admin.query(
    `DELETE FROM "PatientAuthToken"; DELETE FROM "PatientOtpVerification"; DELETE FROM "PatientRefreshToken"; DELETE FROM "PatientSession"; DELETE FROM "PatientCredential"; DELETE FROM "PatientIdentity"; DELETE FROM "Patient";`,
  );
});

describe('removeAbandonedRegistrations', () => {
  it('the policy retention is 24 hours and the floor is one hour', () => {
    expect(DAY).toBe(24 * 3600);
    expect(MIN_PENDING_RETENTION_SECONDS).toBe(3600);
  });

  it('removes a pending registration older than the retention period with its OTP rows, and keeps a recent one', async () => {
    const old = await registerAged(25);
    const fresh = await registerAged(23);
    expect(await count('PatientOtpVerification')).toBe(2);
    const r = await run();
    expect(r).toEqual({ ok: true, removed: 1, more: false });
    expect(await exists(old.cnic)).toBe(false);
    expect(await exists(fresh.cnic)).toBe(true);
    expect(await count('Patient')).toBe(1);
    expect(await count('PatientOtpVerification')).toBe(1);
  });

  it('removes the setup token of an abandoned registration that verified its code but never set a password', async () => {
    const p = await registerAged(30);
    const v = await verifyRegistrationOtp(deps(p.at), {
      cnic: p.cnic,
      code: p.code,
      correlationId: id(),
    });
    expect(v.ok).toBe(true);
    expect(await count('PatientAuthToken')).toBe(1);
    expect((await run()).ok).toBe(true);
    expect(await count('PatientAuthToken')).toBe(0);
    expect(await count('Patient')).toBe(0);
  });

  it('never touches an ACTIVE patient, however old', async () => {
    const p = await registerAged(48);
    const v = await verifyRegistrationOtp(deps(p.at), {
      cnic: p.cnic,
      code: p.code,
      correlationId: id(),
    });
    if (!v.ok) throw new Error('verify failed');
    const s = await setPatientPassword(
      { ...deps(p.at), hasher },
      {
        setupToken: v.setupToken,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        correlationId: id(),
      },
    );
    expect(s.ok).toBe(true);
    expect(await run()).toEqual({ ok: true, removed: 0, more: false });
    expect(await exists(p.cnic)).toBe(true);
    expect(await count('PatientCredential')).toBe(1);
  });

  it('never touches a DISABLED patient or a hospital-created patient (portalStatus NULL)', async () => {
    const dis = await registerAged(48);
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = (SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1)`,
      [patientIdentityLookupHash(KEYS, 'CNIC', dis.cnic)],
    );
    const hospitalCnic = '1730599999991';
    const pid = id();
    await admin.query(
      `INSERT INTO "Patient"("patientId","fullName","identityStatus","recordStatus","createdAt","updatedAt") VALUES ($1,'Hospital Created','PENDING','ACTIVE', now() - interval '90 days', now())`,
      [pid],
    );
    await admin.query(
      `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt")
       VALUES ($1,$2,'CNIC',$3,$4,'PENDING','MANUAL',now())`,
      [
        id(),
        pid,
        Buffer.from('x'),
        patientIdentityLookupHash(KEYS, 'CNIC', hospitalCnic),
      ],
    );
    expect(await run()).toEqual({ ok: true, removed: 0, more: false });
    expect(await exists(dis.cnic)).toBe(true);
    expect(await exists(hospitalCnic)).toBe(true);
  });

  it('never removes a PENDING patient that has a credential or a session', async () => {
    const p = await registerAged(48);
    const pid = (
      await one<{ patientId: string }>(
        `SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`,
        [patientIdentityLookupHash(KEYS, 'CNIC', p.cnic)],
      )
    ).patientId;
    await admin.query(
      `INSERT INTO "PatientCredential"("patientCredentialId","patientId","passwordHash","hashAlgorithm","passwordChangedAt","updatedAt") VALUES ($1,$2,'h','argon2id',now(),now())`,
      [id(), pid],
    );
    expect(await run()).toEqual({ ok: true, removed: 0, more: false });
    expect(await exists(p.cnic)).toBe(true);
  });

  it('lets the CNIC register again after its abandoned row was removed', async () => {
    const p = await registerAged(30);
    await run();
    const again = await registerPatient(
      { ...deps(new Date()), sender },
      {
        cnic: p.cnic,
        fullName: 'Synthetic Patient',
        phone: p.phone,
        dateOfBirth: '1990-05-17',
        genderCode: 'FEMALE',
        address: 'House 1, Peshawar',
        correlationId: id(),
      },
    );
    expect(again.ok).toBe(true);
    expect(await exists(p.cnic)).toBe(true);
  });

  it('writes ONE SYSTEM audit event with counts only (no CNIC, phone, name or id)', async () => {
    const a = await registerAged(30);
    await registerAged(31);
    const corr = id(); // the audit table is append-only and shared by the tests: look only at this run's event
    await run(DAY, undefined, corr);
    const ev = await admin.query(
      `SELECT "actorType","scopeType","outcome","resourceId","changeSummary"::text AS cs FROM "AuditEvent" WHERE "actionCode" = 'patient.registration.cleanup' AND "correlationId" = $1`,
      [corr],
    );
    expect(ev.rowCount).toBe(1);
    const e = ev.rows[0];
    expect(e).toMatchObject({
      actorType: 'SYSTEM',
      scopeType: 'SYSTEM',
      outcome: 'SUCCESS',
      resourceId: null,
    });
    expect(JSON.parse(e.cs)).toEqual({ removed: 2, retentionSeconds: DAY });
    expect(JSON.stringify(e)).not.toContain(a.cnic);
    expect(JSON.stringify(e)).not.toContain('Synthetic');
  });

  it('writes no audit event when there is nothing to remove', async () => {
    await registerAged(1);
    const corr = id();
    await run(DAY, undefined, corr);
    expect(
      Number(
        (
          await one<{ n: string }>(
            `SELECT count(*) AS n FROM "AuditEvent" WHERE "correlationId" = $1`,
            [corr],
          )
        ).n,
      ),
    ).toBe(0);
  });

  it.each([0, -5, 3599, Number.NaN])(
    'rejects a retention of %s and deletes nothing',
    async (seconds) => {
      await registerAged(500);
      expect(await run(seconds)).toEqual({ ok: false, code: 'INVALID_INPUT' });
      expect(await count('Patient')).toBe(1);
    },
  );

  it.each([0, -1, 1.5, 1001])('rejects a batch size of %s', async (size) => {
    expect(await run(DAY, size)).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });

  it('accepts the one-hour floor', async () => {
    await registerAged(2);
    expect(await run(MIN_PENDING_RETENTION_SECONDS)).toEqual({
      ok: true,
      removed: 1,
      more: false,
    });
  });

  it('works in batches: `more` stays true until the last one', async () => {
    for (let i = 0; i < 5; i++) await registerAged(30);
    expect(await run(DAY, 2)).toEqual({ ok: true, removed: 2, more: true });
    expect(await run(DAY, 2)).toEqual({ ok: true, removed: 2, more: true });
    expect(await run(DAY, 2)).toEqual({ ok: true, removed: 1, more: false });
    expect(await count('Patient')).toBe(0);
  });

  it('two runs at the same time remove each patient exactly once and neither fails', async () => {
    for (let i = 0; i < 6; i++) await registerAged(30);
    const [a, b] = await Promise.all([run(), run()]);
    expect(a.ok && b.ok).toBe(true);
    const total = (a.ok ? a.removed : 0) + (b.ok ? b.removed : 0);
    expect(total).toBe(6);
    expect(await count('Patient')).toBe(0);
    expect(await count('PatientIdentity')).toBe(0);
  });
});

describe('runAbandonedRegistrationCleanup (the loop behind `pa:cleanup` and the cron endpoint, C-2)', () => {
  const loop = (maxRounds: number, batchSize?: number, retentionSeconds = DAY) =>
    runAbandonedRegistrationCleanup({ db: runner }, { retentionSeconds, maxRounds, batchSize, newCorrelationId: id });

  it('repeats batches until nothing is due and reports the total', async () => {
    for (let i = 0; i < 5; i++) await registerAged(30);
    await registerAged(2); // recent: stays
    expect(await loop(10, 2)).toEqual({ removed: 5, rounds: 3, more: false });
    expect(await count('Patient')).toBe(1);
  });

  it('stops at the round limit and says more is due; the next call finishes the job', async () => {
    for (let i = 0; i < 5; i++) await registerAged(30);
    expect(await loop(2, 2)).toEqual({ removed: 4, rounds: 2, more: true });
    expect(await loop(2, 2)).toEqual({ removed: 1, rounds: 1, more: false });
    expect(await count('Patient')).toBe(0);
  });

  it('with nothing due it does one round and removes nothing', async () => {
    expect(await loop(10)).toEqual({ removed: 0, rounds: 1, more: false });
  });

  it('throws on a retention below the one-hour floor and removes nothing', async () => {
    await registerAged(30);
    await expect(loop(3, undefined, 60)).rejects.toThrow(/at least 3600/);
    expect(await count('Patient')).toBe(1);
  });
});

// The cleanup protects non-PENDING patients in TWO places (the lookup query and the delete statements), so the command-level tests above
// cannot tell if one layer is broken: the other still saves the data. Each layer is therefore tested on its own here.
describe('the two M03 protections, each on its own', () => {
  const pidOf = async (cnic: string) =>
    (
      await one<{ patientId: string }>(
        `SELECT "patientId" FROM "PatientIdentity" WHERE "identityLookupHash" = $1`,
        [patientIdentityLookupHash(KEYS, 'CNIC', cnic)],
      )
    ).patientId;
  async function oneOfEach() {
    const pending = await registerAged(48);
    const disabled = await registerAged(48);
    const active = await registerAged(48);
    const [pendingId, disabledId, activeId] = [
      await pidOf(pending.cnic),
      await pidOf(disabled.cnic),
      await pidOf(active.cnic),
    ];
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'DISABLED' WHERE "patientId" = $1`,
      [disabledId],
    );
    await admin.query(
      `UPDATE "Patient" SET "portalStatus" = 'ACTIVE' WHERE "patientId" = $1`,
      [activeId],
    );
    const nullId = id();
    await admin.query(
      `INSERT INTO "Patient"("patientId","fullName","identityStatus","recordStatus","createdAt","updatedAt") VALUES ($1,'Hospital Created','PENDING','ACTIVE', now() - interval '90 days', now())`,
      [nullId],
    );
    await admin.query(
      `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'PENDING','MANUAL',now())`,
      [
        id(),
        nullId,
        Buffer.from('x'),
        patientIdentityLookupHash(KEYS, 'CNIC', '1730599999992'),
      ],
    );
    return { pendingId, disabledId, activeId, nullId };
  }

  it('the lookup returns only PENDING patients, whatever else is old and has no credential', async () => {
    const p = await oneOfEach();
    const found = await runner.transaction((tx) =>
      findAbandonedPendingPatients(tx, new Date(Date.now() - DAY * 1000), 100),
    );
    expect(found).toEqual([p.pendingId]);
  });

  it('the delete statements refuse a patient that is not PENDING, even if handed its id', async () => {
    const p = await oneOfEach();
    const removed = await runner.transaction((tx) =>
      removePendingPatients(tx, [p.disabledId, p.activeId, p.nullId]),
    );
    expect(removed).toBe(0);
    expect(await count('Patient')).toBe(4);
    expect(await count('PatientIdentity')).toBe(4);
  });

  it('the patient delete has its own PENDING check: a non-PENDING patient with no identity row is refused too', async () => {
    const p = await oneOfEach();
    // Without an identity row the identity delete has nothing to protect the patient: only the status check in the patient delete is left.
    await admin.query(`DELETE FROM "PatientIdentity" WHERE "patientId" = $1`, [p.nullId]);
    const removed = await runner.transaction((tx) => removePendingPatients(tx, [p.nullId]));
    expect(removed).toBe(0);
    expect(await count('Patient')).toBe(4);
    expect(await count('PatientIdentity')).toBe(3);
  });

  it('the delete statements do remove a PENDING patient and its identity row', async () => {
    const p = await oneOfEach();
    const removed = await runner.transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `DELETE FROM "PatientAuthToken" WHERE "patientId" = $1::uuid`,
        p.pendingId,
      );
      await tx.$executeRawUnsafe(
        `DELETE FROM "PatientOtpVerification" WHERE "patientId" = $1::uuid`,
        p.pendingId,
      );
      return removePendingPatients(tx, [p.pendingId]);
    });
    expect(removed).toBe(1);
    expect(await count('Patient')).toBe(3);
  });
});
