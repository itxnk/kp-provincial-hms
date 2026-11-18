import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed, TEST_URL } from "./helpers";
import { createPrisma, createTxRunner } from "../src/shared/db";
import {
  canOpenHospital,
  commandRoleNames,
  getActiveAssignments,
  resolveWorkspaceAccess,
  roleNamesForHospital,
  type ActiveAssignment,
} from "../src/modules/identity-access";
import { listHospitalsByIds } from "../src/modules/hospital-registry";

const row = (o: Partial<ActiveAssignment>): ActiveAssignment => ({
  assignmentId: id(),
  roleCode: "R",
  roleName: "Role",
  scopeType: "HOSPITAL",
  districtId: null,
  hospitalId: null,
  ...o,
});

describe("workspace access rules (pure)", () => {
  const A = id();
  const B = id();
  it("opens a hospital only through a HOSPITAL-scope assignment to that hospital", () => {
    const access = resolveWorkspaceAccess([row({ hospitalId: A })]);
    expect(canOpenHospital(access, A)).toBe(true);
    expect(canOpenHospital(access, B)).toBe(false);
    expect(access.commandCentre).toBe(false);
  });
  it("province or district scope opens the command centre but no hospital workspace", () => {
    const access = resolveWorkspaceAccess([row({ scopeType: "PROVINCE" }), row({ scopeType: "DISTRICT", districtId: id() })]);
    expect(access).toEqual({ hospitalIds: [], commandCentre: true });
  });
  it("ignores a HOSPITAL assignment that has no hospital id and an unknown scope", () => {
    const access = resolveWorkspaceAccess([row({ hospitalId: null }), { ...row({}), scopeType: "OTHER" as never }]);
    expect(access).toEqual({ hospitalIds: [], commandCentre: false });
  });
  it("lists role names without duplicates, per hospital and for the command centre", () => {
    const rows = [
      row({ hospitalId: A, roleName: "Nurse" }),
      row({ hospitalId: A, roleName: "Nurse" }),
      row({ hospitalId: B, roleName: "Pharmacist" }),
      row({ scopeType: "PROVINCE", roleName: "Monitor" }),
    ];
    expect(roleNamesForHospital(rows, A)).toEqual(["Nurse"]);
    expect(roleNamesForHospital(rows, B)).toEqual(["Pharmacist"]);
    expect(commandRoleNames(rows)).toEqual(["Monitor"]);
  });
});

let db: Client;
let prisma: ReturnType<typeof createPrisma>;
let runner: ReturnType<typeof createTxRunner>;
let base: Awaited<ReturnType<typeof seed>>;
const NOW = new Date("2026-11-14T10:00:00Z");
const deps = () => ({ db: runner, now: () => NOW });

beforeAll(async () => {
  db = await resetAndMigrate();
  prisma = createPrisma(TEST_URL);
  runner = createTxRunner(prisma);
  base = await seed(db);
});
afterAll(async () => {
  await prisma.$disconnect();
  await db.end();
});

async function user(status = "ACTIVE") {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Ws Tester',$2,now())`, [userId, status]);
  return userId;
}
async function role(code: string, isActive = true) {
  const roleId = id();
  await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","isActive","updatedAt") VALUES ($1,$2,$3,'test',$4,now())`, [roleId, code, `Name ${code}`, isActive]);
  return roleId;
}
async function assign(o: { userId: string; roleId: string; scope: "PROVINCE" | "DISTRICT" | "HOSPITAL"; hospitalId?: string; districtId?: string; status?: string; validFrom?: string; validTo?: string | null }) {
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())`,
    [id(), o.userId, o.roleId, o.scope, o.districtId ?? null, o.hospitalId ?? null, o.validFrom ?? "2026-01-01T00:00:00Z", o.validTo ?? null, base.adminId, o.status ?? "ACTIVE"],
  );
}

describe("getActiveAssignments", () => {
  it("returns only current assignments: active, inside the window, role active, account active", async () => {
    const u = await user();
    const r = await role("WS_OK");
    const inactiveRole = await role("WS_INACTIVE", false);
    await assign({ userId: u, roleId: r, scope: "HOSPITAL", hospitalId: base.hospitalA });
    await assign({ userId: u, roleId: r, scope: "HOSPITAL", hospitalId: base.hospitalB, status: "REVOKED" });
    await assign({ userId: u, roleId: r, scope: "PROVINCE", validFrom: "2026-12-01T00:00:00Z" }); // not started
    await assign({ userId: u, roleId: r, scope: "DISTRICT", districtId: base.districtA, validTo: "2026-11-14T10:00:00Z" }); // ended exactly now
    await assign({ userId: u, roleId: inactiveRole, scope: "PROVINCE" });
    const rows = await getActiveAssignments(deps(), u);
    expect(rows.map((x) => [x.scopeType, x.hospitalId])).toEqual([["HOSPITAL", base.hospitalA]]);
    expect(rows[0]).toMatchObject({ roleCode: "WS_OK", roleName: "Name WS_OK", districtId: null });
  });
  it("returns nothing for a suspended account or a user with no assignments", async () => {
    const r = await role("WS_SUSP");
    const suspended = await user("SUSPENDED");
    await assign({ userId: suspended, roleId: r, scope: "PROVINCE" });
    expect(await getActiveAssignments(deps(), suspended)).toEqual([]);
    expect(await getActiveAssignments(deps(), await user())).toEqual([]);
  });
  it("tenant isolation: a hospital A assignment does not open hospital B", async () => {
    const u = await user();
    await assign({ userId: u, roleId: await role("WS_TENANT"), scope: "HOSPITAL", hospitalId: base.hospitalA });
    const access = resolveWorkspaceAccess(await getActiveAssignments(deps(), u));
    expect(canOpenHospital(access, base.hospitalA)).toBe(true);
    expect(canOpenHospital(access, base.hospitalB)).toBe(false);
  });
});

describe("listHospitalsByIds", () => {
  it("returns the requested hospitals in name order, skips retired ones, and returns nothing for no ids", async () => {
    await db.query(`UPDATE "Hospital" SET "status"='RETIRED' WHERE "hospitalId"=$1`, [base.hospitalB]);
    const list = await runner.transaction((tx) => listHospitalsByIds(tx, [base.hospitalB, base.hospitalA]));
    expect(list.map((h) => h.hospitalId)).toEqual([base.hospitalA]);
    expect(list[0]).toMatchObject({ slug: "lrh", name: "LRH", status: "DRAFT" });
    expect(await runner.transaction((tx) => listHospitalsByIds(tx, []))).toEqual([]);
  });
});
