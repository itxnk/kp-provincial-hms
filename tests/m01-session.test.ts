import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, TEST_URL } from "./helpers";
import { createPrisma, createTxRunner } from "../src/shared/db";
import { staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import {
  authenticateStaff,
  DEV_STAFF_IDENTITY_KEYS,
  getCurrentPrincipal,
  issueSessionToken,
  loadSessionPolicy,
  loadSessionSecret,
  logoutStaff,
  verifySessionToken,
  type PasswordHasher,
} from "../src/modules/identity-access";

const SECRET = "a".repeat(32);
const OTHER = "b".repeat(32);
const POLICY = { maxAgeSeconds: 3600 };
const T0 = new Date("2026-11-14T10:00:00Z");
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };

describe("session token", () => {
  const who = { userId: "11111111-1111-4111-8111-111111111111", sessionVersion: 7n };
  it("round-trips the claims", () => {
    const r = verifySessionToken(issueSessionToken(who, POLICY, SECRET, T0), SECRET, T0);
    expect(r).toEqual({ ok: true, claims: { userId: who.userId, sessionVersion: 7n, issuedAt: T0.getTime() / 1000, expiresAt: T0.getTime() / 1000 + 3600 } });
  });
  it("rejects a token signed with another secret", () => {
    expect(verifySessionToken(issueSessionToken(who, POLICY, SECRET, T0), OTHER, T0)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
  });
  it("rejects a tampered payload (for example a changed user id)", () => {
    const [, sig] = issueSessionToken(who, POLICY, SECRET, T0).split(".");
    const forged = Buffer.from(JSON.stringify({ v: 1, uid: "22222222-2222-4222-8222-222222222222", sv: "7", iat: 0, exp: 9e9 })).toString("base64url");
    expect(verifySessionToken(`${forged}.${sig}`, SECRET, T0)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
  });
  it("rejects an expired token", () => {
    const t = issueSessionToken(who, POLICY, SECRET, T0);
    expect(verifySessionToken(t, SECRET, new Date(T0.getTime() + 3600_000))).toEqual({ ok: false, reason: "EXPIRED" });
    expect(verifySessionToken(t, SECRET, new Date(T0.getTime() + 3599_000)).ok).toBe(true);
  });
  it("rejects malformed input without throwing", () => {
    for (const bad of ["", "abc", "a.b.c", ".", "x."]) expect(verifySessionToken(bad, SECRET, T0).ok).toBe(false);
  });
  it("refuses a short secret", () => {
    expect(() => issueSessionToken(who, POLICY, "short", T0)).toThrow();
    expect(() => loadSessionSecret({ SESSION_SECRET: "short" })).toThrow();
    expect(loadSessionSecret({ SESSION_SECRET: SECRET })).toBe(SECRET);
  });
});

describe("loadSessionPolicy", () => {
  it("reads the lifetime, defaults in development, and is required in production", () => {
    expect(loadSessionPolicy({ SESSION_MAX_AGE_SECONDS: "600" })).toEqual({ maxAgeSeconds: 600 });
    expect(loadSessionPolicy({ NODE_ENV: "development" }).maxAgeSeconds).toBe(28800);
    expect(() => loadSessionPolicy({ NODE_ENV: "production" })).toThrow();
    expect(() => loadSessionPolicy({ SESSION_MAX_AGE_SECONDS: "0" })).toThrow();
  });
});

let db: Client;
let prisma: ReturnType<typeof createPrisma>;
let runner: ReturnType<typeof createTxRunner>;
beforeAll(async () => {
  db = await resetAndMigrate();
  prisma = createPrisma(TEST_URL);
  runner = createTxRunner(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
  await db.end();
});

let cn = 0;
async function makeUser(status = "ACTIVE") {
  const userId = id();
  const email = `s-${userId}@kp-hms.test`;
  const cnic = String(1730300000000 + ++cn);
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityLookupHash","accountStatus","updatedAt") VALUES ($1,'Session Tester',$2,decode($4::text,'hex'),$3,now())`,
    [userId, email, status, staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex")],
  );
  await db.query(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","updatedAt") VALUES ($1,$2,'PASSWORD','fake:pw','TEST','ACTIVE',now())`,
    [id(), userId],
  );
  return { userId, email, cnic };
}
const deps = (now = T0) => ({ db: runner, secret: SECRET, now: () => now });
const tokenFor = (userId: string, sv = 1n, now = T0) => issueSessionToken({ userId, sessionVersion: sv }, POLICY, SECRET, now);

describe("getCurrentPrincipal", () => {
  it("accepts a fresh session for an active user", async () => {
    const u = await makeUser();
    const r = await getCurrentPrincipal(deps(), { sessionToken: tokenFor(u.userId) });
    expect(r).toMatchObject({ ok: true, userId: u.userId, fullName: "Session Tester", sessionVersion: 1n });
  });
  it("works end to end after authenticateStaff", async () => {
    const u = await makeUser();
    const login = await authenticateStaff({ db: runner, hasher, policy: { maxFailedAttempts: 3, lockoutSeconds: 60 }, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => T0 }, { identifier: u.cnic, password: "pw", correlationId: id() });
    if (!login.ok) throw new Error("login failed");
    const r = await getCurrentPrincipal(deps(), { sessionToken: tokenFor(login.userId, login.sessionVersion) });
    expect(r.ok).toBe(true);
  });
  it("NO_SESSION for a missing, garbage or wrongly signed token", async () => {
    expect(await getCurrentPrincipal(deps(), { sessionToken: undefined })).toEqual({ ok: false, code: "NO_SESSION" });
    expect(await getCurrentPrincipal(deps(), { sessionToken: "garbage" })).toEqual({ ok: false, code: "NO_SESSION" });
    const u = await makeUser();
    expect(await getCurrentPrincipal(deps(), { sessionToken: issueSessionToken({ userId: u.userId, sessionVersion: 1n }, POLICY, OTHER, T0) })).toEqual({ ok: false, code: "NO_SESSION" });
  });
  it("SESSION_EXPIRED once the lifetime has passed", async () => {
    const u = await makeUser();
    const later = new Date(T0.getTime() + 2 * 3600_000);
    expect(await getCurrentPrincipal(deps(later), { sessionToken: tokenFor(u.userId) })).toEqual({ ok: false, code: "SESSION_EXPIRED" });
  });
  it("SESSION_REVOKED when sessionVersion has moved on (log out everywhere, role change)", async () => {
    const u = await makeUser();
    const t = tokenFor(u.userId, 1n);
    await db.query(`UPDATE "GlobalUser" SET "sessionVersion"="sessionVersion"+1 WHERE "userId"=$1`, [u.userId]);
    expect(await getCurrentPrincipal(deps(), { sessionToken: t })).toEqual({ ok: false, code: "SESSION_REVOKED" });
  });
  it.each(["SUSPENDED", "DISABLED", "LOCKED"])("SESSION_REVOKED as soon as the account becomes %s", async (status) => {
    const u = await makeUser();
    const t = tokenFor(u.userId);
    await db.query(`UPDATE "GlobalUser" SET "accountStatus"=$2 WHERE "userId"=$1`, [u.userId, status]);
    expect(await getCurrentPrincipal(deps(), { sessionToken: t })).toEqual({ ok: false, code: "SESSION_REVOKED" });
  });
  it("SESSION_REVOKED for a validly signed token whose user does not exist", async () => {
    expect(await getCurrentPrincipal(deps(), { sessionToken: tokenFor(id()) })).toEqual({ ok: false, code: "SESSION_REVOKED" });
  });
});

describe("logoutStaff", () => {
  const rows = async (cid: string) => (await db.query(`SELECT * FROM "AuditEvent" WHERE "correlationId"=$1`, [cid])).rows;
  it("audits the logout as that user", async () => {
    const u = await makeUser();
    const cid = id();
    expect(await logoutStaff(deps(), { sessionToken: tokenFor(u.userId), correlationId: cid })).toEqual({ ok: true });
    expect((await rows(cid))[0]).toMatchObject({ actionCode: "iam.staff.logout", outcome: "SUCCESS", actorType: "USER", actorUserId: u.userId });
  });
  it("is idempotent: no token, a bad token or an expired token succeed and write nothing", async () => {
    const u = await makeUser();
    for (const token of [undefined, "garbage", tokenFor(u.userId, 1n, new Date(T0.getTime() - 7200_000))]) {
      const cid = id();
      expect(await logoutStaff(deps(), { sessionToken: token, correlationId: cid })).toEqual({ ok: true });
      expect(await rows(cid)).toHaveLength(0);
    }
  });
});
