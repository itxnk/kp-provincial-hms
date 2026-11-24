import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import { createAuthorizer, deterministicUuid, DEPLOYMENT_REQUIRED_PERMISSIONS, isDeploymentActive, utcDay } from "../src/modules/identity-access";
import { ForbiddenError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb } from "../src/shared/sql";

const NOW = new Date("2026-11-14T10:00:00Z");
const TODAY = "2026-11-14";
const GATED = "clinical.example.act"; // stand-in permission; the real gated list is an owner decision (D-34)
const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;

let db: Client;
let sql: SqlDb;

const user = async () => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic Staff','ACTIVE',now())`, [userId]);
  return userId;
};
const deploy = async (
  userId: string,
  hospitalId: string,
  over: { status?: string; from?: string; to?: string | null; supervisor?: string | null; dept?: string | null; specialty?: string | null } = {},
) => {
  const staffDeploymentId = id();
  await db.query(
    `INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","specialtyId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","supervisorDeploymentId","updatedAt")
     VALUES ($1,$2,$3,$4,$5,'MEDICAL_OFFICER',$6,$7::date,$8::date,$9,now())`,
    [staffDeploymentId, hospitalId, userId, over.dept ?? null, over.specialty ?? null, over.status ?? "ACTIVE", over.from ?? "2026-01-01", over.to === undefined ? null : over.to, over.supervisor ?? null],
  );
  return staffDeploymentId;
};
/** Reads the stored row back, so a test proves what the database holds and not only that the insert did not throw. */
const stored = async (staffDeploymentId: string) => {
  const r = await db.query(
    `SELECT "hospitalId","userId","hospitalDepartmentId","specialtyId","employmentStatus","effectiveFrom"::text AS "effectiveFrom","effectiveTo"::text AS "effectiveTo" FROM "StaffDeployment" WHERE "staffDeploymentId"=$1`,
    [staffDeploymentId],
  );
  return r.rows[0] as { hospitalId: string; userId: string; hospitalDepartmentId: string | null; specialtyId: string | null; employmentStatus: string; effectiveFrom: string; effectiveTo: string | null } | undefined;
};
const ctxFor = (userId: string, active: string | null = null): RequestContext => ({ principal: { kind: "USER", userId, sessionVersion: 1n }, activeHospitalId: active, correlationId: id() });

/** Grants the gated permission to a user at PROVINCE scope, so only the deployment rule decides. */
const grantProvince = async (userId: string) => {
  const roleId = id();
  await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","updatedAt") VALUES ($1,$2,$2,'t',now())`, [roleId, `R_${roleId}`]);
  await db.query(`INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt") VALUES ($1,$2,'x','y','t',now()) ON CONFLICT ("permissionCode") DO NOTHING`, [id(), GATED]);
  await db.query(`INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt") SELECT $1,$2,"permissionId",'ALLOW',now() FROM "Permission" WHERE "permissionCode"=$3`, [id(), roleId, GATED]);
  const admin = await user();
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","validFrom","assignedByUserId","status","updatedAt") VALUES ($1,$2,$3,'PROVINCE','2026-01-01',$4,'ACTIVE',now())`,
    [id(), userId, roleId, admin],
  );
};

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = {
    $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0,
    $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await db.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
  };
});
afterAll(async () => {
  await db.end();
});

describe("StaffDeployment constraints", () => {
  it("accepts a valid deployment with open end date and plain department/specialty ids (FKs come later, D-34)", async () => {
    const u = await user();
    const dept = id();
    const specialty = id();
    const sid = await deploy(u, H.LRH, { dept, specialty });
    expect(await stored(sid)).toEqual({ hospitalId: H.LRH, userId: u, hospitalDepartmentId: dept, specialtyId: specialty, employmentStatus: "ACTIVE", effectiveFrom: "2026-01-01", effectiveTo: null });
  });
  it("rejects an unknown employmentStatus", async () => {
    await expect(deploy(await user(), H.LRH, { status: "RETIRED" })).rejects.toThrow(/ck_staff_deployment_status/);
  });
  it("accepts every canonical status", async () => {
    for (const status of ["ACTIVE", "ON_LEAVE", "SUSPENDED", "ENDED"]) {
      const sid = await deploy(await user(), H.LRH, { status });
      expect((await stored(sid))?.employmentStatus, status).toBe(status);
    }
  });
  it("rejects effectiveTo before effectiveFrom, accepts equal dates", async () => {
    const u = await user();
    await expect(deploy(u, H.LRH, { from: "2026-05-02", to: "2026-05-01" })).rejects.toThrow(/ck_staff_deployment_dates/);
    const sid = await deploy(u, H.LRH, { from: "2026-05-01", to: "2026-05-01" });
    expect(await stored(sid)).toMatchObject({ effectiveFrom: "2026-05-01", effectiveTo: "2026-05-01" });
  });
  it("rejects an unknown hospital or user", async () => {
    await expect(deploy(await user(), id())).rejects.toThrow(/StaffDeployment_hospitalId_fkey/);
    await expect(deploy(id(), H.LRH)).rejects.toThrow(/StaffDeployment_userId_fkey/);
  });
  it("supervisor must be a deployment at the SAME hospital (composite FK)", async () => {
    const boss = await deploy(await user(), H.LRH);
    await deploy(await user(), H.LRH, { supervisor: boss });
    await expect(deploy(await user(), H.KTH, { supervisor: boss })).rejects.toThrow(/supervisorDeploymentId_fkey/);
  });
  it("a deployment cannot supervise itself", async () => {
    const u = await user();
    const sid = await deploy(u, H.LRH);
    await expect(db.query(`UPDATE "StaffDeployment" SET "supervisorDeploymentId"="staffDeploymentId" WHERE "staffDeploymentId"=$1`, [sid])).rejects.toThrow(/ck_staff_deployment_not_own_supervisor/);
  });
  it("a hospital with deployments cannot be deleted (RESTRICT)", async () => {
    await expect(db.query(`DELETE FROM "Hospital" WHERE "hospitalId"=$1`, [H.LRH])).rejects.toThrow();
  });
});

describe("isDeploymentActive (pure)", () => {
  const row = (o: Partial<Parameters<typeof isDeploymentActive>[0]> = {}) => ({ hospitalId: "h", employmentStatus: "ACTIVE", effectiveFrom: "2026-01-01", effectiveTo: null, ...o });
  it("is active inside the window, inclusive at both ends, open-ended allowed", () => {
    expect(isDeploymentActive(row(), TODAY)).toBe(true);
    expect(isDeploymentActive(row({ effectiveFrom: TODAY }), TODAY)).toBe(true);
    expect(isDeploymentActive(row({ effectiveTo: TODAY }), TODAY)).toBe(true);
  });
  it("is not active before start, after end, or in any non-ACTIVE status", () => {
    expect(isDeploymentActive(row({ effectiveFrom: "2026-11-15" }), TODAY)).toBe(false);
    expect(isDeploymentActive(row({ effectiveTo: "2026-11-13" }), TODAY)).toBe(false);
    for (const s of ["ON_LEAVE", "SUSPENDED", "ENDED"]) expect(isDeploymentActive(row({ employmentStatus: s }), TODAY)).toBe(false);
  });
  it("utcDay formats an instant as a UTC calendar day", () => {
    expect(utcDay(new Date("2026-11-14T23:30:00Z"))).toBe("2026-11-14");
    expect(utcDay(new Date("2026-11-15T00:00:00Z"))).toBe("2026-11-15");
  });
  it("nothing is gated by default until the owners list permissions", () => {
    expect(DEPLOYMENT_REQUIRED_PERMISSIONS.size).toBe(0);
  });
});

describe("authorizer: active deployment check", () => {
  const gated = () => createAuthorizer({ db: sql, now: () => NOW, requiresDeployment: (c) => c === GATED });
  const at = (h: string) => ({ type: "HOSPITAL", hospitalId: h }) as const;

  it("a gated permission passes with an active deployment at that hospital", async () => {
    const u = await user();
    await grantProvince(u);
    await deploy(u, H.LRH);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).resolves.toBeUndefined();
  });
  it("fails with no deployment at all, and a deployment at another hospital does not count", async () => {
    const u = await user();
    await grantProvince(u);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).rejects.toMatchObject({ details: { reason: "NO_ACTIVE_DEPLOYMENT" } });
    await deploy(u, H.KTH);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(gated().require(ctxFor(u), GATED, at(H.KTH))).resolves.toBeUndefined();
  });
  it("fails for ON_LEAVE, SUSPENDED, ENDED, future-dated and expired deployments", async () => {
    for (const over of [{ status: "ON_LEAVE" }, { status: "SUSPENDED" }, { status: "ENDED" }, { from: "2026-11-15" }, { to: "2026-11-13" }]) {
      const u = await user();
      await grantProvince(u);
      await deploy(u, H.LRH, over);
      await expect(gated().require(ctxFor(u), GATED, at(H.LRH)), JSON.stringify(over)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
  it("another active deployment makes it pass even when an older one has ended", async () => {
    const u = await user();
    await grantProvince(u);
    await deploy(u, H.LRH, { status: "ENDED", to: "2026-06-30" });
    await deploy(u, H.LRH, { from: "2026-07-01" });
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).resolves.toBeUndefined();
  });
  it("suspending the deployment blocks the very next call (no stale pass)", async () => {
    const u = await user();
    await grantProvince(u);
    const sid = await deploy(u, H.LRH);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).resolves.toBeUndefined();
    await db.query(`UPDATE "StaffDeployment" SET "employmentStatus"='SUSPENDED' WHERE "staffDeploymentId"=$1`, [sid]);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("a gated permission cannot be used at PROVINCE or DISTRICT scope", async () => {
    const u = await user();
    await grantProvince(u);
    await deploy(u, H.LRH);
    await expect(gated().require(ctxFor(u), GATED, { type: "PROVINCE" })).rejects.toMatchObject({ details: { reason: "DEPLOYMENT_NEEDS_HOSPITAL_SCOPE" } });
    await expect(gated().require(ctxFor(u), GATED, { type: "DISTRICT", districtId: deterministicUuid("district:PSH") })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("a permission that is not gated ignores deployments (default behaviour)", async () => {
    const u = await user();
    await grantProvince(u);
    await expect(createAuthorizer({ db: sql, now: () => NOW }).require(ctxFor(u), GATED, at(H.MMC))).resolves.toBeUndefined();
  });
  it("the permission check still comes first: a deployment alone grants nothing", async () => {
    const u = await user();
    await deploy(u, H.LRH);
    await expect(gated().require(ctxFor(u), GATED, at(H.LRH))).rejects.toMatchObject({ details: { reason: "DENY_NO_GRANT" } });
  });
});
