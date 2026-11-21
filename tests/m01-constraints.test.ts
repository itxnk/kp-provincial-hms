import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";

let db: Client;
let s: Awaited<ReturnType<typeof seed>>;

beforeAll(async () => {
  db = await resetAndMigrate();
  s = await seed(db);
});
afterAll(async () => {
  await db.end();
});

const assign = (over: Record<string, unknown>) => {
  const v = {
    userId: s.adminId,
    roleId: s.roleId,
    scopeType: "HOSPITAL",
    districtId: null,
    hospitalId: s.hospitalA,
    status: "ACTIVE",
    validTo: null,
    ...over,
  };
  return db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,now(),$7,$2,$8,now())`,
    [id(), v.userId, v.roleId, v.scopeType, v.districtId, v.hospitalId, v.validTo, v.status],
  );
};

describe("M01 migrations from empty", () => {
  it("applies and accepts valid scoped assignments", async () => {
    expect((await assign({})).rowCount).toBe(1);
    expect((await assign({ scopeType: "DISTRICT", districtId: s.districtA, hospitalId: null })).rowCount).toBe(1);
    expect((await assign({ scopeType: "PROVINCE", hospitalId: null })).rowCount).toBe(1);
    // What the database holds: one assignment of each scope, with the scope's own reference and no other.
    const r = await db.query(
      `SELECT "scopeType","districtId","hospitalId" FROM "UserRoleAssignment" WHERE "userId" = $1 ORDER BY "scopeType"`,
      [s.adminId],
    );
    expect(r.rows).toEqual([
      { scopeType: "DISTRICT", districtId: s.districtA, hospitalId: null },
      { scopeType: "HOSPITAL", districtId: null, hospitalId: s.hospitalA },
      { scopeType: "PROVINCE", districtId: null, hospitalId: null },
    ]);
  });

  it("rejects PROVINCE scope that carries a hospital", async () => {
    await expect(assign({ scopeType: "PROVINCE" })).rejects.toThrow(/ck_ura_scope/);
  });
  it("rejects DISTRICT scope without a district", async () => {
    await expect(assign({ scopeType: "DISTRICT", hospitalId: null })).rejects.toThrow(/ck_ura_scope/);
  });
  it("rejects HOSPITAL scope without a hospital", async () => {
    await expect(assign({ hospitalId: null })).rejects.toThrow(/ck_ura_scope/);
  });
  it("rejects an end date before the start date", async () => {
    await expect(assign({ validTo: new Date(Date.now() - 86400000) })).rejects.toThrow(/ck_ura_validity/);
  });
  it("rejects an unknown assignment status", async () => {
    await expect(assign({ status: "MAYBE" })).rejects.toThrow(/ck_ura_status/);
  });
  it("rejects an assignment to a hospital that does not exist", async () => {
    await expect(assign({ hospitalId: id() })).rejects.toThrow(/foreign key/);
  });

  it("rejects bad hospital tier/status and duplicate slugs", async () => {
    const ins = (tier: string, status: string, code: string, slug: string) =>
      db.query(
        `INSERT INTO "Hospital"("hospitalId","hospitalCode","slug","name","tier","districtId","status","updatedAt") VALUES ($1,$2,$3,'x',$4,$5,$6,now())`,
        [id(), code, slug, tier, s.districtA, status],
      );
    await expect(ins("MEGA", "DRAFT", "X1", "x1")).rejects.toThrow(/ck_hospital_tier/);
    await expect(ins("DHQ", "LIVE", "X2", "x2")).rejects.toThrow(/ck_hospital_status/);
    await expect(ins("DHQ", "DRAFT", "X3", "lrh")).rejects.toThrow(/Hospital_slug_key/);
  });

  it("rejects bad account status and duplicate emails", async () => {
    const ins = (status: string, email: string | null) =>
      db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","email","updatedAt") VALUES ($1,'U',$2,$3,now())`, [id(), status, email]);
    await expect(ins("GONE", null)).rejects.toThrow(/ck_globaluser_accountstatus/);
    await ins("ACTIVE", "a@example.com");
    await expect(ins("ACTIVE", "a@example.com")).rejects.toThrow(/GlobalUser_email_key/);
    await ins("ACTIVE", null);
    await ins("ACTIVE", null); // multiple NULL emails are allowed
  });

  it("blocks deleting a hospital that still has assignments", async () => {
    await expect(db.query(`DELETE FROM "Hospital" WHERE "hospitalId"=$1`, [s.hospitalA])).rejects.toThrow(/foreign key/);
  });
});
