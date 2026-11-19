// C-0b: changeStaffPassword (signed-in change on /account) against Postgres.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { authenticateStaff, changeStaffPassword, DEV_STAFF_IDENTITY_KEYS, type PasswordHasher } from "../src/modules/identity-access";
import { staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const NOW = new Date("2026-11-14T10:00:00Z");
const LOGIN_POLICY = { maxFailedAttempts: 3, lockoutSeconds: 900 };
const PASSWORD_POLICY = { minLength: 10 };
const OLD = "the-old-password";
const NEW = "a-brand-new-password";
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };

let db: Client;
let runner: TxRunner;
let clock = NOW;
let cn = 0;

const asSql = (c: Client): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
});
beforeAll(async () => {
  db = await resetAndMigrate();
  runner = {
    async transaction(fn) {
      await db.query("BEGIN");
      try {
        const r = await fn(asSql(db));
        await db.query("COMMIT");
        return r;
      } catch (e) {
        await db.query("ROLLBACK");
        throw e;
      }
    },
  };
});
afterAll(async () => { await db.end(); });

const cnicNo = () => String(1730700000000 + ++cn);
async function makeUser(o: { status?: string; credStatus?: string } = {}) {
  const userId = id();
  const cnic = cnicNo();
  const credId = id();
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityLookupHash","accountStatus","updatedAt") VALUES ($1,'Test Staff',$2,decode($3::text,'hex'),$4,now())`,
    [userId, `u-${userId}@kp-hms.test`, staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex"), o.status ?? "ACTIVE"],
  );
  await db.query(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","updatedAt") VALUES ($1,$2,'PASSWORD',$3,'TEST',$4,now())`,
    [credId, userId, `fake:${OLD}`, o.credStatus ?? "ACTIVE"],
  );
  return { userId, cnic, credId };
}
const change = (userId: string, over: Partial<{ currentPassword: string; newPassword: string; confirmPassword: string }> = {}) =>
  changeStaffPassword({ db: runner, hasher, loginPolicy: LOGIN_POLICY, passwordPolicy: PASSWORD_POLICY, now: () => clock }, {
    userId, currentPassword: OLD, newPassword: NEW, confirmPassword: over.newPassword ?? NEW, correlationId: id(), ...over,
  });
const login = (cnic: string, password: string) =>
  authenticateStaff({ db: runner, hasher, policy: LOGIN_POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => clock }, { identifier: cnic, password, correlationId: id() });
const state = async (credId: string, userId: string) => {
  const c = (await db.query(`SELECT "passwordHash","failedAttemptCount" AS n,"lockedUntil" AS l FROM "UserCredential" WHERE "userCredentialId"=$1`, [credId])).rows[0];
  const u = (await db.query(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId"=$1`, [userId])).rows[0];
  return { hash: c.passwordHash as string, n: c.n as number, l: c.l as Date | null, v: BigInt(u.sessionVersion) };
};
const audits = async (userId: string) =>
  (await db.query(`SELECT "outcome","reasonCode" FROM "AuditEvent" WHERE "actionCode"='iam.password.change' AND "resourceId"=$1 ORDER BY "occurredAt","auditEventId"`, [userId])).rows.map((r) => `${r.outcome}:${r.reasonCode ?? ""}`);

describe("changeStaffPassword: success", () => {
  it("changes the password, moves sessionVersion on (other sessions end) and returns the new version", async () => {
    const u = await makeUser();
    const before = await state(u.credId, u.userId);
    const r = await change(u.userId);
    expect(r).toEqual({ ok: true, sessionVersion: before.v + 1n });
    const after = await state(u.credId, u.userId);
    expect(after.hash).toBe(`fake:${NEW}`);
    expect(after.v).toBe(before.v + 1n);
    expect((await login(u.cnic, NEW)).ok).toBe(true);
    expect((await login(u.cnic, OLD)).ok).toBe(false);
    expect(await audits(u.userId)).toEqual(["SUCCESS:"]);
  });

  it("does not touch another staff member's password or session version", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const bBefore = await state(b.credId, b.userId);
    await change(a.userId);
    expect(await state(b.credId, b.userId)).toEqual(bBefore);
  });
});

describe("changeStaffPassword: the current password is required", () => {
  it("a wrong current password is refused, counted, audited, and changes nothing", async () => {
    const u = await makeUser();
    const before = await state(u.credId, u.userId);
    expect(await change(u.userId, { currentPassword: "not-the-password" })).toEqual({ ok: false, code: "WRONG_CURRENT_PASSWORD" });
    const after = await state(u.credId, u.userId);
    expect(after.n).toBe(1);
    expect(after.hash).toBe(before.hash);
    expect(after.v).toBe(before.v);
    expect(await audits(u.userId)).toEqual(["DENIED:WRONG_CURRENT_PASSWORD"]);
  });

  it("an empty current password is refused and not counted", async () => {
    const u = await makeUser();
    expect(await change(u.userId, { currentPassword: "" })).toEqual({ ok: false, code: "WRONG_CURRENT_PASSWORD" });
    expect((await state(u.credId, u.userId)).n).toBe(0);
  });

  it("wrong guesses share the sign-in lock: it locks at the limit, then even the right password is refused, and sign-in is locked too", async () => {
    const u = await makeUser();
    for (let i = 0; i < LOGIN_POLICY.maxFailedAttempts; i++) expect((await change(u.userId, { currentPassword: "nope-nope-nope" })).ok).toBe(false);
    const s = await state(u.credId, u.userId);
    expect(s.l?.getTime()).toBe(clock.getTime() + LOGIN_POLICY.lockoutSeconds * 1000);
    expect(await change(u.userId)).toEqual({ ok: false, code: "ACCOUNT_LOCKED" });
    expect((await login(u.cnic, OLD)).ok).toBe(false);
    expect((await state(u.credId, u.userId)).hash).toBe(`fake:${OLD}`);
    expect(await audits(u.userId)).toContain("DENIED:CREDENTIAL_LOCKED");
  });

  it("works again after the lock has ended", async () => {
    const u = await makeUser();
    for (let i = 0; i < LOGIN_POLICY.maxFailedAttempts; i++) await change(u.userId, { currentPassword: "nope-nope-nope" });
    clock = new Date(clock.getTime() + (LOGIN_POLICY.lockoutSeconds + 1) * 1000);
    try {
      expect((await change(u.userId)).ok).toBe(true);
    } finally {
      clock = NOW;
    }
  });
});

describe("changeStaffPassword: the new password and who may use it", () => {
  it("refuses a weak password, a mismatch and the same password, without counting them or changing anything", async () => {
    const u = await makeUser();
    expect(await change(u.userId, { newPassword: "short", confirmPassword: "short" })).toEqual({ ok: false, code: "WEAK_PASSWORD" });
    expect(await change(u.userId, { newPassword: NEW, confirmPassword: NEW + "x" })).toEqual({ ok: false, code: "MISMATCH" });
    expect(await change(u.userId, { newPassword: OLD, confirmPassword: OLD })).toEqual({ ok: false, code: "SAME_PASSWORD" });
    const s = await state(u.credId, u.userId);
    expect(s.hash).toBe(`fake:${OLD}`);
    expect(s.n).toBe(0);
  });

  // A user id that does not exist at all is not tested: the id comes from a verified session, and the audit row's FK on actorUserId would refuse it.
  it("a non-ACTIVE account and a credential waiting for reset are NOT_AVAILABLE", async () => {
    const suspended = await makeUser({ status: "SUSPENDED" });
    expect(await change(suspended.userId)).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    const invited = await makeUser({ status: "INVITED", credStatus: "RESET_REQUIRED" });
    expect(await change(invited.userId)).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect((await state(suspended.credId, suspended.userId)).hash).toBe(`fake:${OLD}`);
  });

  it("never writes any password or hash into the audit trail", async () => {
    const u = await makeUser();
    await change(u.userId, { currentPassword: "wrong-wrong-wrong" });
    await change(u.userId);
    const dump = (await db.query(`SELECT row_to_json(x)::text AS j FROM "AuditEvent" x`)).rows.map((r) => r.j).join("\n");
    for (const s of [OLD, NEW, "wrong-wrong-wrong", `fake:${NEW}`]) expect(dump).not.toContain(s);
  });
});
