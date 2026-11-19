// requestPasswordReset and resetPassword (D-45, PROPOSED): staff password recovery by CNIC + a code sent to the email on file.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import {
  DEV_RESET_POLICY,
  DEV_STAFF_IDENTITY_KEYS,
  USER_PASSWORD_RESET,
  authenticateStaff,
  loadResetPolicy,
  manifest,
  requestPasswordReset,
  resetPassword,
  type PasswordHasher,
  type ResetCodeMessage,
  type ResetCodeSender,
} from "../src/modules/identity-access";
import { codeMatches, generateResetCode, hashResetCode, isResetCodeShape } from "../src/modules/identity-access/domain/reset-rules";
import { staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import { createMemoryRateLimiter } from "../src/shared/rate-limit";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const NOW = new Date("2026-11-14T10:00:00Z");
const POLICY = { ...DEV_RESET_POLICY, codeValidSeconds: 600, maxAttempts: 3, maxRequestsPerCnic: 3, maxRequestsPerClient: 5, requestWindowSeconds: 3600 };
const LOGIN_POLICY = { maxFailedAttempts: 3, lockoutSeconds: 900 };
const PASSWORD_POLICY = { minLength: 10 };
const OLD = "the-old-password";
const NEW = "a-brand-new-password";

const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };

let db: Client;
let runner: TxRunner;
let clock = NOW;
let cn = 0;
let n = 0;
let sent: ResetCodeMessage[] = [];
let failSend = false;

const sender: ResetCodeSender = {
  async send(m) {
    if (failSend) throw new Error("provider down");
    sent.push(m);
  },
};
const asSql = (c: Client): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
});
const asRunner = (c: Client): TxRunner => ({
  async transaction(fn) {
    await c.query("BEGIN");
    try {
      const r = await fn(asSql(c));
      await c.query("COMMIT");
      return r;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    }
  },
});

const cnicNo = () => String(1730400000000 + ++cn);
const dashed = (c: string) => `${c.slice(0, 5)}-${c.slice(5, 12)}-${c.slice(12)}`;
const hashHex = (cnic: string) => staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex");

async function makeUser(o: { status?: string; email?: string | null; mfa?: boolean; credStatus?: string; failed?: number; lockedUntil?: Date | null } = {}) {
  const userId = id();
  const cnic = cnicNo();
  const email = o.email === undefined ? `person${++n}@example.pk` : o.email;
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityLookupHash","accountStatus","mfaRequired","sessionVersion","updatedAt")
     VALUES ($1,'Reset Tester',$2,decode($3::text,'hex'),$4,$5,1,now())`,
    [userId, email, hashHex(cnic), o.status ?? "ACTIVE", o.mfa ?? false],
  );
  const credId = id();
  await db.query(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","failedAttemptCount","lockedUntil","passwordChangedAt","updatedAt")
     VALUES ($1,$2,'PASSWORD',$3,'TEST',$4,$5,$6,now(),now())`,
    [credId, userId, `fake:${OLD}`, o.credStatus ?? "ACTIVE", o.failed ?? 0, o.lockedUntil ?? null],
  );
  return { userId, cnic, email, credId };
}

const reqDeps = (over: Record<string, unknown> = {}) => ({ db: runner, identityKeys: DEV_STAFF_IDENTITY_KEYS, policy: POLICY, sender, now: () => clock, ...over });
const resetDeps = (over: Record<string, unknown> = {}) => ({ db: runner, hasher, identityKeys: DEV_STAFF_IDENTITY_KEYS, policy: POLICY, passwordPolicy: PASSWORD_POLICY, now: () => clock, ...over });
const request = (cnic: string, over: Record<string, unknown> = {}, cid = id(), clientKey?: string) => requestPasswordReset(reqDeps(over), { cnic, clientKey, correlationId: cid });
const reset = (cnic: string, code: string, newPassword = NEW, over: Record<string, unknown> = {}, cid = id(), clientKey?: string) =>
  resetPassword(resetDeps(over), { cnic, code, newPassword, clientKey, correlationId: cid });
const login = (cnic: string, password: string) =>
  authenticateStaff({ db: runner, hasher, policy: LOGIN_POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => clock }, { identifier: cnic, password, correlationId: id() });
/** Requests a reset for the user and returns the code the sender was given. */
const issue = async (u: { cnic: string }, over: Record<string, unknown> = {}) => {
  sent = [];
  expect(await request(u.cnic, over)).toEqual({ ok: true });
  return sent[0]!.code;
};
const challenges = async (userId: string) => (await db.query(`SELECT * FROM "OneTimeCodeChallenge" WHERE "userId"=$1 ORDER BY "createdAt"`, [userId])).rows;
const audits = async (cid: string) => (await db.query(`SELECT * FROM "AuditEvent" WHERE "correlationId"=$1 ORDER BY "occurredAt"`, [cid])).rows;
const everythingWritten = async () =>
  JSON.stringify([
    (await db.query(`SELECT * FROM "AuditEvent"`)).rows,
    (await db.query(`SELECT * FROM "OutboxEvent"`)).rows,
    (await db.query(`SELECT "oneTimeCodeChallengeId","userId","purposeCode","status","attemptCount" FROM "OneTimeCodeChallenge"`)).rows,
  ]);

beforeAll(async () => {
  db = await resetAndMigrate();
  runner = asRunner(db);
});
afterAll(async () => {
  await db.end();
});

describe("reset rules (pure)", () => {
  it("codes are 8 digits and a fresh draw each time", () => {
    const codes = new Set(Array.from({ length: 50 }, generateResetCode));
    for (const c of codes) expect(c).toMatch(/^\d{8}$/);
    expect(codes.size).toBeGreaterThan(45);
  });
  it("isResetCodeShape accepts exactly 8 digits", () => {
    expect(isResetCodeShape("00000000")).toBe(true);
    for (const bad of ["1234567", "123456789", "1234abcd", "", " 12345678", 12345678, null]) expect(isResetCodeShape(bad), String(bad)).toBe(false);
  });
  it("the hash is bound to the challenge and to the code, and compares in constant shape", () => {
    const a = hashResetCode(DEV_STAFF_IDENTITY_KEYS, "c1", "12345678");
    expect(codeMatches(a, hashResetCode(DEV_STAFF_IDENTITY_KEYS, "c1", "12345678"))).toBe(true);
    expect(codeMatches(a, hashResetCode(DEV_STAFF_IDENTITY_KEYS, "c2", "12345678"))).toBe(false);
    expect(codeMatches(a, hashResetCode(DEV_STAFF_IDENTITY_KEYS, "c1", "12345679"))).toBe(false);
    expect(codeMatches(a, Buffer.from("short"))).toBe(false);
  });
  it("the policy loader needs every value in production and falls back to dev values elsewhere", () => {
    expect(loadResetPolicy({})).toEqual(DEV_RESET_POLICY);
    expect(() => loadResetPolicy({ NODE_ENV: "production" })).toThrow(/production/);
    expect(
      loadResetPolicy({ RESET_CODE_VALID_SECONDS: "300", RESET_CODE_MAX_ATTEMPTS: "4", RESET_MAX_REQUESTS_PER_CNIC: "2", RESET_MAX_REQUESTS_PER_CLIENT: "6", RESET_REQUEST_WINDOW_SECONDS: "1800" }),
    ).toEqual({ codeValidSeconds: 300, maxAttempts: 4, maxRequestsPerCnic: 2, maxRequestsPerClient: 6, requestWindowSeconds: 1800 });
    expect(() => loadResetPolicy({ RESET_CODE_VALID_SECONDS: "0", RESET_CODE_MAX_ATTEMPTS: "4", RESET_MAX_REQUESTS_PER_CNIC: "2", RESET_MAX_REQUESTS_PER_CLIENT: "6", RESET_REQUEST_WINDOW_SECONDS: "1800" })).toThrow();
  });
  it("the module declares the event it publishes", () => {
    expect(manifest.publishedEvents).toContain(USER_PASSWORD_RESET);
  });
});

describe("memory rate limiter", () => {
  it("allows up to max per window, resets after the window, and keeps keys apart", async () => {
    let t = new Date("2026-11-14T10:00:00Z");
    const l = createMemoryRateLimiter(() => t);
    expect([await l.allow("a", 2, 60), await l.allow("a", 2, 60), await l.allow("a", 2, 60)]).toEqual([true, true, false]);
    expect(await l.allow("b", 2, 60)).toBe(true);
    t = new Date("2026-11-14T10:01:01Z");
    expect(await l.allow("a", 2, 60)).toBe(true);
  });
});

describe("requestPasswordReset", () => {
  it("sends an 8-digit code to the email on file and stores only keyed hashes", async () => {
    const u = await makeUser();
    sent = [];
    const cid = id();
    expect(await request(u.cnic, {}, cid)).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ email: u.email, fullName: "Reset Tester", expiresAt: new Date(NOW.getTime() + 600_000) });
    expect(sent[0]!.code).toMatch(/^\d{8}$/);
    const [c] = await challenges(u.userId);
    expect(c).toMatchObject({ purposeCode: "PASSWORD_RESET", status: "PENDING", attemptCount: 0, usedAt: null, patientId: null });
    expect(Buffer.from(c.codeHash).equals(hashResetCode(DEV_STAFF_IDENTITY_KEYS, c.oneTimeCodeChallengeId, sent[0]!.code))).toBe(true);
    expect((await audits(cid))[0]).toMatchObject({ actionCode: "iam.password.reset.request", outcome: "SUCCESS", resourceId: u.userId });
  });

  it("never writes the code or the email address into audit, outbox or the challenge", async () => {
    const u = await makeUser();
    const code = await issue(u);
    const written = await everythingWritten();
    expect(written).not.toContain(code);
    expect(written).not.toContain(u.email!);
    expect(written).not.toContain(u.cnic);
    const [c] = await challenges(u.userId);
    expect(Buffer.from(c.destinationLookupHash).toString("utf8")).not.toContain("example.pk");
  });

  it("gives the SAME answer for a known and an unknown CNIC, and sends nothing for the unknown one", async () => {
    const u = await makeUser();
    sent = [];
    const known = await request(u.cnic);
    const cid = id();
    const unknown = await request(cnicNo(), {}, cid);
    expect(unknown).toEqual(known);
    expect(sent).toHaveLength(1);
    expect((await audits(cid))[0]).toMatchObject({ outcome: "DENIED", reasonCode: "UNKNOWN_IDENTIFIER", resourceId: null });
  });

  it("accepts the CNIC with dashes and surrounding spaces", async () => {
    const u = await makeUser();
    sent = [];
    expect(await request(` ${dashed(u.cnic)} `)).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
  });

  it("a malformed CNIC is INVALID_INPUT and touches nothing", async () => {
    sent = [];
    for (const bad of ["", "123", "99999-bad", "17304-12345678"]) expect(await request(bad), bad).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(sent).toHaveLength(0);
  });

  it.each([["INVITED"], ["SUSPENDED"], ["LOCKED"], ["DISABLED"]])("a %s account gets the same answer and no code", async (status) => {
    const u = await makeUser({ status });
    sent = [];
    const cid = id();
    expect(await request(u.cnic, {}, cid)).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    expect(await challenges(u.userId)).toHaveLength(0);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "ACCOUNT_NOT_ELIGIBLE", resourceId: u.userId });
  });

  it("an account whose password is not active, or that has no email, gets no code", async () => {
    const a = await makeUser({ credStatus: "RESET_REQUIRED" });
    const b = await makeUser({ email: null });
    sent = [];
    expect(await request(a.cnic)).toEqual({ ok: true });
    const cid = id();
    expect(await request(b.cnic, {}, cid)).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "NO_EMAIL_ON_FILE" });
  });

  it("a new request cancels the older one: the older code no longer works", async () => {
    const u = await makeUser();
    const first = await issue(u);
    const second = await issue(u);
    expect((await challenges(u.userId)).map((c) => c.status)).toEqual(["CANCELLED", "PENDING"]);
    expect(await reset(u.cnic, first)).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await reset(u.cnic, second)).ok).toBe(true);
  });

  it("a sender failure still gives the same answer, keeps the challenge, and is recorded without a secret", async () => {
    const u = await makeUser();
    failSend = true;
    const cid = id();
    try {
      expect(await request(u.cnic, {}, cid)).toEqual({ ok: true });
    } finally {
      failSend = false;
    }
    const a = await audits(cid);
    expect(a.map((x) => x.actionCode)).toEqual(["iam.password.reset.request", "iam.password.reset.delivery"]);
    expect(a[1]).toMatchObject({ outcome: "DENIED", reasonCode: "DELIVERY_FAILED", resourceId: u.userId });
    expect(await challenges(u.userId)).toHaveLength(1);
  });

  it("limits requests per CNIC, and the limit does not depend on whether the account exists", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    const ghost = cnicNo();
    const results: unknown[] = [];
    for (let i = 0; i < 4; i++) results.push(await request(u.cnic, { limiter }));
    const ghostResults: unknown[] = [];
    for (let i = 0; i < 4; i++) ghostResults.push(await request(ghost, { limiter }));
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }, { ok: false, code: "RATE_LIMITED" }]);
    expect(ghostResults).toEqual(results);
  });

  it("limits requests per client across different CNICs, and another client is unaffected", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const out: unknown[] = [];
    for (let i = 0; i < 6; i++) out.push(await request(cnicNo(), { limiter }, id(), "10.9.9.9"));
    expect(out.slice(0, 5).every((r) => (r as { ok: boolean }).ok)).toBe(true);
    expect(out[5]).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect(await request(cnicNo(), { limiter }, id(), "10.9.9.8")).toEqual({ ok: true });
  });

  it("a rate-limited request is audited without naming an account", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    for (let i = 0; i < 3; i++) await request(u.cnic, { limiter });
    const cid = id();
    expect(await request(u.cnic, { limiter }, cid)).toEqual({ ok: false, code: "RATE_LIMITED" });
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "RATE_LIMITED", resourceId: null });
  });
});

describe("resetPassword", () => {
  it("sets the new password, ends old sessions, clears a lock, uses the code once, and audits + publishes without any secret", async () => {
    const u = await makeUser({ failed: 2, lockedUntil: new Date(NOW.getTime() + 600_000) });
    const code = await issue(u);
    const before = (await db.query(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].sessionVersion;
    const cid = id();
    expect(await reset(u.cnic, code, NEW, {}, cid)).toEqual({ ok: true, userId: u.userId });

    const cred = (await db.query(`SELECT * FROM "UserCredential" WHERE "userCredentialId"=$1`, [u.credId])).rows[0];
    expect(cred).toMatchObject({ passwordHash: `fake:${NEW}`, credentialStatus: "ACTIVE", failedAttemptCount: 0, lockedUntil: null });
    expect(cred.passwordChangedAt).toEqual(NOW);
    const after = (await db.query(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rows[0].sessionVersion;
    expect(BigInt(after)).toBe(BigInt(before) + 1n);
    const [c] = await challenges(u.userId);
    expect(c).toMatchObject({ status: "VERIFIED" });
    expect(c.usedAt).toEqual(NOW);

    const a = (await audits(cid))[0];
    expect(a).toMatchObject({ actionCode: "iam.password.reset", outcome: "SUCCESS", resourceId: u.userId });
    const ob = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1 AND "eventType"=$2`, [u.userId, USER_PASSWORD_RESET])).rows;
    expect(ob).toHaveLength(1);
    expect(ob[0].payload).toEqual({ userId: u.userId });
    const written = await everythingWritten();
    for (const secret of [code, NEW, OLD, u.cnic]) expect(written).not.toContain(secret);
  });

  it("the person can sign in with the new password and no longer with the old one", async () => {
    const u = await makeUser();
    expect((await login(u.cnic, OLD)).ok).toBe(true);
    const code = await issue(u);
    expect((await reset(u.cnic, code)).ok).toBe(true);
    expect((await login(u.cnic, NEW)).ok).toBe(true);
    expect(await login(u.cnic, OLD)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
  });

  it("a code works once", async () => {
    const u = await makeUser();
    const code = await issue(u);
    expect((await reset(u.cnic, code)).ok).toBe(true);
    expect(await reset(u.cnic, code, "another-long-password")).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await login(u.cnic, NEW)).ok).toBe(true);
  });

  it("a wrong code fails the same way, is counted, and the challenge stays open", async () => {
    const u = await makeUser();
    const code = await issue(u);
    const wrong = code === "00000000" ? "11111111" : "00000000";
    const cid = id();
    expect(await reset(u.cnic, wrong, NEW, {}, cid)).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await audits(cid))[0]).toMatchObject({ outcome: "DENIED", reasonCode: "BAD_CODE", resourceId: u.userId });
    expect((await challenges(u.userId))[0]).toMatchObject({ status: "PENDING", attemptCount: 1 });
    expect((await reset(u.cnic, code)).ok).toBe(true); // the right code still works
  });

  it("locks the challenge after the configured wrong tries, even for the right code afterwards", async () => {
    const u = await makeUser();
    const code = await issue(u);
    const wrong = code === "00000000" ? "11111111" : "00000000";
    for (let i = 0; i < POLICY.maxAttempts; i++) expect(await reset(u.cnic, wrong)).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await challenges(u.userId))[0]).toMatchObject({ status: "LOCKED", attemptCount: POLICY.maxAttempts });
    expect(await reset(u.cnic, code)).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await login(u.cnic, OLD)).ok).toBe(true); // nothing changed
  });

  it("an expired code fails even when it is right, and the challenge is marked EXPIRED", async () => {
    const u = await makeUser();
    const code = await issue(u);
    clock = new Date(NOW.getTime() + 601_000);
    const cid = id();
    try {
      expect(await reset(u.cnic, code, NEW, {}, cid)).toEqual({ ok: false, code: "RESET_FAILED" });
    } finally {
      clock = NOW;
    }
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "CODE_EXPIRED" });
    expect((await challenges(u.userId))[0]).toMatchObject({ status: "EXPIRED" });
  });

  it("works up to the last second of validity", async () => {
    const u = await makeUser();
    const code = await issue(u);
    clock = new Date(NOW.getTime() + 599_000);
    try {
      expect((await reset(u.cnic, code)).ok).toBe(true);
    } finally {
      clock = NOW;
    }
  });

  it("an unknown CNIC, a CNIC with no request, and a suspended account all fail the same way", async () => {
    const noRequest = await makeUser();
    const suspended = await makeUser();
    const code = await issue(suspended);
    await db.query(`UPDATE "GlobalUser" SET "accountStatus"='SUSPENDED' WHERE "userId"=$1`, [suspended.userId]);
    const FAILED = { ok: false, code: "RESET_FAILED" };
    expect(await reset(cnicNo(), "12345678")).toEqual(FAILED);
    expect(await reset(noRequest.cnic, "12345678")).toEqual(FAILED);
    expect(await reset(suspended.cnic, code)).toEqual(FAILED);
    expect((await db.query(`SELECT "passwordHash" FROM "UserCredential" WHERE "userId"=$1`, [suspended.userId])).rows[0].passwordHash).toBe(`fake:${OLD}`);
  });

  it("one person's code never works for another person", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const codeA = await issue(a);
    await issue(b);
    expect(await reset(b.cnic, codeA)).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await reset(a.cnic, codeA)).ok).toBe(true);
  });

  it("a weak password or a malformed code is INVALID_INPUT and does not use up an attempt or the code", async () => {
    const u = await makeUser();
    const code = await issue(u);
    expect(await reset(u.cnic, code, "short")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await reset(u.cnic, code, "x".repeat(1025))).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await reset(u.cnic, "1234")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await reset("99999-bad", code)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect((await challenges(u.userId))[0]).toMatchObject({ status: "PENDING", attemptCount: 0 });
    expect((await reset(u.cnic, code)).ok).toBe(true);
  });

  it("accepts the CNIC with dashes", async () => {
    const u = await makeUser();
    const code = await issue(u);
    expect((await reset(dashed(u.cnic), code)).ok).toBe(true);
  });

  it("limits guesses per client and audits RATE_LIMITED", async () => {
    const limiter = createMemoryRateLimiter(() => clock);
    const u = await makeUser();
    const code = await issue(u);
    const cap = POLICY.maxAttempts * 4;
    for (let i = 0; i < cap; i++) await reset(cnicNo(), "12345678", NEW, { limiter }, id(), "10.7.7.7");
    const cid = id();
    expect(await reset(u.cnic, code, NEW, { limiter }, cid, "10.7.7.7")).toEqual({ ok: false, code: "RESET_FAILED" });
    expect((await audits(cid))[0]).toMatchObject({ reasonCode: "RATE_LIMITED", resourceId: null });
    expect((await reset(u.cnic, code, NEW, { limiter }, id(), "10.7.7.6")).ok).toBe(true);
  });

  it("a reset does not satisfy MFA: a privileged account still cannot sign in afterwards (D-27)", async () => {
    const u = await makeUser({ mfa: true });
    const code = await issue(u);
    expect((await reset(u.cnic, code)).ok).toBe(true);
    expect(await login(u.cnic, NEW)).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
  });

  it("the full path: forgot, receive the code, choose a new password, sign in", async () => {
    const u = await makeUser();
    sent = [];
    expect(await request(u.cnic)).toEqual({ ok: true });
    expect(sent[0]!.email).toBe(u.email);
    expect((await reset(u.cnic, sent[0]!.code, "my-new-secure-passphrase")).ok).toBe(true);
    expect((await login(u.cnic, "my-new-secure-passphrase")).ok).toBe(true);
  });
});

describe("OneTimeCodeChallenge constraints", () => {
  const insert = (o: { patientId?: string | null; userId?: string | null; purpose?: string; status?: string; attempts?: number }) =>
    db.query(
      `INSERT INTO "OneTimeCodeChallenge"("oneTimeCodeChallengeId","patientId","userId","destinationLookupHash","codeHash","purposeCode","expiresAt","attemptCount","status","updatedAt")
       VALUES ($1,$2,$3,'\\x01','\\x02',$4,now(),$5,$6,now())`,
      [id(), o.patientId ?? null, o.userId ?? null, o.purpose ?? "PASSWORD_RESET", o.attempts ?? 0, o.status ?? "PENDING"],
    );
  it("needs exactly one owner, a known purpose and status, and non-negative attempts", async () => {
    const u = await makeUser();
    await insert({ userId: u.userId });
    // PA-1 added the FK to Patient: the owner must be a real patient row.
    const patientId = id();
    await db.query(`INSERT INTO "Patient"("patientId","fullName","identityStatus","recordStatus","updatedAt") VALUES ($1,'Synthetic Patient','PENDING','ACTIVE',now())`, [patientId]);
    await insert({ patientId, purpose: "LOGIN" });
    await expect(insert({})).rejects.toThrow(/ck_otc_one_owner/);
    await expect(insert({ userId: u.userId, patientId })).rejects.toThrow(/ck_otc_one_owner/);
    await expect(insert({ userId: u.userId, purpose: "SPAM" })).rejects.toThrow(/ck_otc_purpose/);
    await expect(insert({ userId: u.userId, status: "DONE" })).rejects.toThrow(/ck_otc_status/);
    await expect(insert({ userId: u.userId, attempts: -1 })).rejects.toThrow(/ck_otc_attempts/);
  });
  it("a user with challenges cannot be deleted (RESTRICT)", async () => {
    const u = await makeUser();
    await insert({ userId: u.userId });
    await expect(db.query(`DELETE FROM "GlobalUser" WHERE "userId"=$1`, [u.userId])).rejects.toThrow();
  });
});
