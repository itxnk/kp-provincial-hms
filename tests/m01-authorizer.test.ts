import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import { createAuthorizer, deterministicUuid, assignmentCovers, decide } from "../src/modules/identity-access";
import type { GrantRow } from "../src/modules/identity-access";
import { ForbiddenError, TenantViolationError, UnauthenticatedError, ValidationError } from "../src/shared/errors";
import { systemContext, type RequestContext } from "../src/shared/request-context";
import type { SqlDb } from "../src/shared/sql";
import { assertSameTenant, requireActiveHospital, tenantQuery } from "../src/shared/tenant-guard";

const NOW = new Date("2026-11-14T10:00:00Z");
const PERM = "hospital.registry.update";
const OTHER_PERM = "hospital.onboarding.manage";

const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;
const PESHAWAR = deterministicUuid("district:PSH");
const MARDAN = deterministicUuid("district:MRD");

let db: Client;
let sql: SqlDb;
let authz: ReturnType<typeof createAuthorizer>;
let adminId: string;
const roles: Record<string, string> = {};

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
  return roleId;
};
const assign = async (
  userId: string,
  roleCode: string,
  scope: { type: "PROVINCE" } | { type: "DISTRICT"; districtId: string } | { type: "HOSPITAL"; hospitalId: string },
  over: { status?: string; validFrom?: string; validTo?: string | null } = {},
) => {
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9,$10,now())`,
    [
      id(), userId, roles[roleCode], scope.type,
      scope.type === "DISTRICT" ? scope.districtId : null,
      scope.type === "HOSPITAL" ? scope.hospitalId : null,
      over.validFrom ?? "2026-01-01T00:00:00Z",
      over.validTo === undefined ? null : over.validTo,
      adminId, over.status ?? "ACTIVE",
    ],
  );
};
const ctxFor = (userId: string, activeHospitalId: string | null = null, sessionVersion = 1n): RequestContext => ({
  principal: { kind: "USER", userId, sessionVersion },
  activeHospitalId,
  correlationId: id(),
});

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = {
    $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0,
    $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await db.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
  };
  authz = createAuthorizer({ db: sql, now: () => NOW });
  adminId = await newUser();
  await newRole("PROVINCE_ROLE", [[PERM, "ALLOW"]]);
  await newRole("DISTRICT_ROLE", [[PERM, "ALLOW"]]);
  await newRole("HOSPITAL_ROLE", [[PERM, "ALLOW"]]);
  await newRole("OTHER_ROLE", [[OTHER_PERM, "ALLOW"]]);
  await newRole("DENY_ROLE", [[PERM, "DENY"]]);
  await newRole("INACTIVE_ROLE", [[PERM, "ALLOW"]], false);
});
afterAll(async () => {
  await db.end();
});

describe("dev hospital seed", () => {
  it("creates LRH, KTH, MMC as synthetic DRAFT rows in two districts, idempotently", async () => {
    await seedDevHospitals(db);
    const r = await db.query(`SELECT h."hospitalCode", h."status", h."tier", d."districtCode" FROM "Hospital" h JOIN "District" d USING("districtId") ORDER BY 1`);
    expect(r.rows).toEqual([
      { hospitalCode: "KTH", status: "DRAFT", tier: "TERTIARY", districtCode: "PSH" },
      { hospitalCode: "LRH", status: "DRAFT", tier: "TERTIARY", districtCode: "PSH" },
      { hospitalCode: "MMC", status: "DRAFT", tier: "TERTIARY", districtCode: "MRD" },
    ]);
  });
});

describe("scope rules (pure)", () => {
  const g = (scopeType: GrantRow["scopeType"], districtId: string | null, hospitalId: string | null, effect: GrantRow["effect"] = "ALLOW"): GrantRow => ({ scopeType, districtId, hospitalId, effect });
  it("province covers everything", () => {
    for (const s of [{ type: "PROVINCE" }, { type: "DISTRICT", districtId: MARDAN }, { type: "HOSPITAL", hospitalId: H.MMC }] as const)
      expect(assignmentCovers(g("PROVINCE", null, null), s, MARDAN)).toBe(true);
  });
  it("district covers its own district and hospitals only, never province", () => {
    const d = g("DISTRICT", PESHAWAR, null);
    expect(assignmentCovers(d, { type: "DISTRICT", districtId: PESHAWAR }, null)).toBe(true);
    expect(assignmentCovers(d, { type: "HOSPITAL", hospitalId: H.LRH }, PESHAWAR)).toBe(true);
    expect(assignmentCovers(d, { type: "HOSPITAL", hospitalId: H.MMC }, MARDAN)).toBe(false);
    expect(assignmentCovers(d, { type: "DISTRICT", districtId: MARDAN }, null)).toBe(false);
    expect(assignmentCovers(d, { type: "PROVINCE" }, null)).toBe(false);
  });
  it("hospital covers only itself", () => {
    const h = g("HOSPITAL", null, H.LRH);
    expect(assignmentCovers(h, { type: "HOSPITAL", hospitalId: H.LRH }, PESHAWAR)).toBe(true);
    expect(assignmentCovers(h, { type: "HOSPITAL", hospitalId: H.KTH }, PESHAWAR)).toBe(false);
    expect(assignmentCovers(h, { type: "DISTRICT", districtId: PESHAWAR }, null)).toBe(false);
    expect(assignmentCovers(h, { type: "PROVINCE" }, null)).toBe(false);
  });
  it("malformed rows never cover", () => {
    expect(assignmentCovers(g("DISTRICT", null, null), { type: "DISTRICT", districtId: PESHAWAR }, null)).toBe(false);
    expect(assignmentCovers(g("HOSPITAL", null, null), { type: "HOSPITAL", hospitalId: H.LRH }, PESHAWAR)).toBe(false);
  });
  it("explicit DENY beats ALLOW; no covering grant is its own reason", () => {
    const req = { type: "HOSPITAL", hospitalId: H.LRH } as const;
    expect(decide([g("PROVINCE", null, null), g("HOSPITAL", null, H.LRH, "DENY")], req, PESHAWAR)).toBe("DENY_EXPLICIT");
    expect(decide([g("HOSPITAL", null, H.KTH)], req, PESHAWAR)).toBe("DENY_NO_GRANT");
    expect(decide([], req, PESHAWAR)).toBe("DENY_NO_GRANT");
  });
});

describe("authorizer: permission and scope against the database", () => {
  it("province role may act anywhere, including all three hospitals", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
    for (const code of ["LRH", "KTH", "MMC"] as const) await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H[code] })).resolves.toBeUndefined();
  });

  it("district role (Peshawar) covers LRH and KTH, not MMC (Mardan), not province", async () => {
    const u = await newUser();
    await assign(u, "DISTRICT_ROLE", { type: "DISTRICT", districtId: PESHAWAR });
    await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H.LRH })).resolves.toBeUndefined();
    await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H.KTH })).resolves.toBeUndefined();
    await expect(authz.require(ctxFor(u), PERM, { type: "DISTRICT", districtId: PESHAWAR })).resolves.toBeUndefined();
    await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H.MMC })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(authz.require(ctxFor(u), PERM, { type: "DISTRICT", districtId: MARDAN })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("hospital role at LRH cannot act on KTH or MMC (tenant-negative)", async () => {
    const u = await newUser();
    await assign(u, "HOSPITAL_ROLE", { type: "HOSPITAL", hospitalId: H.LRH });
    await expect(authz.require(ctxFor(u, H.LRH), PERM, { type: "HOSPITAL", hospitalId: H.LRH })).resolves.toBeUndefined();
    for (const other of ["KTH", "MMC"] as const) {
      await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H[other] })).rejects.toBeInstanceOf(ForbiddenError);
    }
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a permission the role does not grant is refused", async () => {
    const u = await newUser();
    await assign(u, "OTHER_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(authz.require(ctxFor(u), OTHER_PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
  });

  it("an unknown permission code is refused", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u), "no.such.permission", { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("explicit DENY on a covering assignment overrides an ALLOW", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await assign(u, "DENY_ROLE", { type: "HOSPITAL", hospitalId: H.KTH });
    await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H.LRH })).resolves.toBeUndefined();
    await expect(authz.require(ctxFor(u), PERM, { type: "HOSPITAL", hospitalId: H.KTH })).rejects.toMatchObject({ details: { reason: "DENY_EXPLICIT" } });
  });

  it("assignments that are revoked, expired, pending or not yet valid grant nothing", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" }, { status: "REVOKED" });
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" }, { status: "EXPIRED" });
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" }, { status: "PENDING" });
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" }, { validTo: "2026-11-14T09:00:00Z" });
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" }, { validFrom: "2026-11-15T00:00:00Z" });
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("an inactive role grants nothing", async () => {
    const u = await newUser();
    await assign(u, "INACTIVE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a revocation after an earlier success blocks the next call (no stale grant)", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
    await db.query(`UPDATE "UserRoleAssignment" SET "status"='REVOKED' WHERE "userId"=$1`, [u]);
    await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("authorizer: principal and session", () => {
  it("suspended, locked, disabled and invited accounts are unauthenticated even with a grant", async () => {
    for (const status of ["SUSPENDED", "LOCKED", "DISABLED", "INVITED"]) {
      const u = await newUser(status);
      await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
      await expect(authz.require(ctxFor(u), PERM, { type: "PROVINCE" }), status).rejects.toBeInstanceOf(UnauthenticatedError);
    }
  });

  it("a stale sessionVersion is unauthenticated; bumping it revokes a previously good session", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u, null, 1n), PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
    await db.query(`UPDATE "GlobalUser" SET "sessionVersion"=2 WHERE "userId"=$1`, [u]);
    await expect(authz.require(ctxFor(u, null, 1n), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(authz.require(ctxFor(u, null, 2n), PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
  });

  it("a missing user, missing userId or missing sessionVersion is unauthenticated or refused", async () => {
    await expect(authz.require(ctxFor(id()), PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(authz.require({ ...ctxFor(adminId), principal: { kind: "USER", userId: null, sessionVersion: 1n } }, PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require({ ...ctxFor(u), principal: { kind: "USER", userId: u, sessionVersion: null } }, PERM, { type: "PROVINCE" })).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it("SYSTEM context is allowed; a SERVICE principal is refused", async () => {
    await expect(authz.require(systemContext(id()), PERM, { type: "PROVINCE" })).resolves.toBeUndefined();
    await expect(
      authz.require({ ...systemContext(id()), principal: { kind: "SERVICE", userId: null, sessionVersion: null } }, PERM, { type: "PROVINCE" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("authorizer: tenant guard", () => {
  it("even a province admin is blocked from another hospital while the request's active hospital is LRH", async () => {
    const u = await newUser();
    await assign(u, "PROVINCE_ROLE", { type: "PROVINCE" });
    await expect(authz.require(ctxFor(u, H.LRH), PERM, { type: "HOSPITAL", hospitalId: H.LRH })).resolves.toBeUndefined();
    await expect(authz.require(ctxFor(u, H.LRH), PERM, { type: "HOSPITAL", hospitalId: H.KTH })).rejects.toBeInstanceOf(TenantViolationError);
  });

  it("the tenant violation is raised before any permission lookup, so it holds even for a user with no grants", async () => {
    const u = await newUser();
    await expect(authz.require(ctxFor(u, H.LRH), PERM, { type: "HOSPITAL", hospitalId: H.MMC })).rejects.toBeInstanceOf(TenantViolationError);
  });
});

describe("tenant guard helpers", () => {
  const ctx = (active: string | null) => ctxFor(adminId, active);
  it("requireActiveHospital returns the context's hospital and refuses when there is none", () => {
    expect(requireActiveHospital(ctx(H.LRH))).toBe(H.LRH);
    expect(() => requireActiveHospital(ctx(null))).toThrow(ForbiddenError);
  });
  it("assertSameTenant accepts the active id or none, and rejects a different client-supplied id", () => {
    expect(assertSameTenant(ctx(H.LRH), undefined)).toBe(H.LRH);
    expect(assertSameTenant(ctx(H.LRH), H.LRH)).toBe(H.LRH);
    expect(() => assertSameTenant(ctx(H.LRH), H.KTH)).toThrow(TenantViolationError);
    expect(() => assertSameTenant(ctx(null), H.KTH)).toThrow(ForbiddenError);
  });
  it("tenantQuery forces the hospital filter from the context and appends it as the last parameter", () => {
    const q = tenantQuery(ctx(H.KTH), `SELECT 1 FROM "Ward" WHERE {{tenant}} AND "name"=$1`, ["A"]);
    expect(q.sql).toBe(`SELECT 1 FROM "Ward" WHERE "hospitalId" = $2::uuid AND "name"=$1`);
    expect(q.params).toEqual(["A", H.KTH]);
  });
  it("tenantQuery rejects SQL without (or with a repeated) placeholder and a context without a hospital", () => {
    expect(() => tenantQuery(ctx(H.KTH), `SELECT 1 FROM "Ward"`)).toThrow(ValidationError);
    expect(() => tenantQuery(ctx(H.KTH), `SELECT 1 WHERE {{tenant}} OR {{tenant}}`)).toThrow(ValidationError);
    expect(() => tenantQuery(ctx(null), `SELECT 1 WHERE {{tenant}}`)).toThrow(ForbiddenError);
  });
  it("end to end: a tenantQuery for LRH never returns KTH's rows", async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS "TenantProbe"("hospitalId" uuid, "v" text)`);
    await db.query(`INSERT INTO "TenantProbe" VALUES ($1,'lrh-row'),($2,'kth-row'),($3,'mmc-row')`, [H.LRH, H.KTH, H.MMC]);
    const q = tenantQuery(ctx(H.LRH), `SELECT "v" FROM "TenantProbe" WHERE {{tenant}} ORDER BY 1`);
    expect((await db.query(q.sql, q.params)).rows).toEqual([{ v: "lrh-row" }]);
  });
});
