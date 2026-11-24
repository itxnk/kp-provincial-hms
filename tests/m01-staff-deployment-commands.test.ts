// The staff deployment commands (deploy, change status, list, hospital pick-list) against a real database.
// The authorizer is a stub so only the command's own rules are under test; permission checks are recorded and asserted.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import { changeDeploymentStatus, deployStaff, listHospitalStaff, listStaffDeployments } from "../src/modules/identity-access";
import type { Authorizer } from "../src/shared/authorization";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";

let db: Client;
let s: Awaited<ReturnType<typeof seed>>;

const asSql = (c: Client): SqlDb => ({
  $executeRawUnsafe: async (q, ...v) => (await c.query(q, v as unknown[])).rowCount ?? 0,
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await c.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
});
const runner = (): TxRunner => ({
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
});

let checks: { permission: string; scope: unknown }[] = [];
let denied = new Set<string>();
const authorizer: Authorizer = {
  async require(_ctx, permission, scope) {
    checks.push({ permission, scope });
    if (denied.has(permission)) throw new ForbiddenError("no");
  },
} as Authorizer;
const deps = () => ({ db: runner(), authorizer });
const ctx = (): RequestContext => ({ principal: { kind: "USER", userId: s.adminId, sessionVersion: 1n }, activeHospitalId: null, correlationId: id() });

const newUser = async (name = "Synthetic Staff") => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,$2,'ACTIVE',now())`, [userId, name]);
  return userId;
};
const row = async (staffDeploymentId: string) =>
  (await db.query(`SELECT "employmentStatus","effectiveFrom"::text AS "effectiveFrom","effectiveTo"::text AS "effectiveTo" FROM "StaffDeployment" WHERE "staffDeploymentId"=$1`, [staffDeploymentId])).rows[0] as
    | { employmentStatus: string; effectiveFrom: string; effectiveTo: string | null }
    | undefined;
const auditCount = async (action: string) => Number((await db.query(`SELECT count(*) FROM "AuditEvent" WHERE "actionCode"=$1`, [action])).rows[0].count);

beforeAll(async () => {
  db = await resetAndMigrate();
  s = await seed(db);
});
afterAll(async () => {
  await db.end();
});
beforeEach(() => {
  checks = [];
  denied = new Set();
});

describe("deployStaff", () => {
  it("stores an ACTIVE deployment, writes an audit row and checks the permission at that hospital", async () => {
    const userId = await newUser();
    const { staffDeploymentId } = await deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: " MEDICAL_OFFICER ", effectiveFrom: "2026-12-01", effectiveTo: "2027-01-31" });
    expect(await row(staffDeploymentId)).toEqual({ employmentStatus: "ACTIVE", effectiveFrom: "2026-12-01", effectiveTo: "2027-01-31" });
    expect(checks).toEqual([{ permission: "staff.deployment.manage", scope: { type: "HOSPITAL", hospitalId: s.hospitalA } }]);
    expect(await auditCount("iam.deployment.created")).toBeGreaterThanOrEqual(1);
  });

  it("allows an open-ended deployment", async () => {
    const { staffDeploymentId } = await deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId: await newUser(), jobTitleCode: "NURSE", effectiveFrom: "2026-12-01" });
    expect((await row(staffDeploymentId))?.effectiveTo).toBeNull();
  });

  it.each([
    ["a bad hospital id", { hospitalId: "x" }, "hospitalId"],
    ["a bad user id", { userId: "x" }, "userId"],
    ["a job code that is too short", { jobTitleCode: "A" }, "jobTitleCode"],
    ["a job code with spaces", { jobTitleCode: "MEDICAL OFFICER" }, "jobTitleCode"],
    ["a date that is not a date", { effectiveFrom: "2026-02-30" }, "effectiveFrom"],
    ["a date in the wrong format", { effectiveFrom: "01/12/2026" }, "effectiveFrom"],
    ["an end day before the start day", { effectiveFrom: "2026-12-10", effectiveTo: "2026-12-09" }, "effectiveTo"],
  ])("refuses %s before checking anything else", async (_name, over, field) => {
    const input = { hospitalId: s.hospitalA, userId: await newUser(), jobTitleCode: "NURSE", effectiveFrom: "2026-12-01", ...over };
    const err = await deployStaff(deps(), ctx(), input).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toMatchObject({ field });
    expect(checks).toHaveLength(0);
  });

  it("refuses a system principal", async () => {
    const system = { ...ctx(), principal: { kind: "SYSTEM" } } as unknown as RequestContext;
    await expect(deployStaff(deps(), system, { hospitalId: s.hospitalA, userId: await newUser(), jobTitleCode: "NURSE", effectiveFrom: "2026-12-01" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("writes nothing when the permission check refuses", async () => {
    denied.add("staff.deployment.manage");
    const userId = await newUser();
    await expect(deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: "NURSE", effectiveFrom: "2026-12-01" })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await db.query(`SELECT 1 FROM "StaffDeployment" WHERE "userId"=$1`, [userId])).rowCount).toBe(0);
  });

  it("says the person was not found for an unknown user", async () => {
    await expect(deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId: id(), jobTitleCode: "NURSE", effectiveFrom: "2026-12-01" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses an overlapping deployment of the same person at the same hospital, but not at another hospital", async () => {
    const userId = await newUser();
    await deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: "NURSE", effectiveFrom: "2026-12-01", effectiveTo: "2026-12-31" });
    await expect(deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: "NURSE", effectiveFrom: "2026-12-15" })).rejects.toBeInstanceOf(ConflictError);
    await expect(deployStaff(deps(), ctx(), { hospitalId: s.hospitalB, userId, jobTitleCode: "NURSE", effectiveFrom: "2026-12-15" })).resolves.toHaveProperty("staffDeploymentId");
    await expect(deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: "NURSE", effectiveFrom: "2027-01-01" })).resolves.toHaveProperty("staffDeploymentId");
  });
});

describe("changeDeploymentStatus", () => {
  const make = async (from = "2026-12-01") => {
    const userId = await newUser();
    const { staffDeploymentId } = await deployStaff(deps(), ctx(), { hospitalId: s.hospitalA, userId, jobTitleCode: "NURSE", effectiveFrom: from });
    return staffDeploymentId;
  };
  const change = (staffDeploymentId: string, status: string, today = "2026-12-05", hospitalId = s.hospitalA) =>
    changeDeploymentStatus(deps(), ctx(), { hospitalId, staffDeploymentId, status, today });

  it("moves a deployment to leave and back without closing it", async () => {
    const d = await make();
    expect(await change(d, "ON_LEAVE")).toEqual({ status: "ON_LEAVE" });
    expect(await row(d)).toMatchObject({ employmentStatus: "ON_LEAVE", effectiveTo: null });
    await change(d, "ACTIVE");
    expect((await row(d))?.employmentStatus).toBe("ACTIVE");
    expect(await auditCount("iam.deployment.status")).toBeGreaterThanOrEqual(2);
  });

  it("does nothing, and writes no audit row, when the status is already the requested one", async () => {
    const d = await make();
    const before = await auditCount("iam.deployment.status");
    expect(await change(d, "ACTIVE")).toEqual({ status: "ACTIVE" });
    expect(await auditCount("iam.deployment.status")).toBe(before);
  });

  it("ends a deployment today, and never before it started", async () => {
    const started = await make("2026-12-01");
    await change(started, "ENDED", "2026-12-05");
    expect(await row(started)).toMatchObject({ employmentStatus: "ENDED", effectiveTo: "2026-12-05" });
    const future = await make("2027-03-01");
    await change(future, "ENDED", "2026-12-05");
    expect((await row(future))?.effectiveTo).toBe("2027-03-01");
  });

  it("treats ENDED as final", async () => {
    const d = await make();
    await change(d, "ENDED");
    await expect(change(d, "ACTIVE")).rejects.toBeInstanceOf(ConflictError);
  });

  it("answers not found for an unknown deployment, or one that belongs to another hospital", async () => {
    await expect(change(id(), "SUSPENDED")).rejects.toBeInstanceOf(NotFoundError);
    const d = await make();
    await expect(change(d, "SUSPENDED", "2026-12-05", s.hospitalB)).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each([
    ["ids that are not UUIDs", "x", "ACTIVE", "2026-12-05", "staffDeploymentId"],
    ["a status that does not exist", id(), "RETIRED", "2026-12-05", "status"],
    ["a date that is not a date", id(), "ACTIVE", "2026-13-01", "today"],
  ])("refuses %s", async (_n, deploymentId, status, today, field) => {
    const err = await change(deploymentId, status, today).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toMatchObject({ field });
  });

  it("changes nothing when the permission check refuses", async () => {
    const d = await make();
    denied.add("staff.deployment.manage");
    await expect(change(d, "SUSPENDED")).rejects.toBeInstanceOf(ForbiddenError);
    expect((await row(d))?.employmentStatus).toBe("ACTIVE");
  });

  it("refuses a system principal", async () => {
    const system = { ...ctx(), principal: { kind: "SYSTEM" } } as unknown as RequestContext;
    await expect(changeDeploymentStatus(deps(), system, { hospitalId: s.hospitalA, staffDeploymentId: id(), status: "ACTIVE", today: "2026-12-05" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("listStaffDeployments", () => {
  it("lists the deployments of one hospital after checking the permission there", async () => {
    const userId = await newUser("Listed Person");
    const { staffDeploymentId } = await deployStaff(deps(), ctx(), { hospitalId: s.hospitalB, userId, jobTitleCode: "NURSE", effectiveFrom: "2026-12-01" });
    checks = [];
    const rows = await listStaffDeployments(deps(), ctx(), s.hospitalB, { limit: 1000 });
    expect(rows.some((r) => JSON.stringify(r).includes(staffDeploymentId))).toBe(true);
    expect(checks).toEqual([{ permission: "staff.deployment.manage", scope: { type: "HOSPITAL", hospitalId: s.hospitalB } }]);
    expect(await listStaffDeployments(deps(), ctx(), s.hospitalB, { limit: 0 })).toHaveLength(1);
  });

  it("refuses a hospital id that is not a UUID", async () => {
    await expect(listStaffDeployments(deps(), ctx(), "x")).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("listHospitalStaff", () => {
  const assign = async (userId: string, hospitalId: string, status = "ACTIVE") =>
    db.query(
      `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","hospitalId","validFrom","assignedByUserId","status","updatedAt") VALUES ($1,$2,$3,'HOSPITAL',$4,now() - interval '1 day',$6,$5,now())`,
      [id(), userId, s.roleId, hospitalId, status, s.adminId],
    );

  it("lists people who hold a role at the hospital, by name, and only that hospital's", async () => {
    const a = await newUser("Aaa Listed");
    const b = await newUser("Bbb Elsewhere");
    await assign(a, s.hospitalA);
    await assign(b, s.hospitalB);
    const names = (await listHospitalStaff(deps(), ctx(), s.hospitalA)).map((r) => r.fullName);
    expect(names).toContain("Aaa Listed");
    expect(names).not.toContain("Bbb Elsewhere");
  });

  it("accepts session.revoke when staff.deployment.manage is refused, and refuses when both are", async () => {
    denied.add("staff.deployment.manage");
    await listHospitalStaff(deps(), ctx(), s.hospitalA);
    expect(checks.map((c) => c.permission)).toEqual(["staff.deployment.manage", "session.revoke"]);
    denied.add("session.revoke");
    await expect(listHospitalStaff(deps(), ctx(), s.hospitalA)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("does not hide other errors behind the second permission", async () => {
    const boom: Authorizer = { require: async () => { throw new Error("db down"); } } as Authorizer;
    await expect(listHospitalStaff({ db: runner(), authorizer: boom }, ctx(), s.hospitalA)).rejects.toThrow("db down");
  });

  it("refuses a hospital id that is not a UUID", async () => {
    await expect(listHospitalStaff(deps(), ctx(), "x")).rejects.toBeInstanceOf(ValidationError);
  });
});
