import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, TEST_URL } from "./helpers";
import { createPrisma, createTxRunner } from "../src/shared/db";
import { DEV_STAFF_IDENTITY_KEYS, authenticateStaff, type PasswordHasher } from "../src/modules/identity-access";
import { staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";

// Fake hasher keeps these tests fast and independent of the native Argon2 package (that has its own test file).
const hasher: PasswordHasher = {
  hash: async (p) => `fake:${p}`,
  verify: async (h, p) => h === `fake:${p}`,
};
const POLICY = { maxFailedAttempts: 3, lockoutSeconds: 900 };
const PASSWORD = "correct-horse";

let db: Client;
let prisma: ReturnType<typeof createPrisma>;
let runner: ReturnType<typeof createTxRunner>;
let clock = new Date("2026-11-14T10:00:00Z");
let cn = 0;
/** A synthetic 13-digit CNIC, different every call. */
const cnicNo = () => String(1730200000000 + ++cn);
const dashed = (c: string) => `${c.slice(0, 5)}-${c.slice(5, 12)}-${c.slice(12)}`;

beforeAll(async () => {
  db = await resetAndMigrate();
  prisma = createPrisma(TEST_URL);
  runner = createTxRunner(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
  await db.end();
});

async function makeUser(o: { status?: string; mfa?: boolean; credStatus?: string; failed?: number; lockedUntil?: Date | null } = {}) {
  const userId = id();
  const email = `u-${userId}@kp-hms.test`;
  const cnic = cnicNo();
  const credId = id();
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityLookupHash","accountStatus","mfaRequired","updatedAt") VALUES ($1,'Test Staff',$2,decode($5::text,'hex'),$3,$4,now())`,
    [userId, email, o.status ?? "ACTIVE", o.mfa ?? false, staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex")],
  );
  await db.query(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","failedAttemptCount","lockedUntil","updatedAt")
     VALUES ($1,$2,'PASSWORD',$3,'TEST',$4,$5,$6,now())`,
    [credId, userId, `fake:${PASSWORD}`, o.credStatus ?? "ACTIVE", o.failed ?? 0, o.lockedUntil ?? null],
  );
  return { userId, email, cnic, credId };
}

const INVITE_POLICY = { inviteValidSeconds: 3600 };
// `null` means "no temporary-password window configured" (a default parameter would swallow `undefined`).
const login = (cnic: string, password = PASSWORD, correlationId = id(), invitePolicy: { inviteValidSeconds: number } | null = INVITE_POLICY) =>
  authenticateStaff({ db: runner, hasher, policy: POLICY, invitePolicy: invitePolicy ?? undefined, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => clock }, { identifier: cnic, password, correlationId });
const cred = async (credId: string) =>
  (await db.query(`SELECT "failedAttemptCount" AS n, "lockedUntil" AS l FROM "UserCredential" WHERE "userCredentialId"=$1`, [credId])).rows[0];
const audits = async (correlationId: string) =>
  (await db.query(`SELECT * FROM "AuditEvent" WHERE "correlationId"=$1 ORDER BY "occurredAt"`, [correlationId])).rows;

describe("authenticateStaff: success", () => {
  it("signs in an active user, records lastLoginAt and a SUCCESS audit event as that user", async () => {
    const u = await makeUser();
    const cid = id();
    const r = await login(u.cnic, PASSWORD, cid);
    expect(r).toEqual({ ok: true, userId: u.userId, sessionVersion: 1n });
    expect((await db.query(`SELECT "lastLoginAt" FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].lastLoginAt).not.toBeNull();
    const [a] = await audits(cid);
    expect(a).toMatchObject({ actionCode: "iam.staff.login", outcome: "SUCCESS", actorType: "USER", actorUserId: u.userId });
  });

  it("matches the email ignoring case and surrounding spaces", async () => {
    const u = await makeUser();
    expect((await login(`  ${u.cnic.toUpperCase()} `)).ok).toBe(true);
  });

  it("clears earlier failed attempts after a good password", async () => {
    const u = await makeUser({ failed: 2 });
    expect((await login(u.cnic)).ok).toBe(true);
    expect((await cred(u.credId)).n).toBe(0);
  });
});

describe("authenticateStaff: failures", () => {
  it("wrong password: counts the attempt and audits DENIED with the user as the target", async () => {
    const u = await makeUser();
    const cid = id();
    expect(await login(u.cnic, "nope", cid)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await cred(u.credId)).n).toBe(1);
    const [a] = await audits(cid);
    expect(a).toMatchObject({ outcome: "DENIED", reasonCode: "BAD_CREDENTIALS", actorType: "SYSTEM", actorUserId: null, resourceId: u.userId });
  });

  it("unknown CNIC: same result, audited without storing the CNIC", async () => {
    const cid = id();
    const unknown = cnicNo();
    expect(await login(unknown, PASSWORD, cid)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    const [a] = await audits(cid);
    expect(a).toMatchObject({ reasonCode: "UNKNOWN_IDENTIFIER", resourceId: null });
    expect(JSON.stringify(a)).not.toContain(unknown);
  });

  it.each(["INVITED", "SUSPENDED", "LOCKED", "DISABLED"])("refuses a %s account even with the right password, without counting", async (status) => {
    const u = await makeUser({ status });
    const cid = id();
    expect(await login(u.cnic, PASSWORD, cid)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await cred(u.credId)).n).toBe(0);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "ACCOUNT_NOT_ACTIVE" });
  });

  it.each(["RESET_REQUIRED", "REVOKED", "EXPIRED"])("refuses a %s credential", async (credStatus) => {
    const u = await makeUser({ credStatus });
    const cid = id();
    expect((await login(u.cnic, PASSWORD, cid)).ok).toBe(false);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "CREDENTIAL_NOT_ACTIVE" });
  });

  it("every failure looks identical to the caller (no account enumeration)", async () => {
    const wrong = await login((await makeUser()).cnic, "nope");
    const unknown = await login(cnicNo());
    const suspended = await login((await makeUser({ status: "SUSPENDED" })).cnic);
    const mfa = await login((await makeUser({ mfa: true })).cnic);
    expect(unknown).toEqual(wrong);
    expect(suspended).toEqual(wrong);
    expect(mfa).toEqual(wrong);
  });

  it("rejects empty or oversized input without touching the database", async () => {
    const before = Number((await db.query(`SELECT count(*)::int AS n FROM "AuditEvent"`)).rows[0].n);
    expect(await login("", PASSWORD)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await login("a@b.test", "")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await login("a@b.test", "x".repeat(1025))).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(Number((await db.query(`SELECT count(*)::int AS n FROM "AuditEvent"`)).rows[0].n)).toBe(before);
  });

  it("a user who needs MFA cannot sign in yet (D-27), but the counter is cleared", async () => {
    const u = await makeUser({ mfa: true, failed: 1 });
    const cid = id();
    expect((await login(u.cnic, PASSWORD, cid)).ok).toBe(false);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "MFA_REQUIRED_UNAVAILABLE" });
    expect((await cred(u.credId)).n).toBe(0);
  });
});

describe("authenticateStaff: lockout", () => {
  it("locks after the configured number of failures and then refuses even the right password", async () => {
    const u = await makeUser();
    for (let i = 0; i < POLICY.maxFailedAttempts; i++) await login(u.cnic, "nope");
    const state = await cred(u.credId);
    expect(state.n).toBe(3);
    expect(new Date(state.l).getTime()).toBe(clock.getTime() + 900_000);
    const lockAudit = await db.query(`SELECT 1 FROM "AuditEvent" WHERE "actionCode"='iam.credential.locked' AND "resourceId"=$1`, [u.credId]);
    expect(lockAudit.rowCount).toBe(1);
    const cid = id();
    expect((await login(u.cnic, PASSWORD, cid)).ok).toBe(false);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "CREDENTIAL_LOCKED" });
    expect((await cred(u.credId)).n).toBe(3); // a locked attempt is not counted again
  });

  it("allows sign-in again once the lock has expired, and clears the counter", async () => {
    const u = await makeUser({ failed: 3, lockedUntil: new Date(clock.getTime() - 1000) });
    expect((await login(u.cnic)).ok).toBe(true);
    expect(await cred(u.credId)).toEqual({ n: 0, l: null });
  });

  it("restarts the count after an expired lock instead of re-locking on one wrong guess", async () => {
    const u = await makeUser({ failed: 3, lockedUntil: new Date(clock.getTime() - 1000) });
    await login(u.cnic, "nope");
    expect(await cred(u.credId)).toEqual({ n: 1, l: null });
  });
});

describe("authenticateStaff: audit hygiene", () => {
  it("never writes the password or a password hash into the audit trail", async () => {
    const u = await makeUser();
    const cid = id();
    await login(u.cnic, PASSWORD, cid);
    const text = JSON.stringify(await audits(cid));
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("fake:");
  });
});

// D-44: a new account (INVITED, credential RESET_REQUIRED, password never changed) signs in once with its temporary password.
describe("authenticateStaff: first sign-in with a temporary password (D-44)", () => {
  const CHANGE = { ok: false, code: "PASSWORD_CHANGE_REQUIRED" };
  const FAIL = { ok: false, code: "AUTHENTICATION_FAILED" };
  const newAccount = async (issuedAt = clock) => {
    const u = await makeUser({ status: "INVITED", credStatus: "RESET_REQUIRED" });
    await db.query(`UPDATE "UserCredential" SET "createdAt"=$2 WHERE "userCredentialId"=$1`, [u.credId, issuedAt.toISOString()]);
    return u;
  };
  const sessions = async (userId: string) => Number((await db.query(`SELECT "lastLoginAt" FROM "GlobalUser" WHERE "userId"=$1 AND "lastLoginAt" IS NOT NULL`, [userId])).rowCount);

  it("the right temporary password answers PASSWORD_CHANGE_REQUIRED, issues no session, and is audited as DENIED", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const u = await newAccount();
    const cid = id();
    expect(await login(u.cnic, PASSWORD, cid)).toEqual(CHANGE);
    expect(await sessions(u.userId)).toBe(0); // lastLoginAt untouched: nobody was signed in
    expect((await audits(cid))[0]).toMatchObject({ actionCode: "iam.staff.login", outcome: "DENIED", reasonCode: "PASSWORD_CHANGE_REQUIRED" });
    expect((await db.query(`SELECT "accountStatus" FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].accountStatus).toBe("INVITED");
  });

  it("a wrong password looks like any other failure, is counted, and locks at the configured number", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const u = await newAccount();
    expect(await login(u.cnic, "nope")).toEqual(FAIL);
    expect((await cred(u.credId)).n).toBe(1);
    await login(u.cnic, "nope");
    await login(u.cnic, "nope");
    expect((await cred(u.credId)).l).not.toBeNull();
    // the right temporary password is refused while locked, and looks like a plain failure
    expect(await login(u.cnic, PASSWORD)).toEqual(FAIL);
  });

  it("a correct temporary password clears the failed-attempt counter", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const u = await newAccount();
    await login(u.cnic, "nope");
    expect((await cred(u.credId)).n).toBe(1);
    expect(await login(u.cnic, PASSWORD)).toEqual(CHANGE);
    expect((await cred(u.credId)).n).toBe(0);
  });

  it("an expired temporary password is refused like any failure, even when it is right", async () => {
    const issued = new Date("2026-11-14T10:00:00Z");
    const u = await newAccount(issued);
    const cid = id();
    clock = new Date(issued.getTime() + 3600_000); // exactly at the end of the window
    expect(await login(u.cnic, PASSWORD, cid)).toEqual(FAIL);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "TEMPORARY_PASSWORD_EXPIRED" });
    clock = new Date(issued.getTime() + 3599_000);
    expect(await login(u.cnic, PASSWORD)).toEqual(CHANGE);
  });

  it("without a configured window it fails closed", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const u = await newAccount();
    expect(await login(u.cnic, PASSWORD, id(), null)).toEqual(FAIL);
  });

  it("a suspended or already-changed new account does not get the change step", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const suspended = await newAccount();
    await db.query(`UPDATE "GlobalUser" SET "accountStatus"='SUSPENDED' WHERE "userId"=$1`, [suspended.userId]);
    expect(await login(suspended.cnic, PASSWORD)).toEqual(FAIL);
    const changed = await newAccount();
    await db.query(`UPDATE "UserCredential" SET "passwordChangedAt"=now() WHERE "userCredentialId"=$1`, [changed.credId]);
    expect(await login(changed.cnic, PASSWORD)).toEqual(FAIL);
  });

  it("an ACTIVE account never gets the change step, whatever its credential says (no new way to bypass login)", async () => {
    const u = await makeUser({ status: "ACTIVE", credStatus: "RESET_REQUIRED" });
    expect(await login(u.cnic, PASSWORD)).toEqual(FAIL);
  });
});

describe("authenticateStaff: per-client limit (D-46)", () => {
  const limited = (limiter: ReturnType<typeof createMemoryRateLimiter>, cnic: string, password: string, clientKey: string, cid = id()) =>
    authenticateStaff(
      { db: runner, hasher, policy: { maxFailedAttempts: 100, lockoutSeconds: 900 }, identityKeys: DEV_STAFF_IDENTITY_KEYS, limiter, clientLimit: { max: 3, windowSeconds: 60 }, now: () => clock },
      { identifier: cnic, password, clientKey, correlationId: cid },
    );
  it("blocks a client after the limit, even with the right password, and audits RATE_LIMITED without naming an account", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    for (let i = 0; i < 3; i++) await limited(limiter, u.cnic, "nope", "10.0.0.1");
    const cid = id();
    expect(await limited(limiter, u.cnic, PASSWORD, "10.0.0.1", cid)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "RATE_LIMITED", resourceId: null });
  });
  it("another client is not affected, and an unknown CNIC is limited exactly like a real one", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    for (let i = 0; i < 3; i++) await limited(limiter, cnicNo(), "nope", "10.0.0.2");
    expect(await limited(limiter, u.cnic, PASSWORD, "10.0.0.2")).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
    expect((await limited(limiter, u.cnic, PASSWORD, "10.0.0.3")).ok).toBe(true);
  });
  it("the window ends: the client may try again later", async () => {
    clock = new Date("2026-11-14T10:00:00Z");
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    for (let i = 0; i < 4; i++) await limited(limiter, u.cnic, "nope", "10.0.0.4");
    clock = new Date("2026-11-14T10:01:01Z");
    expect((await limited(limiter, u.cnic, PASSWORD, "10.0.0.4")).ok).toBe(true);
  });
});
