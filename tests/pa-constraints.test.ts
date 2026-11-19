// PA-1 database constraints (report 3.1, 3.3, 3.4, 3.6, 4). Needs Postgres: rebuilds the test database from empty like the other constraint tests.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";

let db: Client;
beforeAll(async () => { db = await resetAndMigrate(); });
afterAll(async () => { await db.end(); });

const bytes = (n: number, fill = 1) => Buffer.alloc(n, fill);
const rejects = async (p: Promise<unknown>, name?: string) => {
  let msg = "";
  try { await p; } catch (e) { msg = String((e as Error).message); }
  expect(msg, "expected the database to refuse this").not.toBe("");
  if (name) expect(msg).toContain(name);
};
const patient = async (over: { portal?: string | null; phoneHash?: Buffer | null; identity?: string; record?: string; merged?: string | null } = {}) => {
  const patientId = id();
  await db.query(
    `INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","mergedIntoPatientId","portalStatus","updatedAt")
     VALUES ($1,'Synthetic Patient',$2,$3,$4,$5,$6,now())`,
    [patientId, over.phoneHash === undefined ? bytes(32, 9) : over.phoneHash, over.identity ?? "PENDING", over.record ?? "ACTIVE", over.merged ?? null, over.portal === undefined ? "PENDING" : over.portal],
  );
  return patientId;
};
const identity = (patientId: string, hash: Buffer, over: { type?: string; status?: string; source?: string } = {}) =>
  db.query(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,now())`,
    [id(), patientId, over.type ?? "CNIC", bytes(40), hash, over.status ?? "UNAVAILABLE", over.source ?? "SELF_DECLARED"],
  );
const otp = (patientId: string | null, over: { purpose?: string; hash?: Buffer; attempts?: number; expires?: string; used?: boolean; verified?: string | null } = {}) => {
  const otpId = id();
  return db.query(
    `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","attempts","expiresAt","isUsed","verifiedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,${over.expires ?? "now() + interval '5 minutes'"},$8,${over.verified === undefined ? "NULL" : over.verified === null ? "NULL" : over.verified})`,
    [otpId, patientId, bytes(40), bytes(32, 9), over.hash ?? bytes(32), over.purpose ?? "REGISTRATION", over.attempts ?? 0, over.used ?? false],
  ).then(() => otpId);
};

describe("PA Patient and PatientIdentity", () => {
  it("one CNIC hash cannot exist twice, even for two different patients (report 3.1)", async () => {
    const a = await patient(), b = await patient();
    const h = bytes(32, 42);
    await identity(a, h);
    await rejects(identity(b, h), "PatientIdentity_identityLookupHash_key");
  });
  it("two patients may share one phone number (report 3.3)", async () => {
    const shared = bytes(32, 77);
    const a = await patient({ phoneHash: shared }), b = await patient({ phoneHash: shared });
    expect(a).not.toBe(b);
  });
  it("portalStatus accepts PENDING, ACTIVE, DISABLED and NULL only (report 3.6)", async () => {
    for (const s of ["PENDING", "ACTIVE", "DISABLED", null]) await patient({ portal: s });
    await rejects(patient({ portal: "TRUE" }), "ck_patient_portal_status");
    await rejects(patient({ portal: "active" }), "ck_patient_portal_status");
  });
  it("identity and record status follow the Data Dictionary lists", async () => {
    await rejects(patient({ identity: "NADRA_VERIFIED" }), "ck_patient_identity_status");
    await rejects(patient({ record: "DELETED" }), "ck_patient_record_status");
  });
  it("a merged record needs a survivor, and cannot be merged into itself", async () => {
    await rejects(patient({ record: "MERGED" }), "ck_patient_merge");
    const keep = await patient();
    await rejects(patient({ merged: keep }), "ck_patient_merge");
    await patient({ record: "MERGED", merged: keep });
  });
  it("a self-declared CNIC can never be stored as officially verified (report 3.2)", async () => {
    const p = await patient();
    await rejects(identity(p, bytes(32, 50), { status: "VERIFIED", source: "SELF_DECLARED" }), "ck_patient_identity_self_declared");
    await rejects(identity(p, bytes(32, 51), { type: "PASSPORT" }), "ck_patient_identity_type");
  });
});

describe("PA PatientCredential (report 4B)", () => {
  const cred = (patientId: string) =>
    db.query(`INSERT INTO "PatientCredential"("patientCredentialId","patientId","passwordHash","hashAlgorithm","passwordChangedAt","updatedAt") VALUES ($1,$2,'$argon2id$x','ARGON2ID_V1',now(),now())`, [id(), patientId]);
  it("a patient has at most one login credential", async () => {
    const p = await patient();
    await cred(p);
    await rejects(cred(p), "PatientCredential_patientId_key");
  });
  it("the failed-attempt counter cannot go negative", async () => {
    const p = await patient();
    await cred(p);
    await rejects(db.query(`UPDATE "PatientCredential" SET "failedAttemptCount" = -1 WHERE "patientId" = $1`, [p]), "ck_patient_credential_attempts");
  });
});

describe("PA PatientOtpVerification (report 3.4)", () => {
  it("accepts the three purposes only", async () => {
    const p = await patient();
    for (const purpose of ["REGISTRATION", "LOGIN", "FORGOT_PASSWORD"]) await otp(p, { purpose });
    await rejects(otp(p, { purpose: "PHONE_VERIFICATION" }), "ck_patient_otp_purpose");
  });
  it("the stored hash must be a 32-byte keyed hash: a plaintext 6-digit code cannot be stored", async () => {
    const p = await patient();
    await rejects(otp(p, { hash: Buffer.from("123456") }), "ck_patient_otp_hash_size");
  });
  it("expiry must be after creation; attempts cannot be negative", async () => {
    const p = await patient();
    await rejects(otp(p, { expires: "now() - interval '1 minute'" }), "ck_patient_otp_expiry");
    await rejects(otp(p, { attempts: -1 }), "ck_patient_otp_attempts");
  });
  it("a verified OTP must be marked used (single use)", async () => {
    const p = await patient();
    await rejects(otp(p, { used: false, verified: "now()" }), "ck_patient_otp_verified_used");
    await otp(p, { used: true, verified: "now()" });
  });
  it("the table has no column that could hold a plaintext code", async () => {
    const { rows } = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'PatientOtpVerification'`);
    const names = rows.map((r) => String(r.column_name).toLowerCase());
    for (const n of ["otpcode", "otp_code", "code", "otp"]) expect(names).not.toContain(n);
    expect(names).toContain("otphash");
  });
});

describe("PA PatientAuthToken, PatientSession, PatientRefreshToken", () => {
  it("setup/reset token hash is unique and 32 bytes; purposes are limited", async () => {
    const p = await patient();
    const o = await otp(p);
    const tok = (h: Buffer, purpose = "SETUP_PASSWORD") =>
      db.query(`INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientOtpVerificationId","purpose","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,$5,now() + interval '10 minutes')`, [id(), p, o, purpose, h]);
    await tok(bytes(32, 5));
    await rejects(tok(bytes(32, 5)), "PatientAuthToken_tokenHash_key");
    await rejects(tok(bytes(32, 6), "LOGIN"), "ck_patient_auth_token_purpose");
    await rejects(tok(Buffer.from("plain-token"), "RESET_PASSWORD"), "ck_patient_auth_token_hash_size");
  });
  it("a session is either live or revoked with a reason, never half", async () => {
    const p = await patient();
    const ins = (revokedAt: string, reason: string | null, method = "PASSWORD") =>
      db.query(`INSERT INTO "PatientSession"("patientSessionId","patientId","authMethod","expiresAt","revokedAt","revokeReason") VALUES ($1,$2,$3,now() + interval '1 day',${revokedAt},$4)`, [id(), p, method, reason]);
    await ins("NULL", null);
    await ins("now()", "LOGOUT");
    await rejects(ins("now()", null), "ck_patient_session_revoke");
    await rejects(ins("NULL", "LOGOUT"), "ck_patient_session_revoke");
    await rejects(ins("NULL", null, "SMS"), "ck_patient_session_method");
  });
  it("a refresh token hash is unique and 32 bytes", async () => {
    const p = await patient();
    const sid = id();
    await db.query(`INSERT INTO "PatientSession"("patientSessionId","patientId","authMethod","expiresAt") VALUES ($1,$2,'OTP',now() + interval '1 day')`, [sid, p]);
    const ins = (h: Buffer) => db.query(`INSERT INTO "PatientRefreshToken"("patientRefreshTokenId","patientSessionId","tokenHash","expiresAt") VALUES ($1,$2,$3,now() + interval '1 day')`, [id(), sid, h]);
    await ins(bytes(32, 8));
    await rejects(ins(bytes(32, 8)), "PatientRefreshToken_tokenHash_key");
    await rejects(ins(Buffer.from("short")), "ck_patient_refresh_hash_size");
  });
});

describe("PA audit actor and OneTimeCodeChallenge FK", () => {
  it("AuditEvent accepts the PATIENT actor type and still refuses unknown ones", async () => {
    const ins = (actor: string) =>
      db.query(
        `INSERT INTO "AuditEvent"("auditEventId","occurredAt","actorType","scopeType","actionCode","resourceType","outcome","eventHash","updatedAt") VALUES ($1,now(),$2,'PATIENT','patient.login','Patient','SUCCESS',$3,now())`,
        [id(), actor, bytes(32)],
      );
    await ins("PATIENT");
    await rejects(ins("ROBOT"), "ck_audit_event_actor_type");
  });
  it("OneTimeCodeChallenge.patientId now points at a real Patient", async () => {
    await rejects(
      db.query(`INSERT INTO "OneTimeCodeChallenge"("oneTimeCodeChallengeId","patientId","destinationLookupHash","codeHash","purposeCode","expiresAt","status","updatedAt") VALUES ($1,$2,$3,$3,'LOGIN',now() + interval '5 minutes','PENDING',now())`, [id(), id(), bytes(32)]),
      "OneTimeCodeChallenge_patientId_fkey",
    );
  });
});
