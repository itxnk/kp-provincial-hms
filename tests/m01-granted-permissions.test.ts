import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import { allowedPermissionCodes, createAuthorizer, deterministicUuid, getGrantedPermissions } from "../src/modules/identity-access";
import type { PermissionGrantRow } from "../src/modules/identity-access";
import type { ScopeRef } from "../src/shared/authorization";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-14T10:00:00Z");
const A = "hospital.registry.update";
const B = "hospital.onboarding.manage";
const C = "clinical.example.act"; // stand-in for a deployment-gated permission (D-34 list is an owner decision)

const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;
const PESHAWAR = deterministicUuid("district:PSH");
const MARDAN = deterministicUuid("district:MRD");

let db: Client;
let sql: SqlDb;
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
};
const assign = async (userId: string, roleCode: string, scope: ScopeRef, over: { status?: string; validFrom?: string; validTo?: string | null } = {}) => {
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
const deploy = async (userId: string, hospitalId: string, over: { status?: string; from?: string; to?: string | null } = {}) => {
  await db.query(
    `INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","updatedAt")
     VALUES ($1,$2,$3,'MEDICAL_OFFICER',$4,$5::date,$6::date,now())`,
    [id(), hospitalId, userId, over.status ?? "ACTIVE", over.from ?? "2026-01-01", over.to === undefined ? null : over.to],
  );
};
const sorted = (...codes: string[]) => [...codes].sort(compareAsText);
const granted = async (userId: string, scope: ScopeRef, extra: { requiresDeployment?: (c: string) => boolean } = {}) =>
  [...(await getGrantedPermissions({ db: sql, now: () => NOW, ...extra }, userId, scope))].sort(compareAsText);

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = {
    $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0,
    $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await db.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
  };
  adminId = await newUser();
  await newRole("P_AB", [[A, "ALLOW"], [B, "ALLOW"]]);
  await newRole("D_A", [[A, "ALLOW"]]);
  await newRole("H_A", [[A, "ALLOW"]]);
  await newRole("H_B", [[B, "ALLOW"]]);
  await newRole("H_C", [[C, "ALLOW"]]);
  await newRole("DENY_A", [[A, "DENY"]]);
  await newRole("INACTIVE_A", [[A, "ALLOW"]], false);
});
afterAll(async () => {
  await db.end();
});

describe("allowedPermissionCodes (pure)", () => {
  const row = (permissionCode: string, scopeType: PermissionGrantRow["scopeType"], hospitalId: string | null, effect: PermissionGrantRow["effect"] = "ALLOW"): PermissionGrantRow => ({
    permissionCode, scopeType, districtId: null, hospitalId, effect,
  });
  const req = { type: "HOSPITAL", hospitalId: H.LRH } as const;
  it("returns each allowed code once, sorted; DENY on one code does not remove another", () => {
    const grants = [row(B, "PROVINCE", null), row(A, "PROVINCE", null), row(A, "HOSPITAL", H.LRH), row(B, "HOSPITAL", H.LRH, "DENY")];
    expect(allowedPermissionCodes(grants, req, PESHAWAR)).toEqual([A]);
  });
  it("returns nothing when no grant covers the scope or there are no grants", () => {
    expect(allowedPermissionCodes([row(A, "HOSPITAL", H.KTH)], req, PESHAWAR)).toEqual([]);
    expect(allowedPermissionCodes([], req, PESHAWAR)).toEqual([]);
  });
});

describe("getGrantedPermissions: scope and assignment rules against the database", () => {
  it("province assignment grants its permissions at province, district and every hospital", async () => {
    const u = await newUser();
    await assign(u, "P_AB", { type: "PROVINCE" });
    for (const scope of [{ type: "PROVINCE" }, { type: "DISTRICT", districtId: MARDAN }, { type: "HOSPITAL", hospitalId: H.MMC }] as ScopeRef[])
      expect(await granted(u, scope)).toEqual(sorted(A, B));
  });
  it("district assignment covers its district and its hospitals only", async () => {
    const u = await newUser();
    await assign(u, "D_A", { type: "DISTRICT", districtId: PESHAWAR });
    expect(await granted(u, { type: "DISTRICT", districtId: PESHAWAR })).toEqual([A]);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual([A]);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.KTH })).toEqual([A]);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.MMC })).toEqual([]);
    expect(await granted(u, { type: "DISTRICT", districtId: MARDAN })).toEqual([]);
    expect(await granted(u, { type: "PROVINCE" })).toEqual([]);
  });
  it("hospital assignment covers only that hospital and never a broader scope", async () => {
    const u = await newUser();
    await assign(u, "H_A", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual([A]);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.KTH })).toEqual([]);
    expect(await granted(u, { type: "DISTRICT", districtId: PESHAWAR })).toEqual([]);
    expect(await granted(u, { type: "PROVINCE" })).toEqual([]);
  });
  it("unions the permissions of several current assignments", async () => {
    const u = await newUser();
    await assign(u, "H_A", { type: "HOSPITAL", hospitalId: H.LRH });
    await assign(u, "H_B", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual(sorted(A, B));
  });
  it("an explicit DENY removes only that permission", async () => {
    const u = await newUser();
    await assign(u, "P_AB", { type: "PROVINCE" });
    await assign(u, "DENY_A", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual([B]);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.KTH })).toEqual(sorted(A, B));
  });
  it("ignores revoked, not-yet-started and ended assignments and inactive roles", async () => {
    const u = await newUser();
    await assign(u, "H_A", { type: "HOSPITAL", hospitalId: H.LRH }, { status: "REVOKED" });
    await assign(u, "H_A", { type: "HOSPITAL", hospitalId: H.LRH }, { validFrom: "2026-12-01T00:00:00Z" });
    await assign(u, "H_A", { type: "HOSPITAL", hospitalId: H.LRH }, { validTo: "2026-11-14T10:00:00Z" }); // ended exactly now
    await assign(u, "INACTIVE_A", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual([]);
  });
  it("gives an empty set for a suspended, locked or unknown account, and for a user with no assignments", async () => {
    const suspended = await newUser("SUSPENDED");
    await assign(suspended, "P_AB", { type: "PROVINCE" });
    expect(await granted(suspended, { type: "PROVINCE" })).toEqual([]);
    const locked = await newUser("LOCKED");
    await assign(locked, "P_AB", { type: "PROVINCE" });
    expect(await granted(locked, { type: "PROVINCE" })).toEqual([]);
    expect(await granted(id(), { type: "PROVINCE" })).toEqual([]);
    expect(await granted(await newUser(), { type: "PROVINCE" })).toEqual([]);
  });
  it("an unknown hospital id grants nothing through a district or hospital assignment", async () => {
    const u = await newUser();
    await assign(u, "D_A", { type: "DISTRICT", districtId: PESHAWAR });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: id() })).toEqual([]);
  });
});

describe("getGrantedPermissions: deployment rule (D-34)", () => {
  const gate = (code: string) => code === C;
  it("does not gate anything by default (the gated list is empty until the owners decide)", async () => {
    const u = await newUser();
    await assign(u, "H_C", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH })).toEqual([C]);
  });
  it("a gated permission needs an active deployment at that hospital", async () => {
    const u = await newUser();
    await assign(u, "H_C", { type: "HOSPITAL", hospitalId: H.LRH });
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH }, { requiresDeployment: gate })).toEqual([]);
    await deploy(u, H.LRH);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH }, { requiresDeployment: gate })).toEqual([C]);
  });
  it("suspended, ended, future and other-hospital deployments do not count", async () => {
    for (const over of [{ status: "SUSPENDED" }, { status: "ENDED" }, { to: "2026-11-13" }, { from: "2026-11-15" }]) {
      const u = await newUser();
      await assign(u, "H_C", { type: "HOSPITAL", hospitalId: H.LRH });
      await deploy(u, H.LRH, over);
      expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH }, { requiresDeployment: gate })).toEqual([]);
    }
    const u = await newUser();
    await assign(u, "H_C", { type: "HOSPITAL", hospitalId: H.LRH });
    await deploy(u, H.KTH);
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH }, { requiresDeployment: gate })).toEqual([]);
  });
  it("a gated permission is never granted at province or district scope; ungated ones are unaffected", async () => {
    const u = await newUser();
    await assign(u, "P_AB", { type: "PROVINCE" });
    await newRole("P_C", [[C, "ALLOW"]]);
    await assign(u, "P_C", { type: "PROVINCE" });
    await deploy(u, H.LRH);
    expect(await granted(u, { type: "PROVINCE" }, { requiresDeployment: gate })).toEqual(sorted(A, B));
    expect(await granted(u, { type: "DISTRICT", districtId: PESHAWAR }, { requiresDeployment: gate })).toEqual(sorted(A, B));
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.LRH }, { requiresDeployment: gate })).toEqual(sorted(A, B, C));
    expect(await granted(u, { type: "HOSPITAL", hospitalId: H.KTH }, { requiresDeployment: gate })).toEqual(sorted(A, B));
  });
});

describe("getGrantedPermissions agrees with the authorizer", () => {
  it("for every user, scope and permission: in the set exactly when authorizer.require allows it", async () => {
    const gate = (code: string) => code === C;
    const authz = createAuthorizer({ db: sql, now: () => NOW, requiresDeployment: gate });
    const p = await newUser();
    await assign(p, "P_AB", { type: "PROVINCE" });
    await assign(p, "DENY_A", { type: "HOSPITAL", hospitalId: H.KTH });
    const d = await newUser();
    await assign(d, "D_A", { type: "DISTRICT", districtId: PESHAWAR });
    await assign(d, "H_C", { type: "HOSPITAL", hospitalId: H.LRH });
    await deploy(d, H.LRH);
    const h = await newUser();
    await assign(h, "H_B", { type: "HOSPITAL", hospitalId: H.MMC });
    await assign(h, "H_C", { type: "HOSPITAL", hospitalId: H.MMC });
    await deploy(h, H.MMC, { status: "SUSPENDED" });
    const scopes: ScopeRef[] = [
      { type: "PROVINCE" },
      { type: "DISTRICT", districtId: PESHAWAR },
      { type: "DISTRICT", districtId: MARDAN },
      { type: "HOSPITAL", hospitalId: H.LRH },
      { type: "HOSPITAL", hospitalId: H.KTH },
      { type: "HOSPITAL", hospitalId: H.MMC },
    ];
    for (const userId of [p, d, h]) {
      const ctx: RequestContext = { principal: { kind: "USER", userId, sessionVersion: 1n }, activeHospitalId: null, correlationId: id() };
      for (const scope of scopes) {
        const set = new Set(await granted(userId, scope, { requiresDeployment: gate }));
        for (const code of [A, B, C]) {
          const allowed = await authz.require(ctx, code, scope).then(() => true, () => false);
          expect(set.has(code), `${code} at ${JSON.stringify(scope)}`).toBe(allowed);
        }
      }
    }
  });
});
