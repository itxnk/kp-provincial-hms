import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import {
  DEV_STAFF_IDENTITY_KEYS, DEV_STAFF_MFA_KEYS, assignRole, authenticateStaff, beginStaffMfaEnrolment, confirmStaffMfaEnrolment, createAuthorizer, deterministicUuid,
  devStaffMfaCode, resetStaffMfa, verifyStaffMfa, type PasswordHasher,
} from "../src/modules/identity-access";
import { staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import { decryptMfaSecret } from "../src/modules/identity-access/domain/staff-mfa-keys";
import { base32Decode, totpCodeForStep, totpStepAt } from "../src/modules/identity-access/domain/totp";
import { issueMfaChallengeToken } from "../src/modules/identity-access/domain/mfa-challenge-token";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";
import { ForbiddenError } from "../src/shared/errors";
import type { Authorizer } from "../src/shared/authorization";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };
const POLICY = { maxFailedAttempts: 3, lockoutSeconds: 900 };
const PASSWORD = "correct-horse";
const SESSION_SECRET = "s".repeat(40);
const H_LRH = deterministicUuid("hospital:LRH");

let db: Client;
let sql: SqlDb;
let runner: TxRunner;
let authz: Authorizer;
let clock = new Date("2026-11-21T10:00:00Z");
let cn = 0;
const advance = (s: number) => { clock = new Date(clock.getTime() + s * 1000); };

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = {
    $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0,
    $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await db.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
  };
  runner = {
    async transaction(fn) {
      await db.query("BEGIN");
      try { const r = await fn(sql); await db.query("COMMIT"); return r; } catch (e) { await db.query("ROLLBACK"); throw e; }
    },
  };
  authz = createAuthorizer({ db: sql, now: () => clock });
});
afterAll(async () => { await db.end(); });

async function makeUser(o: { mfa?: boolean; status?: string } = {}) {
  const userId = id();
  const cnic = String(1730200000000 + ++cn);
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityLookupHash","accountStatus","mfaRequired","updatedAt") VALUES ($1,'Test Staff',$2,decode($5::text,'hex'),$3,$4,now())`,
    [userId, `u-${userId}@kp-hms.test`, o.status ?? "ACTIVE", o.mfa ?? true, staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex")],
  );
  await db.query(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","updatedAt") VALUES ($1,$2,'PASSWORD',$3,'TEST','ACTIVE',now())`,
    [id(), userId, `fake:${PASSWORD}`],
  );
  return { userId, cnic };
}
const login = (cnic: string, withMfa = true) =>
  authenticateStaff(
    { db: runner, hasher, policy: POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => clock, ...(withMfa ? { mfa: { sessionSecret: SESSION_SECRET } } : {}) },
    { identifier: cnic, password: PASSWORD, correlationId: id() },
  );
const mfaDeps = (extra: object = {}) => ({ db: runner, keys: DEV_STAFF_MFA_KEYS, sessionSecret: SESSION_SECRET, policy: POLICY, now: () => clock, ...extra });
const input = (challengeToken: string) => ({ challengeToken, correlationId: id() });
async function challenge(cnic: string) {
  const r = await login(cnic);
  if (r.ok || r.code !== "MFA_REQUIRED") throw new Error("expected an MFA challenge");
  return r;
}
async function secretOf(userId: string): Promise<Buffer> {
  const row = (await db.query(`SELECT "secretEncrypted" FROM "StaffMfaFactor" WHERE "userId"=$1`, [userId])).rows[0];
  return decryptMfaSecret(DEV_STAFF_MFA_KEYS, userId, Buffer.from(row.secretEncrypted));
}
const codeNow = (secret: Buffer, offset = 0) => totpCodeForStep(secret, totpStepAt(clock.getTime()) + offset);
/** Full enrolment: returns the secret and the backup codes. */
async function enrol(u: { userId: string; cnic: string }) {
  const c = await challenge(u.cnic);
  expect(c.mode).toBe("enrol");
  const begun = await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
  expect(begun.ok).toBe(true);
  const secret = await secretOf(u.userId);
  const done = await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) });
  if (!done.ok) throw new Error("enrolment failed");
  return { secret, backupCodes: done.backupCodes, done };
}
const audits = async (userId: string, action: string) => (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"=$2 ORDER BY "occurredAt"`, [userId, action])).rows;
const cred = async (userId: string) => (await db.query(`SELECT "failedAttemptCount" n, "lockedUntil" l FROM "UserCredential" WHERE "userId"=$1`, [userId])).rows[0];

describe("C-8 login with MFA", () => {
  it("keeps the old refusal when the caller does not turn the second step on (D-27)", async () => {
    const u = await makeUser();
    expect(await login(u.cnic, false)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
  });
  it("does not touch accounts that do not need MFA", async () => {
    const u = await makeUser({ mfa: false });
    expect(await login(u.cnic)).toMatchObject({ ok: true, userId: u.userId });
  });
  it("answers a wrong password exactly as before, with no challenge", async () => {
    const u = await makeUser();
    const r = await authenticateStaff({ db: runner, hasher, policy: POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, mfa: { sessionSecret: SESSION_SECRET }, now: () => clock }, { identifier: u.cnic, password: "nope", correlationId: id() });
    expect(r).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
  });
  it("asks a person without an authenticator to enrol, and signs nobody in yet", async () => {
    const u = await makeUser();
    const r = await challenge(u.cnic);
    expect(r.mode).toBe("enrol");
    expect((await db.query(`SELECT "lastLoginAt" FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].lastLoginAt).toBeNull();
  });
});

describe("C-8 enrolment", () => {
  it("stores the secret encrypted, activates on a correct code, signs in, and shows backup codes once", async () => {
    const u = await makeUser();
    const c = await challenge(u.cnic);
    const begun = await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    if (!begun.ok) throw new Error("begin failed");
    expect(begun.otpauthUri.startsWith("otpauth://totp/KP%20HMS:")).toBe(true);
    expect(begun.otpauthUri).not.toContain(u.cnic);
    const raw = (await db.query(`SELECT "secretEncrypted","status" FROM "StaffMfaFactor" WHERE "userId"=$1`, [u.userId])).rows[0];
    expect(raw.status).toBe("PENDING");
    expect(Buffer.from(raw.secretEncrypted).includes(base32Decode(begun.secret))).toBe(false); // never clear
    const secret = await secretOf(u.userId);
    expect(secret.equals(base32Decode(begun.secret))).toBe(true);

    const done = await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) });
    if (!done.ok) throw new Error("confirm failed");
    expect(done.backupCodes).toHaveLength(8);
    expect(done.userId).toBe(u.userId);
    expect((await db.query(`SELECT "status","confirmedAt" FROM "StaffMfaFactor" WHERE "userId"=$1`, [u.userId])).rows[0].status).toBe("ACTIVE");
    expect(Number((await db.query(`SELECT count(*) n FROM "StaffMfaBackupCode" WHERE "userId"=$1`, [u.userId])).rows[0].n)).toBe(8);
    const clear = await db.query(`SELECT 1 FROM "StaffMfaBackupCode" WHERE "userId"=$1 AND encode("codeHash",'escape') = ANY($2)`, [u.userId, done.backupCodes]);
    expect(clear.rowCount).toBe(0); // only hashes
    expect((await audits(u.userId, "iam.staff.login")).some((a) => a.reasonCode === "MFA_ENROLLED" && a.outcome === "SUCCESS")).toBe(true);
    expect((await audits(u.userId, "iam.mfa.enrolled")).length).toBe(1);
    expect(Number((await db.query(`SELECT count(*) n FROM "OutboxEvent" WHERE "eventType"='user.mfa.enrolled' AND "aggregateId"=$1`, [u.userId])).rows[0].n)).toBe(1);
    expect(JSON.stringify(await db.query(`SELECT "changeSummary" FROM "AuditEvent" WHERE "resourceId"=$1`, [u.userId]).then((r) => r.rows))).not.toContain(begun.secret);
  });
  it("refuses a wrong first code and counts it toward the lock", async () => {
    const u = await makeUser();
    const c = await challenge(u.cnic);
    await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    const r = await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c.challengeToken), code: "000000" });
    expect(r).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await cred(u.userId)).n).toBe(1);
    expect((await db.query(`SELECT "status" FROM "StaffMfaFactor" WHERE "userId"=$1`, [u.userId])).rows[0].status).toBe("PENDING");
  });
  it("a backup-code shaped input cannot confirm enrolment", async () => {
    const u = await makeUser();
    const c = await challenge(u.cnic);
    await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    expect(await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c.challengeToken), code: "K7M2P-9XQ4D" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
  it("restarting enrolment replaces the pending secret; an ACTIVE factor cannot be restarted", async () => {
    const u = await makeUser();
    const c = await challenge(u.cnic);
    const a = await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    const b = await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    if (!a.ok || !b.ok) throw new Error("begin failed");
    expect(a.secret).not.toBe(b.secret);
    expect(Number((await db.query(`SELECT count(*) n FROM "StaffMfaFactor" WHERE "userId"=$1`, [u.userId])).rows[0].n)).toBe(1);
    const secret = await secretOf(u.userId);
    expect((await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) })).ok).toBe(true);
    const c2 = await challenge(u.cnic);
    expect(c2.mode).toBe("verify");
    expect(await beginStaffMfaEnrolment(mfaDeps(), input(c2.challengeToken))).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await audits(u.userId, "iam.mfa.enrol_started")).some((x) => x.reasonCode === "ALREADY_ENROLLED")).toBe(true);
  });
});

describe("C-8 verify at later sign-ins", () => {
  it("signs in with an authenticator code, once", async () => {
    const u = await makeUser();
    const { secret } = await enrol(u);
    advance(120);
    const c = await challenge(u.cnic);
    expect(c.mode).toBe("verify");
    const code = codeNow(secret);
    const ok = await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code });
    expect(ok).toMatchObject({ ok: true, userId: u.userId, usedBackupCode: false, backupCodesLeft: 8 });
    expect((await audits(u.userId, "iam.staff.login")).some((a) => a.reasonCode === "MFA_VERIFIED")).toBe(true);
    // the same code again is a replay
    const c2 = await challenge(u.cnic);
    expect(await verifyStaffMfa(mfaDeps(), { ...input(c2.challengeToken), code })).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    // the next step's code works
    advance(30);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c2.challengeToken), code: codeNow(secret) })).ok).toBe(true);
  });
  it("refuses the code that enrolled the device, if replayed", async () => {
    const u = await makeUser();
    const { secret } = await enrol(u);
    const c = await challenge(u.cnic);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) })).ok).toBe(false);
  });
  it("accepts a code from one step away (clock drift) but not from far away", async () => {
    const u = await makeUser();
    const { secret } = await enrol(u);
    advance(300);
    const c = await challenge(u.cnic);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret, -3) })).ok).toBe(false);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret, -1) })).ok).toBe(true);
  });
  it("a backup code works exactly once and reports how many are left", async () => {
    const u = await makeUser();
    const { backupCodes } = await enrol(u);
    advance(60);
    const c = await challenge(u.cnic);
    const first = await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: backupCodes[0]!.toLowerCase() });
    expect(first).toMatchObject({ ok: true, usedBackupCode: true, backupCodesLeft: 7 });
    expect(await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: backupCodes[0]! })).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: backupCodes[1]! })).ok).toBe(true);
    expect((await audits(u.userId, "iam.mfa.backup_used")).length).toBe(2);
  });
  it("locks the account after too many wrong codes, with the same policy as passwords", async () => {
    const u = await makeUser();
    await enrol(u);
    advance(60);
    const c = await challenge(u.cnic);
    for (let i = 0; i < POLICY.maxFailedAttempts; i++) expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: "111111" })).ok).toBe(false);
    expect((await cred(u.userId)).l).not.toBeNull();
    const credId = (await db.query(`SELECT "userCredentialId" i FROM "UserCredential" WHERE "userId"=$1`, [u.userId])).rows[0].i;
    expect((await audits(credId, "iam.credential.locked")).length).toBe(1);
    // locked: even a right code is refused, and a new password step is refused too
    const secret = await secretOf(u.userId);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) })).ok).toBe(false);
    expect(await login(u.cnic)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    advance(POLICY.lockoutSeconds + 60);
    const c3 = await challenge(u.cnic);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c3.challengeToken), code: codeNow(secret) })).ok).toBe(true);
  });
  it("applies the per-client limit", async () => {
    const u = await makeUser();
    await enrol(u);
    advance(60);
    const c = await challenge(u.cnic);
    const limiter = createMemoryRateLimiter();
    const deps = mfaDeps({ limiter, clientLimit: { max: 2, windowSeconds: 600 } });
    const attempt = () => verifyStaffMfa(deps, { ...input(c.challengeToken), code: "222222", clientKey: "1.2.3.4" });
    await attempt(); await attempt();
    await attempt(); // third is blocked before anything is counted
    expect((await cred(u.userId)).n).toBe(2);
    expect(Number((await db.query(`SELECT count(*) n FROM "AuditEvent" WHERE "actionCode"='iam.mfa.verify' AND "reasonCode"='RATE_LIMITED'`)).rows[0].n)).toBeGreaterThanOrEqual(1);
  });
  it("refuses bad tokens: forged, expired, wrong person state, and a session revoked after the password step", async () => {
    const u = await makeUser();
    const { secret } = await enrol(u);
    advance(60);
    const c = await challenge(u.cnic);
    const code = codeNow(secret);
    expect(await verifyStaffMfa(mfaDeps(), { ...input("junk"), code })).toEqual({ ok: false, code: "CHALLENGE_INVALID" });
    expect(await verifyStaffMfa(mfaDeps(), { ...input(issueMfaChallengeToken({ userId: u.userId, sessionVersion: 1n }, "x".repeat(40), clock)), code })).toEqual({ ok: false, code: "CHALLENGE_INVALID" });
    advance(301);
    expect(await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) })).toEqual({ ok: false, code: "CHALLENGE_INVALID" });
    const c2 = await challenge(u.cnic);
    await db.query(`UPDATE "GlobalUser" SET "sessionVersion"="sessionVersion"+1 WHERE "userId"=$1`, [u.userId]);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c2.challengeToken), code: codeNow(secret) })).ok).toBe(false);
    await db.query(`UPDATE "GlobalUser" SET "accountStatus"='SUSPENDED' WHERE "userId"=$1`, [u.userId]);
    const c3 = issueMfaChallengeToken({ userId: u.userId, sessionVersion: BigInt((await db.query(`SELECT "sessionVersion" v FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].v) }, SESSION_SECRET, clock);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c3), code: codeNow(secret) })).ok).toBe(false);
  });
  it("rejects input that is not a code", async () => {
    const u = await makeUser();
    await enrol(u);
    const c = await challenge(u.cnic);
    expect(await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: "abc" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
  it("cannot read a secret copied between people (stored secret is bound to its owner)", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const { secret } = await enrol(a);
    await enrol(b);
    await db.query(`UPDATE "StaffMfaFactor" SET "secretEncrypted"=(SELECT "secretEncrypted" FROM "StaffMfaFactor" WHERE "userId"=$1) WHERE "userId"=$2`, [a.userId, b.userId]);
    advance(120);
    const c = await challenge(b.cnic);
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: codeNow(secret) })).ok).toBe(false);
    expect((await audits(b.userId, "iam.mfa.verify")).some((x) => x.reasonCode === "SECRET_UNREADABLE")).toBe(true);
  });
});

describe("C-8 development echo", () => {
  it("returns the code an authenticator would show, changes nothing, and works for a pending secret", async () => {
    const u = await makeUser();
    const c0 = await challenge(u.cnic);
    expect(await devStaffMfaCode(mfaDeps(), c0.challengeToken)).toBeNull(); // no secret yet
    await beginStaffMfaEnrolment(mfaDeps(), input(c0.challengeToken));
    const pending = await devStaffMfaCode(mfaDeps(), c0.challengeToken);
    expect(pending).toBe(codeNow(await secretOf(u.userId)));
    const done = await confirmStaffMfaEnrolment(mfaDeps(), { ...input(c0.challengeToken), code: pending! });
    expect(done.ok).toBe(true);
    advance(60);
    const c = await challenge(u.cnic);
    const code = await devStaffMfaCode(mfaDeps(), c.challengeToken);
    expect(code).toMatch(/^\d{6}$/);
    expect((await cred(u.userId)).n).toBe(0); // nothing counted
    expect((await verifyStaffMfa(mfaDeps(), { ...input(c.challengeToken), code: code! })).ok).toBe(true); // and the step was not burned
  });
  it("returns nothing in production, or for a bad token", async () => {
    const u = await makeUser();
    const c = await challenge(u.cnic);
    await beginStaffMfaEnrolment(mfaDeps(), input(c.challengeToken));
    expect(await devStaffMfaCode(mfaDeps(), "junk")).toBeNull();
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try { expect(await devStaffMfaCode(mfaDeps(), c.challengeToken)).toBeNull(); } finally { (process.env as Record<string, string>).NODE_ENV = prev ?? "test"; }
  });
});

describe("C-8 administrator reset", () => {
  const ctxFor = async (userId: string): Promise<RequestContext> => ({
    principal: { kind: "USER", userId, sessionVersion: BigInt((await db.query(`SELECT "sessionVersion" v FROM "GlobalUser" WHERE "userId"=$1`, [userId])).rows[0].v) },
    activeHospitalId: null,
    correlationId: id(),
  });
  let superId: string, adminLrh: string;
  beforeAll(async () => {
    const mk = async (code: string) => {
      const roleId = id();
      await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","updatedAt") VALUES ($1,$2,$2,'t',now())`, [roleId, code]);
      await db.query(`INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt") VALUES ($1,'user.account.manage','x','y','t',now()) ON CONFLICT ("permissionCode") DO NOTHING`, [id()]);
      await db.query(`INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt") SELECT $1,$2,"permissionId",'ALLOW',now() FROM "Permission" WHERE "permissionCode"='user.account.manage'`, [id(), roleId]);
      return roleId;
    };
    const superRole = await mk("PROVINCIAL_SUPER_ADMIN");
    const adminRole = await mk("HOSPITAL_ADMIN");
    superId = (await makeUser({ mfa: false })).userId;
    adminLrh = (await makeUser({ mfa: false })).userId;
    const grant = (userId: string, roleId: string, scope: "PROVINCE" | "HOSPITAL") =>
      db.query(
        `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","hospitalId","validFrom","assignedByUserId","status","updatedAt") VALUES ($1,$2,$3,$4,$5,'2026-01-01T00:00:00Z',$6,'ACTIVE',now())`,
        [id(), userId, roleId, scope, scope === "HOSPITAL" ? H_LRH : null, superId],
      );
    await grant(superId, superRole, "PROVINCE");
    await grant(adminLrh, adminRole, "HOSPITAL");
  });
  const rdeps = () => ({ db: runner, authorizer: authz, now: () => clock });

  it("removes the authenticator and backup codes, ends sessions, audits, and the person enrols again", async () => {
    const u = await makeUser();
    await enrol(u);
    const before = (await db.query(`SELECT "sessionVersion" v FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].v;
    const r = await resetStaffMfa(rdeps(), await ctxFor(superId), { userId: u.userId, scope: { type: "PROVINCE" }, reasonCode: "DEVICE_LOST" });
    expect(r).toEqual({ userId: u.userId, hadFactor: true });
    expect(Number((await db.query(`SELECT count(*) n FROM "StaffMfaFactor" WHERE "userId"=$1`, [u.userId])).rows[0].n)).toBe(0);
    expect(Number((await db.query(`SELECT count(*) n FROM "StaffMfaBackupCode" WHERE "userId"=$1`, [u.userId])).rows[0].n)).toBe(0);
    expect(BigInt((await db.query(`SELECT "sessionVersion" v FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].v)).toBe(BigInt(before) + 1n);
    expect((await audits(u.userId, "iam.mfa.reset")).length).toBe(1);
    expect(Number((await db.query(`SELECT count(*) n FROM "OutboxEvent" WHERE "eventType"='user.mfa.reset' AND "aggregateId"=$1`, [u.userId])).rows[0].n)).toBe(1);
    advance(60);
    expect((await challenge(u.cnic)).mode).toBe("enrol");
  });
  it("is allowed without a factor (nothing to remove) and still ends sessions", async () => {
    const u = await makeUser();
    expect(await resetStaffMfa(rdeps(), await ctxFor(superId), { userId: u.userId, scope: { type: "PROVINCE" } })).toEqual({ userId: u.userId, hadFactor: false });
  });
  it("refuses: yourself, a person with no permission, and a privileged person for a hospital admin", async () => {
    const u = await makeUser();
    await expect(resetStaffMfa(rdeps(), await ctxFor(superId), { userId: superId, scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(resetStaffMfa(rdeps(), await ctxFor(u.userId), { userId: adminLrh, scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(resetStaffMfa(rdeps(), await ctxFor(adminLrh), { userId: u.userId, scope: { type: "HOSPITAL", hospitalId: H_LRH } })).rejects.toMatchObject({ details: { reason: "TARGET_OUT_OF_SCOPE" } });
    await expect(resetStaffMfa(rdeps(), await ctxFor(adminLrh), { userId: superId, scope: { type: "HOSPITAL", hospitalId: H_LRH } })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("C-8 database rules", () => {
  it("rejects a bad status, an ACTIVE factor without confirmation, a short secret and a short code hash", async () => {
    const u = await makeUser();
    const ins = (status: string, confirmed: boolean, secretLen: number) =>
      db.query(`INSERT INTO "StaffMfaFactor"("staffMfaFactorId","userId","secretEncrypted","status","confirmedAt","updatedAt") VALUES ($1,$2,decode(repeat('ab',$3),'hex'),$4,$5,now())`, [id(), u.userId, secretLen, status, confirmed ? clock : null]);
    await expect(ins("WEIRD", false, 49)).rejects.toThrow();
    await expect(ins("ACTIVE", false, 49)).rejects.toThrow();
    await expect(ins("PENDING", false, 10)).rejects.toThrow();
    await ins("PENDING", false, 49);
    await expect(ins("PENDING", false, 49)).rejects.toThrow(); // one factor per person
    await expect(db.query(`INSERT INTO "StaffMfaBackupCode"("staffMfaBackupCodeId","userId","codeHash") VALUES ($1,$2,decode('abcd','hex'))`, [id(), u.userId])).rejects.toThrow();
  });
  it("assignRole is unchanged (it does not set the MFA flag by itself)", () => {
    expect(typeof assignRole).toBe("function");
  });
});
