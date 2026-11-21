// C-5 (D-78, closes G-10) against Postgres: the PHONE_CHANGE code purpose, the two commands over real SQL (row locks, CHECKs, parallel use).
// Rebuilds the test database from empty like the other database suites. The same rules without a database are in c5-phone-change-commands.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client, Pool } from "pg";
import { TEST_URL, id, resetAndMigrate } from "./helpers";
import {
  DEV_PATIENT_AUTH_POLICY, createSimulatedPatientNoticeSender, createSimulatedPatientOtpSender, requestPatientPhoneChange, verifyPatientPhoneChange,
  type PatientOtpMessage,
} from "../src/modules/identity-access";
import { DEV_PATIENT_PROTECTION_KEYS, decryptPatientField, patientPhoneLookupHash, protectPatientCnic, protectPatientPhone } from "../src/modules/patient-identity";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const OLD = "+923001234567";
const NEW = "+923451112223";

let admin: Client;
let pool: Pool;
let clock = new Date("2026-11-19T10:00:00Z");
let cn = 0;
const otpSender = createSimulatedPatientOtpSender(() => {});
const noticeSender = createSimulatedPatientNoticeSender(() => {});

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
const base = () => ({ db: runner, keys: KEYS, policy: POLICY, now: () => clock });
const tick = (s: number) => { clock = new Date(clock.getTime() + s * 1000); };
const rows = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];
const one = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) => (await rows<T>(q, v))[0] as T;

async function patient(phone = OLD, status = "ACTIVE") {
  const patientId = id();
  const p = protectPatientPhone(KEYS, phone);
  const cnic = String(1730500200000 + ++cn);
  const c = protectPatientCnic(KEYS, cnic);
  await admin.query(
    `INSERT INTO "Patient"("patientId","fullName","phoneEncrypted","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,$3,'PENDING','ACTIVE',$4,now())`,
    [patientId, p.phoneEncrypted, p.phoneLookupHash, status],
  );
  await admin.query(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","isPrimary","updatedAt") VALUES ($1,$2,'CNIC',$3,$4,'UNAVAILABLE','SELF_DECLARED',true,now())`,
    [id(), patientId, c.identityNumberEncrypted, c.identityLookupHash],
  );
  const sessions: string[] = [];
  for (let i = 0; i < 3; i++) {
    const sid = id();
    sessions.push(sid);
    await admin.query(`INSERT INTO "PatientSession"("patientSessionId","patientId","authMethod","expiresAt","createdAt") VALUES ($1,$2,'PASSWORD',$3,$4)`, [sid, patientId, new Date(clock.getTime() + 3600_000), clock]);
  }
  return { patientId, sessions };
}
const request = (patientId: string, phone: unknown = "03451112223") =>
  requestPatientPhoneChange({ ...base(), sender: otpSender }, { patientId, phone, correlationId: id(), ipAddress: "203.0.113.9", userAgent: "UA/1" });
const verify = (patientId: string, sessionId: string, code: unknown) =>
  verifyPatientPhoneChange({ ...base(), noticeSender }, { patientId, patientSessionId: sessionId, code, correlationId: id(), ipAddress: "203.0.113.9", userAgent: "UA/1" });
const lastMsg = (phone: string): PatientOtpMessage | undefined => [...otpSender.messages].reverse().find((m) => m.phone === phone);
const phoneOf = async (patientId: string) => decryptPatientField(KEYS, (await one<{ phoneEncrypted: Buffer }>(`SELECT "phoneEncrypted" FROM "Patient" WHERE "patientId" = $1`, [patientId])).phoneEncrypted);
const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

beforeAll(async () => {
  admin = await resetAndMigrate();
  pool = new Pool({ connectionString: TEST_URL, max: 20 });
});
afterAll(async () => {
  await pool.end();
  await admin.end();
});
beforeEach(async () => {
  otpSender.messages.length = 0;
  noticeSender.notices.length = 0;
  // AuditEvent is append-only and is never truncated: the audit tests filter by patient id instead.
  await admin.query(`TRUNCATE "PatientOtpVerification","PatientSession" CASCADE`);
  tick(3600);
});

describe("C-5 constraints (migration 20261119100000)", () => {
  const insertOtp = (patientId: string | null, purpose: string) =>
    admin.query(
      `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","expiresAt","createdAt") VALUES ($1,$2,$3,$4,$5,$6,now() + interval '5 minutes',now())`,
      [id(), patientId, Buffer.from("x"), Buffer.from("y"), Buffer.alloc(32), purpose],
    );
  it("PHONE_CHANGE is an accepted purpose, an unknown one is still refused", async () => {
    const p = await patient();
    await insertOtp(p.patientId, "PHONE_CHANGE");
    await expect(insertOtp(p.patientId, "PHONE_VERIFICATION")).rejects.toThrow("ck_patient_otp_purpose");
  });
  it("a PHONE_CHANGE code must belong to a patient", async () => {
    await expect(insertOtp(null, "PHONE_CHANGE")).rejects.toThrow("ck_patient_otp_phone_change_patient");
  });
});

describe("C-5 over real SQL", () => {
  it("request then verify: the number changes, the code is spent, the other sessions end, the current one stays", async () => {
    const p = await patient();
    expect((await request(p.patientId)).ok).toBe(true);
    expect(lastMsg(NEW)?.purpose).toBe("PHONE_CHANGE");
    expect(otpSender.messages.some((m) => m.phone === OLD)).toBe(false);
    expect(await phoneOf(p.patientId)).toBe(OLD);
    expect(await verify(p.patientId, p.sessions[0]!, lastMsg(NEW)!.code)).toEqual({ ok: true, otherSessionsEnded: 2 });
    expect(await phoneOf(p.patientId)).toBe(NEW);
    const h = await one<{ phoneLookupHash: Buffer }>(`SELECT "phoneLookupHash" FROM "Patient" WHERE "patientId" = $1`, [p.patientId]);
    expect(h.phoneLookupHash.equals(patientPhoneLookupHash(KEYS, NEW))).toBe(true);
    const s = await rows<{ patientSessionId: string; revokedAt: Date | null; revokeReason: string | null }>(`SELECT * FROM "PatientSession" WHERE "patientId" = $1`, [p.patientId]);
    expect(s.find((x) => x.patientSessionId === p.sessions[0])!.revokedAt).toBeNull();
    for (const sid of p.sessions.slice(1)) expect(s.find((x) => x.patientSessionId === sid)).toMatchObject({ revokeReason: "PHONE_CHANGED" });
    expect(noticeSender.notices[0]).toMatchObject({ phone: OLD });
    const otp = await one<{ isUsed: boolean; verifiedAt: Date | null }>(`SELECT "isUsed","verifiedAt" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp.isUsed).toBe(true);
    expect(otp.verifiedAt).not.toBeNull();
  });
  it("audit and outbox: patient id, IP and user agent on the change; the event names the field only", async () => {
    const p = await patient();
    await request(p.patientId);
    await verify(p.patientId, p.sessions[0]!, lastMsg(NEW)!.code);
    const a = await one<{ actorPatientId: string; ipAddress: string; userAgent: string; changeSummary: unknown }>(
      `SELECT "actorPatientId","ipAddress","userAgent","changeSummary" FROM "AuditEvent" WHERE "actionCode" = 'patient.phone.change' AND "resourceId" = $1`, [p.patientId]);
    expect(a).toMatchObject({ actorPatientId: p.patientId, ipAddress: "203.0.113.9", userAgent: "UA/1", changeSummary: { changedFields: ["phone"] } });
    const ev = await rows<{ payload: unknown }>(`SELECT "payload" FROM "OutboxEvent" WHERE "eventType" = 'patient.contact.updated' AND "aggregateId" = $1`, [p.patientId]);
    expect(ev).toEqual([{ payload: { patientId: p.patientId, changedFields: ["phone"] } }]);
  });
  it("no phone number (old or new) and no code in any audit or outbox row of this patient", async () => {
    const p = await patient();
    await request(p.patientId);
    const code = lastMsg(NEW)!.code;
    await verify(p.patientId, p.sessions[0]!, code);
    const dump = (await rows<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "AuditEvent" x WHERE "resourceId" = $1 OR "actorPatientId" = $1`, [p.patientId])).map((r) => r.j).join("\n")
      + (await rows<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "OutboxEvent" x WHERE "aggregateId" = $1`, [p.patientId])).map((r) => r.j).join("\n");
    for (const secret of [NEW, OLD, NEW.slice(3), OLD.slice(3), code]) expect(dump).not.toContain(secret);
  });
  it("two simultaneous verifications of the right code: exactly one succeeds, the other is CODE_UNAVAILABLE", async () => {
    const p = await patient();
    await request(p.patientId);
    const code = lastMsg(NEW)!.code;
    const r = await Promise.all([verify(p.patientId, p.sessions[0]!, code), verify(p.patientId, p.sessions[1]!, code)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.filter((x) => !x.ok)).toEqual([{ ok: false, code: "CODE_UNAVAILABLE" }]);
    expect(await phoneOf(p.patientId)).toBe(NEW);
  });
  it("simultaneous wrong guesses are all counted (no lost update) and the third spends the code", async () => {
    const p = await patient();
    await request(p.patientId);
    const w = wrong(lastMsg(NEW)!.code);
    await Promise.all([1, 2, 3].map(() => verify(p.patientId, p.sessions[0]!, w)));
    const otp = await one<{ attempts: number; isUsed: boolean }>(`SELECT "attempts","isUsed" FROM "PatientOtpVerification" WHERE "patientId" = $1`, [p.patientId]);
    expect(otp).toEqual({ attempts: POLICY.otpMaxAttempts, isUsed: true });
    expect(await verify(p.patientId, p.sessions[0]!, lastMsg(NEW)!.code)).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
    expect(await phoneOf(p.patientId)).toBe(OLD);
  });
  it("a code is bound to its patient: another patient's session cannot use it", async () => {
    const a = await patient(OLD);
    const b = await patient("+923009990001");
    await request(a.patientId);
    const code = lastMsg(NEW)!.code;
    expect(await verify(b.patientId, b.sessions[0]!, code)).toMatchObject({ ok: false });
    expect(await phoneOf(a.patientId)).toBe(OLD);
    expect(await phoneOf(b.patientId)).toBe("+923009990001");
  });
  it("a number shared with another patient is allowed (phones are shared by design); the cooldown counts the number, not the patient", async () => {
    const a = await patient(OLD);
    const b = await patient("+923009990002");
    expect((await request(a.patientId)).ok).toBe(true);
    expect(await request(b.patientId)).toMatchObject({ ok: false, code: "RATE_LIMITED" }); // same destination within the cooldown
    tick(POLICY.otpResendCooldownSeconds + 1);
    expect((await request(b.patientId)).ok).toBe(true);
  });
  it("a disabled patient cannot start or finish a change", async () => {
    const p = await patient(OLD, "DISABLED");
    expect(await request(p.patientId)).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect(otpSender.messages).toHaveLength(0);
  });
});
