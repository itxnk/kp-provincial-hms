import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate, TEST_URL } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import {
  DEFAULT_ASSIGNMENT_POLICY,
  ROLE_ASSIGNMENT_CHANGED,
  assignRole,
  enforcePrivilegedMfaPolicy,
  createAuthorizer,
  deterministicUuid,
  getActiveAssignments,
  listAssignmentsForUser,
  manifest,
  revokeRoleAssignment,
} from "../src/modules/identity-access";
import { isCurrentWindow, revokedValidTo, sameWindow, validateAssignInput, validateReasonCode } from "../src/modules/identity-access/domain/assignment-rules";
import type { Authorizer, ScopeRef } from "../src/shared/authorization";
import { ConflictError, ForbiddenError, NotFoundError, TenantViolationError, UnauthenticatedError, ValidationError } from "../src/shared/errors";
import { systemContext, type RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-14T10:00:00Z");
const LATER = new Date("2026-11-14T11:00:00Z");
const MANAGE = "role.assignment.manage";
const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;
const PESHAWAR = deterministicUuid("district:PSH");

let db: Client;
let sql: SqlDb;
let runner: TxRunner;
let authz: Authorizer;
const roles: Record<string, string> = {};
let superId: string;
let adminLrh: string;
let adminKth: string;
let plainId: string; // holds no management permission anywhere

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

const newUser = async (status = "ACTIVE") => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic User',$2,now())`, [userId, status]);
  return userId;
};
const newRole = async (code: string, grants: [string, "ALLOW" | "DENY"][], isActive = true) => {
  const roleId = id();
  await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","isActive","updatedAt") VALUES ($1,$2,$2,'test',$3,now())`, [roleId, code, isActive]);
  for (const [perm, effect] of grants) {
    await db.query(
      `INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt")
       VALUES ($1,$2,'x','y','t',now()) ON CONFLICT ("permissionCode") DO NOTHING`,
      [id(), perm],
    );
    await db.query(
      `INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt")
       SELECT $1,$2,"permissionId",$4,now() FROM "Permission" WHERE "permissionCode"=$3`,
      [id(), roleId, perm, effect],
    );
  }
  roles[code] = roleId;
};
/** Direct insert, bypassing the command: fixtures only. */
const give = async (
  userId: string,
  roleCode: string,
  scope: ScopeRef,
  over: { status?: string; validFrom?: string; validTo?: string | null } = {},
) => {
  const assignmentId = id();
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9,$10,now())`,
    [
      assignmentId, userId, roles[roleCode], scope.type,
      scope.type === "DISTRICT" ? scope.districtId : null,
      scope.type === "HOSPITAL" ? scope.hospitalId : null,
      over.validFrom ?? "2026-01-01T00:00:00Z",
      over.validTo === undefined ? null : over.validTo,
      superId, over.status ?? "ACTIVE",
    ],
  );
  return assignmentId;
};
const sv = async (userId: string) => BigInt((await db.query(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId"=$1`, [userId])).rows[0].sessionVersion);
const ctxFor = async (userId: string, activeHospitalId: string | null = null): Promise<RequestContext> => ({
  principal: { kind: "USER", userId, sessionVersion: await sv(userId) },
  activeHospitalId,
  correlationId: id(),
});
const count = async (table: string, where = "true", params: unknown[] = []) =>
  Number((await db.query(`SELECT count(*)::int n FROM "${table}" WHERE ${where}`, params)).rows[0].n);
const row = async (assignmentId: string) => (await db.query(`SELECT * FROM "UserRoleAssignment" WHERE "userRoleAssignmentId"=$1`, [assignmentId])).rows[0];
const deps = () => ({ db: runner, authorizer: authz, now: () => NOW });
const hospital = (key: keyof typeof H): ScopeRef => ({ type: "HOSPITAL", hospitalId: H[key] });

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = asSql(db);
  runner = asRunner(db);
  authz = createAuthorizer({ db: sql, now: () => NOW });

  await newRole("PROVINCIAL_SUPER_ADMIN", [[MANAGE, "ALLOW"]]);
  await newRole("HOSPITAL_ADMIN", [[MANAGE, "ALLOW"]]);
  await newRole("PROVINCIAL_MONITOR", []);
  await newRole("NURSE_WARD_ER_OT", []);
  await newRole("REGISTRATION_OFFICER", []);
  await newRole("BLOCKED_MANAGER", [[MANAGE, "DENY"]]);
  await newRole("RETIRED_ROLE", [], false);

  superId = await newUser();
  adminLrh = await newUser();
  adminKth = await newUser();
  plainId = await newUser();
  await give(superId, "PROVINCIAL_SUPER_ADMIN", { type: "PROVINCE" });
  await give(adminLrh, "HOSPITAL_ADMIN", hospital("LRH"));
  await give(adminKth, "HOSPITAL_ADMIN", hospital("KTH"));
  // These authorization fixtures represent already-enrolled privileged accounts; keep the reconciliation test isolated.
  await db.query(`UPDATE "GlobalUser" SET "mfaRequired"=true WHERE "userId" IN ($1::uuid,$2::uuid,$3::uuid)`, [superId, adminLrh, adminKth]);
});
afterAll(async () => {
  await db.end();
});

describe("assignment rules (pure)", () => {
  const ok = { userId: id(), roleCode: "NURSE_WARD_ER_OT", scope: { type: "PROVINCE" } as const };
  it("accepts a valid input and defaults the start to now", () => {
    const v = validateAssignInput(ok, NOW);
    expect(v.validFrom).toEqual(NOW);
    expect(v.validTo).toBeNull();
  });
  it("rejects bad ids, role codes and scopes", () => {
    expect(() => validateAssignInput({ ...ok, userId: "nope" }, NOW)).toThrow(ValidationError);
    expect(() => validateAssignInput({ ...ok, roleCode: "x" }, NOW)).toThrow(ValidationError);
    expect(() => validateAssignInput({ ...ok, scope: { type: "HOSPITAL", hospitalId: "nope" } }, NOW)).toThrow(ValidationError);
    expect(() => validateAssignInput({ ...ok, scope: { type: "GALAXY" } as never }, NOW)).toThrow(ValidationError);
  });
  it("blocks DISTRICT scope until D-14 is decided", () => {
    expect(() => validateAssignInput({ ...ok, scope: { type: "DISTRICT", districtId: PESHAWAR } }, NOW)).toThrow(/not available yet/);
  });
  it("checks the validity window", () => {
    const from = new Date("2026-12-01T00:00:00Z");
    expect(() => validateAssignInput({ ...ok, validFrom: from, validTo: from }, NOW)).toThrow(ValidationError);
    expect(() => validateAssignInput({ ...ok, validTo: new Date("2026-11-01T00:00:00Z") }, NOW)).toThrow(ValidationError);
    expect(() => validateAssignInput({ ...ok, validFrom: new Date("nope") }, NOW)).toThrow(ValidationError);
    expect(validateAssignInput({ ...ok, validFrom: from, validTo: new Date("2027-01-01T00:00:00Z") }, NOW).validTo).toEqual(new Date("2027-01-01T00:00:00Z"));
  });
  it("compares windows, computes the revoke end and the current flag", () => {
    const a = { validFrom: new Date("2026-01-01T00:00:00Z"), validTo: null };
    expect(sameWindow(a, { ...a })).toBe(true);
    expect(sameWindow(a, { ...a, validTo: new Date("2027-01-01T00:00:00Z") })).toBe(false);
    expect(revokedValidTo(a, NOW)).toEqual(NOW);
    expect(revokedValidTo({ validFrom: new Date("2027-01-01T00:00:00Z"), validTo: null }, NOW)).toBeNull();
    expect(revokedValidTo({ validFrom: a.validFrom, validTo: new Date("2026-06-01T00:00:00Z") }, NOW)).toEqual(new Date("2026-06-01T00:00:00Z"));
    expect(isCurrentWindow({ status: "ACTIVE", ...a }, NOW)).toBe(true);
    expect(isCurrentWindow({ status: "REVOKED", ...a }, NOW)).toBe(false);
    expect(isCurrentWindow({ status: "ACTIVE", validFrom: new Date("2027-01-01T00:00:00Z"), validTo: null }, NOW)).toBe(false);
    expect(isCurrentWindow({ status: "ACTIVE", ...a, validTo: new Date("2026-11-14T10:00:00Z") }, NOW)).toBe(false);
  });
  it("validates reason codes", () => {
    expect(validateReasonCode(undefined)).toBeNull();
    expect(validateReasonCode("TRANSFERRED")).toBe("TRANSFERRED");
    expect(() => validateReasonCode("has space")).toThrow(ValidationError);
  });
  it("the default privileged list follows IAM-002 and leaves the policy authority to the owner", () => {
    for (const c of ["PROVINCIAL_SUPER_ADMIN", "DEPUTY_COMMISSIONER", "PROVINCIAL_MONITOR", "HOSPITAL_MONITOR", "HOSPITAL_ADMIN"]) expect(DEFAULT_ASSIGNMENT_POLICY.privilegedRoleCodes.has(c)).toBe(true);
    expect(DEFAULT_ASSIGNMENT_POLICY.privilegedRoleCodes.has("PROVINCIAL_POLICY_AUTHORITY")).toBe(false);
  });
  it("M01 declares the event it now publishes", () => {
    expect(manifest.publishedEvents).toContain(ROLE_ASSIGNMENT_CHANGED);
  });
});

describe("assignRole", () => {
  it("assigns, ends the person's sessions, and writes audit + outbox", async () => {
    const target = await newUser();
    const before = await sv(target);
    const res = await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "REGISTRATION_OFFICER", scope: hospital("LRH"), reasonCode: "NEW_POSTING" });
    expect(res.created).toBe(true);

    const r = await row(res.assignmentId);
    expect(r).toMatchObject({ userId: target, roleId: roles.REGISTRATION_OFFICER, scopeType: "HOSPITAL", hospitalId: H.LRH, districtId: null, status: "ACTIVE", assignedByUserId: superId });
    expect(r.validFrom).toEqual(NOW);
    expect(r.validTo).toBeNull();
    expect(await sv(target)).toBe(before + 1n);
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(false);

    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1`, [res.assignmentId])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actionCode: "iam.role.assign", scopeType: "HOSPITAL", hospitalId: H.LRH, actorUserId: superId, outcome: "SUCCESS", reasonCode: "NEW_POSTING", resourceType: "UserRoleAssignment" });
    expect(audit[0].changeSummary).toMatchObject({ userId: target, roleCode: "REGISTRATION_OFFICER", scopeType: "HOSPITAL", sessionsEnded: true, mfaRequiredByPolicy: false, mfaRequirementChanged: false });

    const ob = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1`, [res.assignmentId])).rows;
    expect(ob).toHaveLength(1);
    expect(ob[0]).toMatchObject({ eventType: ROLE_ASSIGNMENT_CHANGED, scopeType: "HOSPITAL", hospitalId: H.LRH, status: "PENDING", aggregateType: "UserRoleAssignment" });
    expect(ob[0].idempotencyKey).toBe(deterministicUuid(`${ROLE_ASSIGNMENT_CHANGED}:ASSIGNED:${res.assignmentId}`));
    expect(ob[0].payload).toEqual({ assignmentId: res.assignmentId, userId: target, roleCode: "REGISTRATION_OFFICER", scopeType: "HOSPITAL", hospitalId: H.LRH, change: "ASSIGNED" });

    const active = await getActiveAssignments({ db: runner, now: () => NOW }, target);
    expect(active.map((a) => a.roleCode)).toEqual(["REGISTRATION_OFFICER"]);
  });

  it("a province-scope assignment writes PROVINCE audit and outbox with no hospital", async () => {
    const target = await newUser();
    const res = await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "PROVINCIAL_MONITOR", scope: { type: "PROVINCE" } });
    const a = (await db.query(`SELECT "scopeType","hospitalId" FROM "AuditEvent" WHERE "resourceId"=$1`, [res.assignmentId])).rows[0];
    const o = (await db.query(`SELECT "scopeType","hospitalId" FROM "OutboxEvent" WHERE "aggregateId"=$1`, [res.assignmentId])).rows[0];
    expect(a).toEqual({ scopeType: "PROVINCE", hospitalId: null });
    expect(o).toEqual({ scopeType: "PROVINCE", hospitalId: null });
  });

  it("a Hospital Admin assigns inside their own hospital only", async () => {
    const target = await newUser();
    const own = await assignRole(deps(), await ctxFor(adminLrh, H.LRH), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") });
    expect(own.created).toBe(true);
    // other hospital: the tenant guard fires when a hospital workspace is active, plain FORBIDDEN otherwise
    await expect(assignRole(deps(), await ctxFor(adminLrh, H.LRH), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH") })).rejects.toBeInstanceOf(TenantViolationError);
    await expect(assignRole(deps(), await ctxFor(adminLrh), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH") })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(assignRole(deps(), await ctxFor(adminLrh), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(1);
  });

  it("privileged roles need province-level authority", async () => {
    const target = await newUser();
    const input = { userId: target, roleCode: "HOSPITAL_ADMIN", scope: hospital("LRH"), validFrom: new Date("2027-01-01T00:00:00Z") };
    await expect(assignRole(deps(), await ctxFor(adminLrh), input)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(0);
    const assigned = await assignRole(deps(), await ctxFor(superId), input);
    expect(assigned.created).toBe(true);
    // MFA is required immediately, even for a future-dated privileged assignment.
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(true);
    const audit = (await db.query(`SELECT "changeSummary" FROM "AuditEvent" WHERE "resourceId"=$1`, [assigned.assignmentId])).rows[0];
    expect(audit.changeSummary).toMatchObject({ mfaRequiredByPolicy: true, mfaRequirementChanged: true });
  });

  it("does not weaken an existing MFA requirement when assigning a non-privileged role", async () => {
    const target = await newUser();
    await db.query(`UPDATE "GlobalUser" SET "mfaRequired"=true WHERE "userId"=$1`, [target]);
    await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "REGISTRATION_OFFICER", scope: hospital("LRH") });
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(true);
  });

  it("a person cannot change their own roles", async () => {
    const own = await ctxFor(superId);
    const n = await count("UserRoleAssignment", `"userId"=$1`, [superId]);
    await expect(assignRole(deps(), own, { userId: superId, roleCode: "NURSE_WARD_ER_OT", scope: { type: "PROVINCE" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assignRole(deps(), await ctxFor(adminLrh), { userId: adminLrh, roleCode: "REGISTRATION_OFFICER", scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [superId])).toBe(n);
  });

  it("refuses callers without authority, with a stale session, or without a user", async () => {
    const target = await newUser();
    const input = { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") };
    await expect(assignRole(deps(), await ctxFor(plainId), input)).rejects.toBeInstanceOf(ForbiddenError);
    const stale = await ctxFor(superId);
    await expect(assignRole(deps(), { ...stale, principal: { ...stale.principal, sessionVersion: 999n } }, input)).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(assignRole(deps(), systemContext(id()), input)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(0);
  });

  it("an explicit DENY on management beats an ALLOW", async () => {
    const mixed = await newUser();
    await give(mixed, "HOSPITAL_ADMIN", hospital("LRH"));
    await db.query(`UPDATE "GlobalUser" SET "mfaRequired"=true WHERE "userId"=$1`, [mixed]);
    await give(mixed, "BLOCKED_MANAGER", hospital("LRH"));
    const target = await newUser();
    await expect(assignRole(deps(), await ctxFor(mixed), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects an unknown person, role, inactive role and unknown hospital", async () => {
    const ctx = await ctxFor(superId);
    const target = await newUser();
    await expect(assignRole(deps(), ctx, { userId: id(), roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") })).rejects.toBeInstanceOf(NotFoundError);
    await expect(assignRole(deps(), ctx, { userId: target, roleCode: "NO_SUCH_ROLE", scope: hospital("LRH") })).rejects.toBeInstanceOf(NotFoundError);
    await expect(assignRole(deps(), ctx, { userId: target, roleCode: "RETIRED_ROLE", scope: hospital("LRH") })).rejects.toBeInstanceOf(NotFoundError);
    await expect(assignRole(deps(), ctx, { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: { type: "HOSPITAL", hospitalId: id() } })).rejects.toBeInstanceOf(NotFoundError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(0);
  });

  it("DISTRICT scope is refused until D-14 is decided", async () => {
    const target = await newUser();
    await expect(assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: { type: "DISTRICT", districtId: PESHAWAR } })).rejects.toBeInstanceOf(ValidationError);
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(0);
  });

  it("a retry returns the same assignment and writes nothing more; a different window conflicts", async () => {
    const target = await newUser();
    const input = { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH"), validTo: new Date("2027-06-01T00:00:00Z") };
    const first = await assignRole(deps(), await ctxFor(superId), input);
    const after = await sv(target);
    const again = await assignRole(deps(), await ctxFor(superId), input);
    expect(again).toEqual({ assignmentId: first.assignmentId, created: false });
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(1);
    expect(await count("AuditEvent", `"resourceId"=$1`, [first.assignmentId])).toBe(1);
    expect(await count("OutboxEvent", `"aggregateId"=$1`, [first.assignmentId])).toBe(1);
    expect(await sv(target)).toBe(after);
    await expect(assignRole(deps(), await ctxFor(superId), { ...input, validTo: null })).rejects.toBeInstanceOf(ConflictError);
  });

  it("the same role at a different place is a separate assignment", async () => {
    const target = await newUser();
    const a = await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") });
    const b = await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH") });
    expect(a.assignmentId).not.toBe(b.assignmentId);
  });

  it("a future start stays inert until it begins", async () => {
    const target = await newUser();
    const res = await assignRole(deps(), await ctxFor(superId), { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH"), validFrom: new Date("2026-12-01T00:00:00Z") });
    expect((await row(res.assignmentId)).status).toBe("ACTIVE");
    expect(await getActiveAssignments({ db: runner, now: () => NOW }, target)).toEqual([]);
    expect(await getActiveAssignments({ db: runner, now: () => new Date("2026-12-02T00:00:00Z") }, target)).toHaveLength(1);
  });

  it("gives real authority and ends old sessions: a new Hospital Admin acts only on a fresh session", async () => {
    const person = await newUser();
    const stale = await ctxFor(person, H.LRH);
    await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "HOSPITAL_ADMIN", scope: hospital("LRH") });
    const target = await newUser();
    const input = { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") };
    await expect(assignRole(deps(), stale, input)).rejects.toBeInstanceOf(UnauthenticatedError);
    expect((await assignRole(deps(), await ctxFor(person, H.LRH), input)).created).toBe(true);
  });

  it("rolls everything back when the outbox write fails", async () => {
    const target = await newUser();
    const before = await sv(target);
    const auditsBefore = await count("AuditEvent");
    const failing: TxRunner = {
      transaction: (fn) =>
        runner.transaction((tx) =>
          fn({
            $queryRawUnsafe: tx.$queryRawUnsafe,
            $executeRawUnsafe: async (q, ...v) => {
              if (q.includes('INTO "OutboxEvent"')) throw new Error("outbox down");
              return tx.$executeRawUnsafe(q, ...v);
            },
          }),
        ),
    };
    await expect(assignRole({ ...deps(), db: failing }, await ctxFor(superId), { userId: target, roleCode: "HOSPITAL_ADMIN", scope: hospital("LRH") })).rejects.toThrow("outbox down");
    expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(0);
    expect(await sv(target)).toBe(before);
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(false);
    expect(await count("AuditEvent")).toBe(auditsBefore);
  });

  it("two concurrent identical requests end with exactly one assignment", async () => {
    const db2 = new Client({ connectionString: TEST_URL });
    await db2.connect();
    try {
      const allow: Authorizer = { require: async () => {} };
      const target = await newUser();
      const ctx = await ctxFor(superId);
      const input = { userId: target, roleCode: "NURSE_WARD_ER_OT", scope: hospital("MMC") };
      const [a, b] = await Promise.all([
        assignRole({ db: asRunner(db), authorizer: allow, now: () => NOW }, ctx, input),
        assignRole({ db: asRunner(db2), authorizer: allow, now: () => NOW }, ctx, input),
      ]);
      expect([a.created, b.created].sort(compareAsText)).toEqual([false, true]);
      expect(a.assignmentId).toBe(b.assignmentId);
      expect(await count("UserRoleAssignment", `"userId"=$1`, [target])).toBe(1);
    } finally {
      await db2.end();
    }
  });
});


describe("enforcePrivilegedMfaPolicy", () => {
  it("secures existing and future-dated privileged assignments, ends sessions, audits, and is idempotent", async () => {
    const target = await newUser();
    const before = await sv(target);
    await give(target, "HOSPITAL_ADMIN", hospital("LRH"), { validFrom: "2027-01-01T00:00:00Z" });

    const first = await enforcePrivilegedMfaPolicy({ db: runner, now: () => NOW });
    expect(first).toEqual({ scanned: 1, enabled: 1 });
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(true);
    expect(await sv(target)).toBe(before + 1n);

    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.mfa.policy_enforced'`, [target])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorType: "SYSTEM", scopeType: "SYSTEM", outcome: "SUCCESS", reasonCode: "PRIVILEGED_ROLE" });
    expect(audit[0].changeSummary).toMatchObject({ roleCodes: ["HOSPITAL_ADMIN"], sessionsEnded: true, policy: "IAM-002" });

    const second = await enforcePrivilegedMfaPolicy({ db: runner, now: () => NOW });
    expect(second).toEqual({ scanned: 0, enabled: 0 });
    expect(await sv(target)).toBe(before + 1n);
    expect(await count("AuditEvent", `"resourceId"=$1 AND "actionCode"='iam.mfa.policy_enforced'`, [target])).toBe(1);
  });

  it("does not enable MFA for non-privileged or expired privileged assignments", async () => {
    const target = await newUser();
    await give(target, "NURSE_WARD_ER_OT", hospital("LRH"));
    await give(target, "HOSPITAL_ADMIN", hospital("KTH"), { validTo: "2026-11-14T09:00:00Z" });
    const result = await enforcePrivilegedMfaPolicy({ db: runner, now: () => NOW });
    expect(result).toEqual({ scanned: 0, enabled: 0 });
    expect((await db.query(`SELECT "mfaRequired" FROM "GlobalUser" WHERE "userId"=$1`, [target])).rows[0].mfaRequired).toBe(false);
  });
});

describe("revokeRoleAssignment", () => {
  it("revokes, ends sessions, ends the window now, and writes audit + outbox", async () => {
    const person = await newUser();
    const granted = await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "HOSPITAL_ADMIN", scope: hospital("LRH") });
    const before = await sv(person);
    const res = await revokeRoleAssignment({ ...deps(), now: () => LATER }, await ctxFor(superId), { assignmentId: granted.assignmentId, reasonCode: "LEFT_POST" });
    expect(res).toEqual({ assignmentId: granted.assignmentId, revoked: true });

    const r = await row(granted.assignmentId);
    expect(r.status).toBe("REVOKED");
    expect(r.validTo).toEqual(LATER);
    expect(await sv(person)).toBe(before + 1n);
    expect(await getActiveAssignments({ db: runner, now: () => NOW }, person)).toEqual([]);
    // authority is gone: the person (on a fresh session) can no longer assign
    await expect(assignRole(deps(), await ctxFor(person, H.LRH), { userId: await newUser(), roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);

    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.role.revoke'`, [granted.assignmentId])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ scopeType: "HOSPITAL", hospitalId: H.LRH, reasonCode: "LEFT_POST", actorUserId: superId });
    expect(audit[0].changeSummary).toMatchObject({ userId: person, roleCode: "HOSPITAL_ADMIN", statusBefore: "ACTIVE", sessionsEnded: true });
    const ob = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1 AND "payload"->>'change'='REVOKED'`, [granted.assignmentId])).rows;
    expect(ob).toHaveLength(1);
    expect(ob[0].idempotencyKey).toBe(deterministicUuid(`${ROLE_ASSIGNMENT_CHANGED}:REVOKED:${granted.assignmentId}`));
  });

  it("revoking in the same instant the assignment started keeps the window valid (validTo must stay after validFrom)", async () => {
    const person = await newUser();
    const granted = await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "NURSE_WARD_ER_OT", scope: hospital("MMC") });
    expect((await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: granted.assignmentId })).revoked).toBe(true);
    expect(await row(granted.assignmentId)).toMatchObject({ status: "REVOKED", validTo: null });
  });

  it("retrying a revoke is a no-op", async () => {
    const person = await newUser();
    const granted = await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") });
    await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: granted.assignmentId });
    const v = await sv(person);
    const audits = await count("AuditEvent", `"resourceId"=$1`, [granted.assignmentId]);
    expect(await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: granted.assignmentId })).toEqual({ assignmentId: granted.assignmentId, revoked: false });
    expect(await sv(person)).toBe(v);
    expect(await count("AuditEvent", `"resourceId"=$1`, [granted.assignmentId])).toBe(audits);
  });

  it("an assignment can be granted again after it was revoked", async () => {
    const person = await newUser();
    const input = { userId: person, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH") };
    const first = await assignRole(deps(), await ctxFor(superId), input);
    await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: first.assignmentId });
    const second = await assignRole(deps(), await ctxFor(superId), input);
    expect(second.created).toBe(true);
    expect(second.assignmentId).not.toBe(first.assignmentId);
  });

  it("a Hospital Admin revokes inside their hospital only, and cannot revoke privileged roles", async () => {
    const nurse = await newUser();
    const lrh = await give(nurse, "NURSE_WARD_ER_OT", hospital("LRH"));
    const kth = await give(nurse, "NURSE_WARD_ER_OT", hospital("KTH"));
    const peer = await newUser();
    const peerAdmin = await give(peer, "HOSPITAL_ADMIN", hospital("LRH"));

    await expect(revokeRoleAssignment(deps(), await ctxFor(adminLrh), { assignmentId: kth })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeRoleAssignment(deps(), await ctxFor(adminLrh), { assignmentId: peerAdmin })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await row(kth)).status).toBe("ACTIVE");
    expect((await row(peerAdmin)).status).toBe("ACTIVE");

    expect((await revokeRoleAssignment(deps(), await ctxFor(adminLrh, H.LRH), { assignmentId: lrh })).revoked).toBe(true);
    expect((await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: peerAdmin })).revoked).toBe(true);
  });

  it("an unknown id looks the same as another hospital's to a scoped caller, and is NOT_FOUND only to province authority", async () => {
    const ghost = id();
    await expect(revokeRoleAssignment(deps(), await ctxFor(adminLrh), { assignmentId: ghost })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: ghost })).rejects.toBeInstanceOf(NotFoundError);
    await expect(revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: "nope" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("a person cannot revoke their own role", async () => {
    const own = await give(adminLrh, "NURSE_WARD_ER_OT", hospital("LRH"));
    await expect(revokeRoleAssignment(deps(), await ctxFor(adminLrh), { assignmentId: own })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await row(own)).status).toBe("ACTIVE");
  });

  it("revokes a not-yet-started assignment without breaking the validity CHECK; PENDING can be revoked; EXPIRED is a no-op", async () => {
    const person = await newUser();
    const future = await give(person, "NURSE_WARD_ER_OT", hospital("LRH"), { validFrom: "2027-01-01T00:00:00Z" });
    expect((await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: future })).revoked).toBe(true);
    expect(await row(future)).toMatchObject({ status: "REVOKED", validTo: null });

    const pending = await give(person, "REGISTRATION_OFFICER", hospital("LRH"), { status: "PENDING" });
    expect((await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: pending })).revoked).toBe(true);

    const expired = await give(person, "REGISTRATION_OFFICER", hospital("KTH"), { status: "EXPIRED", validTo: "2026-02-01T00:00:00Z" });
    expect((await revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: expired })).revoked).toBe(false);
    expect((await row(expired)).status).toBe("EXPIRED");
  });

  it("an existing DISTRICT-scope assignment cannot be revoked yet (D-14), and only authorized callers learn that", async () => {
    const person = await newUser();
    const d = await give(person, "NURSE_WARD_ER_OT", { type: "DISTRICT", districtId: PESHAWAR });
    await expect(revokeRoleAssignment(deps(), await ctxFor(adminLrh), { assignmentId: d })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeRoleAssignment(deps(), await ctxFor(superId), { assignmentId: d })).rejects.toBeInstanceOf(ValidationError);
    expect((await row(d)).status).toBe("ACTIVE");
  });
});

describe("listAssignmentsForUser", () => {
  let person: string;
  let lrhId: string;
  let kthId: string;
  let provinceId: string;
  let revokedId: string;
  beforeAll(async () => {
    person = await newUser();
    lrhId = await give(person, "NURSE_WARD_ER_OT", hospital("LRH"));
    kthId = await give(person, "REGISTRATION_OFFICER", hospital("KTH"));
    provinceId = await give(person, "PROVINCIAL_MONITOR", { type: "PROVINCE" });
    revokedId = await give(person, "REGISTRATION_OFFICER", hospital("LRH"), { status: "REVOKED", validTo: "2026-03-01T00:00:00Z" });
  });

  it("province authority sees every assignment, with a current flag", async () => {
    const list = await listAssignmentsForUser(deps(), await ctxFor(superId), person, { type: "PROVINCE" });
    expect(list.map((a) => a.assignmentId).sort(compareAsText)).toEqual([lrhId, kthId, provinceId, revokedId].sort(compareAsText));
    const byId = Object.fromEntries(list.map((a) => [a.assignmentId, a]));
    expect(byId[lrhId]).toMatchObject({ roleCode: "NURSE_WARD_ER_OT", scopeType: "HOSPITAL", hospitalId: H.LRH, status: "ACTIVE", isCurrent: true, userId: person });
    expect(byId[revokedId]).toMatchObject({ status: "REVOKED", isCurrent: false });
    expect(byId[provinceId]).toMatchObject({ scopeType: "PROVINCE", hospitalId: null });
  });

  it("a Hospital Admin sees only the assignments inside their own hospital", async () => {
    const list = await listAssignmentsForUser(deps(), await ctxFor(adminLrh, H.LRH), person, hospital("LRH"));
    expect(list.map((a) => a.assignmentId).sort(compareAsText)).toEqual([lrhId, revokedId].sort(compareAsText));
  });

  it("refuses a scope the caller does not manage, and callers with no authority", async () => {
    await expect(listAssignmentsForUser(deps(), await ctxFor(adminLrh), person, hospital("KTH"))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listAssignmentsForUser(deps(), await ctxFor(adminLrh), person, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listAssignmentsForUser(deps(), await ctxFor(plainId), person, hospital("LRH"))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("an unknown person gives an empty list, and a bad id is a validation error", async () => {
    expect(await listAssignmentsForUser(deps(), await ctxFor(superId), id(), { type: "PROVINCE" })).toEqual([]);
    await expect(listAssignmentsForUser(deps(), await ctxFor(superId), "nope", { type: "PROVINCE" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("a role retired after the assignment makes it not current", async () => {
    const p = await newUser();
    const a = await give(p, "RETIRED_ROLE", hospital("LRH"));
    const list = await listAssignmentsForUser(deps(), await ctxFor(superId), p, { type: "PROVINCE" });
    expect(list.find((x) => x.assignmentId === a)?.isCurrent).toBe(false);
  });
});
