// createStaffAccount and activateStaffAccount (B-4, C-09, D-41, reworked by D-44: CNIC + system-generated temporary password).
// Needs the test database, like the other m01 tests.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import {
  USER_ACCOUNT_ACTIVATED,
  activateStaffAccount,
  authenticateStaff,
  DEV_STAFF_IDENTITY_KEYS,
  createAuthorizer,
  createStaffAccount,
  deterministicUuid,
  manifest,
  type PasswordHasher,
} from "../src/modules/identity-access";
import { decryptStaffIdentity, staffIdentityLookupHash } from "../src/modules/identity-access/domain/staff-identity";
import type { Authorizer, ScopeRef } from "../src/shared/authorization";
import { ConflictError, ForbiddenError, TenantViolationError, ValidationError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const NOW = new Date("2026-11-14T10:00:00Z");
const MANAGE = "user.account.manage";
const LOGIN_POLICY = { maxFailedAttempts: 3, lockoutSeconds: 900 };
const INVITE_POLICY = { inviteValidSeconds: 3600 };
const PASSWORD_POLICY = { minLength: 10 };
const GOOD_PASSWORD = "a-long-enough-password";
const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;

// Fake hasher keeps these tests fast and independent of the native Argon2 package (that has its own test file).
const hasher: PasswordHasher = { hash: async (p) => `fake:${p}`, verify: async (h, p) => h === `fake:${p}` };

let db: Client;
let sql: SqlDb;
let runner: TxRunner;
let authz: Authorizer;
let clock = NOW;
let superId: string;
let adminLrh: string;
let plainId: string;
let n = 0;
let cn = 0;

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

const newUser = async () => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic User','ACTIVE',now())`, [userId]);
  return userId;
};
const newRole = async (code: string, perm: string) => {
  const roleId = id();
  await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","updatedAt") VALUES ($1,$2,$2,'test',now())`, [roleId, code]);
  await db.query(
    `INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt") VALUES ($1,$2,'x','y','t',now()) ON CONFLICT ("permissionCode") DO NOTHING`,
    [id(), perm],
  );
  await db.query(
    `INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt") SELECT $1,$2,"permissionId",'ALLOW',now() FROM "Permission" WHERE "permissionCode"=$3`,
    [id(), roleId, perm],
  );
  return roleId;
};
const give = async (userId: string, roleId: string, scope: ScopeRef) => {
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,NULL,$5,'2026-01-01T00:00:00Z',NULL,$6,'ACTIVE',now())`,
    [id(), userId, roleId, scope.type, scope.type === "HOSPITAL" ? scope.hospitalId : null, superId ?? userId],
  );
};
const ctxFor = (userId: string, activeHospitalId: string | null = null): RequestContext => ({ principal: { kind: "USER", userId, sessionVersion: 1n }, activeHospitalId, correlationId: id() });
const count = async (table: string, where = "true", params: unknown[] = []) => Number((await db.query(`SELECT count(*)::int n FROM "${table}" WHERE ${where}`, params)).rows[0].n);
const user = async (userId: string) => (await db.query(`SELECT * FROM "GlobalUser" WHERE "userId"=$1`, [userId])).rows[0];
const cred = async (userId: string) => (await db.query(`SELECT * FROM "UserCredential" WHERE "userId"=$1`, [userId])).rows[0];
const email = () => `Person${++n}@Example.PK`;
/** A synthetic 13-digit CNIC, different every call. */
const cnicNo = () => String(1730100000000 + ++cn);
const createDeps = () => ({ db: runner, authorizer: authz, hasher, identityKeys: DEV_STAFF_IDENTITY_KEYS, policy: INVITE_POLICY, now: () => NOW });
const loginDeps = () => ({ db: runner, hasher, policy: LOGIN_POLICY, invitePolicy: INVITE_POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, now: () => clock });
const activateDeps = () => ({ db: runner, hasher, loginPolicy: LOGIN_POLICY, identityKeys: DEV_STAFF_IDENTITY_KEYS, invitePolicy: INVITE_POLICY, passwordPolicy: PASSWORD_POLICY, now: () => clock });
const create = (over: Record<string, unknown> = {}, actor = superId, active: string | null = null) =>
  createStaffAccount(createDeps(), ctxFor(actor, active), { fullName: "New Person", email: email(), cnic: cnicNo(), scope: { type: "PROVINCE" }, ...over } as never);
/** Creates an account and returns what the admin was shown: the email used and the one-time temporary password. */
const invite = async (over: Record<string, unknown> = {}) => {
  const mail = (over.email as string | undefined) ?? email();
  const cnic = (over.cnic as string | undefined) ?? cnicNo();
  const res = await create({ ...over, email: mail, cnic });
  return { ...res, email: mail.toLowerCase(), cnic, secret: res.temporaryPassword };
};
const activate = (cnic: string, temporaryPassword: string, newPassword = GOOD_PASSWORD) => activateStaffAccount(activateDeps(), { cnic, temporaryPassword, newPassword, correlationId: id() });
const dashed = (c: string) => `${c.slice(0, 5)}-${c.slice(5, 12)}-${c.slice(12)}`;
const everythingWritten = async () => JSON.stringify([(await db.query(`SELECT * FROM "AuditEvent"`)).rows, (await db.query(`SELECT * FROM "OutboxEvent"`)).rows]);

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = asSql(db);
  runner = asRunner(db);
  authz = createAuthorizer({ db: sql, now: () => NOW });
  const superRole = await newRole("PROVINCIAL_SUPER_ADMIN", MANAGE);
  const adminRole = await newRole("HOSPITAL_ADMIN", MANAGE);
  superId = await newUser();
  adminLrh = await newUser();
  plainId = await newUser();
  await give(superId, superRole, { type: "PROVINCE" });
  await give(adminLrh, adminRole, { type: "HOSPITAL", hospitalId: H.LRH });
});
afterAll(async () => {
  await db.end();
});

describe("createStaffAccount", () => {
  it("creates an INVITED account: generated temporary password stored only as a hash, CNIC encrypted, no role, audit only", async () => {
    const assignmentsBefore = await count("UserRoleAssignment");
    const outboxBefore = await count("OutboxEvent");
    const res = await create({ fullName: "  Ayesha   Khan ", email: "Ayesha.Khan@Example.PK", cnic: "17301-1234567-1", reasonCode: "NEW_HIRE" });
    expect(res.temporaryPassword).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(res.temporaryPasswordExpiresAt).toEqual(new Date(NOW.getTime() + 3600_000));

    const u = await user(res.userId);
    expect(u).toMatchObject({ fullName: "Ayesha Khan", email: "ayesha.khan@example.pk", accountStatus: "INVITED", mfaRequired: false, lastLoginAt: null });
    // The CNIC is stored encrypted, with a keyed lookup hash; the raw digits are in neither column.
    expect(Buffer.from(u.staffIdentityEncrypted).toString("latin1")).not.toContain("1730112345671");
    expect(decryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, Buffer.from(u.staffIdentityEncrypted))).toBe("1730112345671");
    expect(Buffer.from(u.staffIdentityLookupHash).equals(staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, "1730112345671"))).toBe(true);

    const c = await cred(res.userId);
    expect(c).toMatchObject({ credentialType: "PASSWORD", credentialStatus: "RESET_REQUIRED", hashAlgorithm: "ARGON2ID_V1", passwordChangedAt: null, failedAttemptCount: 0 });
    expect(c.passwordHash).toBe(`fake:${res.temporaryPassword}`);
    expect(c.passwordHash).not.toBe(res.temporaryPassword);

    expect(await count("UserRoleAssignment")).toBe(assignmentsBefore);
    expect(await count("OutboxEvent")).toBe(outboxBefore);
    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1`, [res.userId])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actionCode: "iam.account.create", scopeType: "PROVINCE", hospitalId: null, actorUserId: superId, outcome: "SUCCESS", reasonCode: "NEW_HIRE", resourceType: "GlobalUser" });
    expect(audit[0].changeSummary).toEqual({ accountStatus: "INVITED", scopeType: "PROVINCE", hospitalId: null, validUntil: res.temporaryPasswordExpiresAt.toISOString() });
  });

  it("every account gets its own temporary password", async () => {
    const a = await create();
    const b = await create();
    expect(a.temporaryPassword).not.toBe(b.temporaryPassword);
  });

  it("never puts the temporary password, the email, the CNIC or any hash into audit or outbox", async () => {
    const cnic = cnicNo();
    const res = await create({ email: "leak.check@example.pk", cnic });
    const written = await everythingWritten();
    expect(written).not.toContain(res.temporaryPassword);
    expect(written).not.toContain("leak.check");
    expect(written).not.toContain(cnic);
    expect(written).not.toContain(`${cnic.slice(0, 5)}-${cnic.slice(5, 12)}-${cnic.slice(12)}`);
    expect(written).not.toContain("fake:");
    expect(written).not.toContain(staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, cnic).toString("hex"));
  });

  it("a Hospital Admin creates for their own hospital: HOSPITAL audit scope", async () => {
    const res = await create({ scope: { type: "HOSPITAL", hospitalId: H.LRH } }, adminLrh, H.LRH);
    const a = (await db.query(`SELECT "scopeType","hospitalId","actorUserId" FROM "AuditEvent" WHERE "resourceId"=$1`, [res.userId])).rows[0];
    expect(a).toEqual({ scopeType: "HOSPITAL", hospitalId: H.LRH, actorUserId: adminLrh });
  });

  it("a Hospital Admin cannot create at province scope or for another hospital", async () => {
    const before = await count("GlobalUser");
    await expect(create({ scope: { type: "PROVINCE" } }, adminLrh, H.LRH)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(create({ scope: { type: "HOSPITAL", hospitalId: H.KTH } }, adminLrh, H.LRH)).rejects.toBeInstanceOf(TenantViolationError);
    expect(await count("GlobalUser")).toBe(before);
  });

  it("a person without the permission is refused and nothing is written", async () => {
    const before = [await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")];
    await expect(create({}, plainId)).rejects.toBeInstanceOf(ForbiddenError);
    expect([await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")]).toEqual(before);
  });

  it("only a signed-in user may create", async () => {
    const ctx: RequestContext = { principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId: id() };
    await expect(createStaffAccount(createDeps(), ctx, { fullName: "X Y", email: email(), cnic: cnicNo(), scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a duplicate email, in any letter case, is a CONFLICT and writes nothing", async () => {
    await create({ email: "dup.person@example.pk" });
    const before = [await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")];
    await expect(create({ email: "DUP.Person@Example.pk" })).rejects.toBeInstanceOf(ConflictError);
    expect([await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")]).toEqual(before);
  });

  it("a duplicate CNIC, with or without dashes, is a CONFLICT even with a different email, and writes nothing", async () => {
    await create({ cnic: "17301-1111111-1" });
    const before = [await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")];
    await expect(create({ cnic: "1730111111111" })).rejects.toBeInstanceOf(ConflictError);
    await expect(create({ cnic: "17301-1111111-1" })).rejects.toBeInstanceOf(ConflictError);
    expect([await count("GlobalUser"), await count("UserCredential"), await count("AuditEvent")]).toEqual(before);
  });

  it("an existing account with a mixed-case stored email also blocks a new one", async () => {
    await db.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,'Old Row','Mixed.Case@Example.PK','ACTIVE',now())`, [id()]);
    await expect(create({ email: "mixed.case@example.pk" })).rejects.toBeInstanceOf(ConflictError);
  });

  it("invalid input (including a missing or malformed CNIC) is rejected before anything is checked or written", async () => {
    const before = await count("GlobalUser");
    await expect(create({ email: "nope" })).rejects.toBeInstanceOf(ValidationError);
    await expect(create({ fullName: " " })).rejects.toBeInstanceOf(ValidationError);
    await expect(create({ cnic: undefined })).rejects.toBeInstanceOf(ValidationError);
    await expect(create({ cnic: "12345" })).rejects.toBeInstanceOf(ValidationError);
    await expect(create({ scope: { type: "DISTRICT", districtId: id() } })).rejects.toBeInstanceOf(ValidationError);
    expect(await count("GlobalUser")).toBe(before);
  });

  it("M01 declares the event it publishes", () => {
    expect(manifest.publishedEvents).toContain(USER_ACCOUNT_ACTIVATED);
    expect(manifest.permissions.map((p) => p.code)).toContain(MANAGE);
  });
});

describe("first sign-in: temporary password, then the person's own (D-44)", () => {
  it("the whole path: admin creates, person signs in with the temporary password, chooses their own, then signs in normally", async () => {
    clock = NOW;
    const inv = await invite();
    // 1. The temporary password gets the change step, not a session.
    expect(await authenticateStaff(loginDeps(), { identifier: inv.cnic, password: inv.secret, correlationId: id() })).toEqual({ ok: false, code: "PASSWORD_CHANGE_REQUIRED" });
    // 2. The person's own password replaces it.
    expect(await activate(inv.cnic, inv.secret)).toEqual({ ok: true, userId: inv.userId });
    // 3. Normal sign-in with the new password works; the temporary one no longer does.
    expect(await authenticateStaff(loginDeps(), { identifier: inv.cnic, password: GOOD_PASSWORD, correlationId: id() })).toMatchObject({ ok: true, userId: inv.userId });
    expect(await authenticateStaff(loginDeps(), { identifier: inv.cnic, password: inv.secret, correlationId: id() })).toEqual({ ok: false, code: "AUTHENTICATION_FAILED" });
  });
});

describe("activateStaffAccount", () => {
  const FAILED = { ok: false, code: "ACTIVATION_FAILED" };

  it("sets the person's own password, activates the account, ends old sessions, and writes audit + outbox", async () => {
    clock = NOW;
    const inv = await invite();
    const before = BigInt((await user(inv.userId)).sessionVersion);

    expect(await activate(inv.cnic, inv.secret)).toEqual({ ok: true, userId: inv.userId });
    const u = await user(inv.userId);
    expect(u.accountStatus).toBe("ACTIVE");
    expect(BigInt(u.sessionVersion)).toBe(before + 1n);
    const c = await cred(inv.userId);
    expect(c).toMatchObject({ credentialStatus: "ACTIVE", hashAlgorithm: "ARGON2ID_V1", failedAttemptCount: 0, lockedUntil: null });
    expect(c.passwordHash).toBe(`fake:${GOOD_PASSWORD}`);
    expect(c.passwordChangedAt).toEqual(NOW);

    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.account.activate'`, [inv.userId])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ outcome: "SUCCESS", scopeType: "SYSTEM", actorUserId: inv.userId });
    const ob = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1`, [inv.userId])).rows;
    expect(ob).toHaveLength(1);
    expect(ob[0]).toMatchObject({ eventType: USER_ACCOUNT_ACTIVATED, scopeType: "PROVINCE", hospitalId: null, status: "PENDING", aggregateType: "GlobalUser" });
    expect(ob[0].idempotencyKey).toBe(deterministicUuid(`${USER_ACCOUNT_ACTIVATED}:${inv.userId}`));
    expect(ob[0].payload).toEqual({ userId: inv.userId });

    const written = await everythingWritten();
    expect(written).not.toContain(GOOD_PASSWORD);
    expect(written).not.toContain(inv.secret);
  });

  it("accepts the CNIC with dashes", async () => {
    const inv = await invite();
    expect(await activate(dashed(inv.cnic), inv.secret)).toMatchObject({ ok: true });
  });

  it("a second change with the same temporary password fails and changes nothing", async () => {
    const inv = await invite();
    await activate(inv.cnic, inv.secret);
    const hash = (await cred(inv.userId)).passwordHash;
    expect(await activate(inv.cnic, inv.secret, "another-long-password")).toEqual(FAILED);
    expect((await cred(inv.userId)).passwordHash).toBe(hash);
  });

  it("a wrong temporary password fails the same way, is counted and audited, and leaves the account INVITED", async () => {
    clock = NOW;
    const inv = await invite();
    expect(await activate(inv.cnic, "wrong-password")).toEqual(FAILED);
    expect((await user(inv.userId)).accountStatus).toBe("INVITED");
    expect((await cred(inv.userId)).failedAttemptCount).toBe(1);
    const a = (await db.query(`SELECT "outcome","reasonCode" FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.account.activate'`, [inv.userId])).rows;
    expect(a).toEqual([{ outcome: "DENIED", reasonCode: "BAD_TEMPORARY_PASSWORD" }]);
  });

  it("locks after the configured number of wrong passwords, then allows it again when the lock ends", async () => {
    clock = NOW;
    const inv = await invite();
    for (let i = 0; i < LOGIN_POLICY.maxFailedAttempts; i++) expect(await activate(inv.cnic, "wrong")).toEqual(FAILED);
    expect((await cred(inv.userId)).lockedUntil).toEqual(new Date(NOW.getTime() + LOGIN_POLICY.lockoutSeconds * 1000));
    // the right temporary password does not work while locked
    expect(await activate(inv.cnic, inv.secret)).toEqual(FAILED);
    expect((await user(inv.userId)).accountStatus).toBe("INVITED");
    // after the lock ends, still inside the temporary-password window
    clock = new Date(NOW.getTime() + (LOGIN_POLICY.lockoutSeconds + 1) * 1000);
    expect(await activate(inv.cnic, inv.secret)).toMatchObject({ ok: true });
    clock = NOW;
  });

  it("an expired temporary password fails even when it is right", async () => {
    clock = new Date(NOW.getTime() + 3600_000);
    const inv = await invite();
    clock = new Date(NOW.getTime() + 2 * 3600_000 + 1000);
    expect(await activate(inv.cnic, inv.secret)).toEqual(FAILED);
    expect((await user(inv.userId)).accountStatus).toBe("INVITED");
    clock = NOW;
  });

  it("an unknown CNIC fails the same way and the CNIC is not stored", async () => {
    const before = await count("AuditEvent");
    const unknown = cnicNo();
    expect(await activate(unknown, "whatever")).toEqual(FAILED);
    expect(await count("AuditEvent")).toBe(before + 1);
    const a = (await db.query(`SELECT "outcome","reasonCode","resourceId" FROM "AuditEvent" ORDER BY "occurredAt" DESC LIMIT 1`)).rows[0];
    expect(a).toEqual({ outcome: "DENIED", reasonCode: "UNKNOWN_IDENTIFIER", resourceId: null });
    expect(await everythingWritten()).not.toContain(unknown);
  });

  it("a suspended account cannot be activated with the right temporary password", async () => {
    const inv = await invite();
    await db.query(`UPDATE "GlobalUser" SET "accountStatus"='SUSPENDED' WHERE "userId"=$1`, [inv.userId]);
    expect(await activate(inv.cnic, inv.secret)).toEqual(FAILED);
    expect((await user(inv.userId)).accountStatus).toBe("SUSPENDED");
  });

  it("an already ACTIVE person's normal password cannot be used here", async () => {
    const inv = await invite();
    await activate(inv.cnic, inv.secret);
    expect(await activate(inv.cnic, GOOD_PASSWORD, "yet-another-long-password")).toEqual(FAILED);
  });

  it("a weak password is INVALID_INPUT and touches nothing", async () => {
    const inv = await invite();
    const audit = await count("AuditEvent");
    expect(await activate(inv.cnic, inv.secret, "short")).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await activate(inv.cnic, inv.secret, "x".repeat(1025))).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await count("AuditEvent")).toBe(audit);
    expect((await user(inv.userId)).accountStatus).toBe("INVITED");
    expect((await cred(inv.userId)).failedAttemptCount).toBe(0);
  });

  it("choosing the temporary password itself as the new password is refused", async () => {
    const inv = await invite(); // 16 characters, so the test minimum of 10 is not the reason for the refusal
    expect(await activate(inv.cnic, inv.secret, inv.secret)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect((await user(inv.userId)).accountStatus).toBe("INVITED");
  });

  it("an empty or malformed CNIC is INVALID_INPUT", async () => {
    const inv = await invite();
    expect(await activate("1234", inv.secret)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await activateStaffAccount(activateDeps(), { cnic: "", temporaryPassword: inv.secret, newPassword: GOOD_PASSWORD, correlationId: id() })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect((await cred(inv.userId)).failedAttemptCount).toBe(0);
  });
});
