import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "pg";
import { resetAndMigrate, seed } from "./helpers";
import type { SqlTx } from "../src/shared/audit-outbox";
import { PERMISSIONS, ROLES, ROLE_GRANTS } from "../src/modules/identity-access/seed/catalogue.data";
import { deterministicUuid, seedAccessCatalogue } from "../src/modules/identity-access";
import { M01_PERMISSIONS } from "../src/modules/identity-access/permissions";
import { compareAsText } from "@/shared/compare";

const doc = readFileSync(join(process.cwd(), "docs", "source", "roles-permissions.md"), "utf8").split("\n");
const between = (startRe: RegExp, endRe: RegExp) => {
  const s = doc.findIndex((l) => startRe.test(l));
  const e = doc.findIndex((l, i) => i > s && endRe.test(l));
  return doc.slice(s + 1, e < 0 ? undefined : e);
};
const firstCells = (rows: string[], re: RegExp) =>
  rows.filter((l) => l.startsWith("| ")).map((l) => l.slice(2).split(" |")[0]!.trim()).filter((c) => re.test(c));

let db: Client;
let tx: SqlTx;
beforeAll(async () => {
  db = await resetAndMigrate();
  tx = { $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0 };
});
afterAll(async () => {
  await db.end();
});

const n = async (sql: string) => Number((await db.query(sql)).rows[0].n);

describe("catalogue data matches docs/source/roles-permissions.md (drift guard)", () => {
  it("has exactly the Appendix A role codes", () => {
    const docRoles = firstCells(between(/^# Appendix A/, /^\*\*PORTAL PRINCIPALS/), /^[A-Z][A-Z_]+$/);
    expect(ROLES.map((r) => r.roleCode).sort(compareAsText)).toEqual([...docRoles].sort(compareAsText));
  });
  it("has exactly the section 9 permission codes", () => {
    const docPerms = firstCells(between(/^# 9\. Canonical Permission Code Catalogue/, /^# 10\. /), /^[a-z][a-z0-9_.]*$/);
    expect(PERMISSIONS.map((p) => p.permissionCode).sort(compareAsText)).toEqual([...docPerms].sort(compareAsText));
  });
  it("splits codes into resource and action at the last dot and fits the column sizes", () => {
    for (const p of PERMISSIONS) {
      expect(`${p.resourceCode}.${p.actionCode}`).toBe(p.permissionCode);
      expect(p.permissionCode.length).toBeLessThanOrEqual(100);
      expect(p.resourceCode.length).toBeLessThanOrEqual(60);
      expect(p.actionCode.length).toBeLessThanOrEqual(40);
    }
  });
  it("does not seed patient portal principals as staff roles", () => {
    const codes = ROLES.map((r) => r.roleCode);
    for (const c of ["PATIENT_PORTAL_USER", "AUTHORIZED_GUARDIAN_CONTEXT", "GUARDIAN_CONTEXT", "PATIENT_ASSISTED_REGISTRATION"])
      expect(codes).not.toContain(c);
  });
  it("only grants known roles and permissions, once each", () => {
    const roles = new Set(ROLES.map((r) => r.roleCode));
    const perms = new Set(PERMISSIONS.map((p) => p.permissionCode));
    const seen = new Set<string>();
    for (const g of ROLE_GRANTS) {
      expect(roles.has(g.roleCode), g.roleCode).toBe(true);
      expect(perms.has(g.permissionCode), g.permissionCode).toBe(true);
      const k = `${g.roleCode}|${g.permissionCode}`;
      expect(seen.has(k), `duplicate ${k}`).toBe(false);
      seen.add(k);
    }
  });
});

describe("privacy invariants from the matrix", () => {
  const grantsOf = (role: string) => ROLE_GRANTS.filter((g) => g.roleCode === role).map((g) => g.permissionCode);
  it("read-only roles hold only read permissions", () => {
    const readOnly = ROLES.filter((r) => r.isReadOnly).map((r) => r.roleCode);
    expect(readOnly.sort(compareAsText)).toEqual(["DEPUTY_COMMISSIONER", "HOSPITAL_MONITOR", "PROVINCIAL_MONITOR"]);
    for (const r of readOnly)
      for (const code of grantsOf(r)) expect(PERMISSIONS.find((p) => p.permissionCode === code)!.actionCode, `${r} ${code}`).toMatch(/^read/);
  });
  it("governance and monitoring roles get no patient-record or clinical permission", () => {
    const governance = ["PROVINCIAL_SUPER_ADMIN", "DEPUTY_COMMISSIONER", "PROVINCIAL_MONITOR", "HOSPITAL_ADMIN", "HOSPITAL_MONITOR", "PROVINCIAL_POLICY_AUTHORITY"];
    for (const r of governance)
      for (const code of grantsOf(r)) expect(code, `${r} must not hold ${code}`).not.toMatch(/^(patient\.(record|history)|clinical|encounter|medication|diagnostic)\./);
  });
});

describe("seedAccessCatalogue", () => {
  it("seeds an empty database and is idempotent", async () => {
    const r1 = await seedAccessCatalogue(tx);
    expect(r1).toEqual({ roles: ROLES.length, permissions: PERMISSIONS.length, grants: ROLE_GRANTS.length });
    const snapshot = async () =>
      (await db.query(`SELECT "roleId","roleCode" FROM "Role" ORDER BY "roleCode"`)).rows.map((r) => `${r.roleCode}:${r.roleId}`).join(",");
    const before = await snapshot();
    await seedAccessCatalogue(tx);
    expect(await snapshot()).toBe(before);
    expect(await n(`SELECT count(*)::int n FROM "Role"`)).toBe(ROLES.length);
    expect(await n(`SELECT count(*)::int n FROM "Permission"`)).toBe(PERMISSIONS.length);
    expect(await n(`SELECT count(*)::int n FROM "RolePermission"`)).toBe(ROLE_GRANTS.length);
    expect(await n(`SELECT count(*)::int n FROM "RolePermission" WHERE "effect"<>'ALLOW'`)).toBe(0);
  });

  it("uses deterministic ids", async () => {
    const row = (await db.query(`SELECT "roleId" FROM "Role" WHERE "roleCode"='HOSPITAL_ADMIN'`)).rows[0];
    expect(row.roleId).toBe(deterministicUuid("role:HOSPITAL_ADMIN"));
    expect(deterministicUuid("x")).toBe(deterministicUuid("x"));
    expect(deterministicUuid("x")).not.toBe(deterministicUuid("y"));
    expect(deterministicUuid("x")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("attaches grants to a role row that already exists under a different id", async () => {
    const db2 = await resetAndMigrate();
    try {
      await seed(db2); // inserts HOSPITAL_ADMIN with a random id
      const tx2: SqlTx = { $executeRawUnsafe: async (q, ...v) => (await db2.query(q, v as unknown[])).rowCount ?? 0 };
      await seedAccessCatalogue(tx2);
      const row = (
        await db2.query(
          `SELECT count(*)::int n FROM "RolePermission" rp JOIN "Role" r USING("roleId") WHERE r."roleCode"='HOSPITAL_ADMIN'`,
        )
      ).rows[0];
      expect(row.n).toBe(ROLE_GRANTS.filter((g) => g.roleCode === "HOSPITAL_ADMIN").length);
      expect(await n(`SELECT count(*)::int n FROM "Role"`)).toBe(ROLES.length);
    } finally {
      await db2.end();
    }
  });
});

describe("M01 manifest", () => {
  it("declares only permission codes that exist in the catalogue", () => {
    const codes = new Set(PERMISSIONS.map((p) => p.permissionCode));
    for (const p of M01_PERMISSIONS) expect(codes.has(p.code), p.code).toBe(true);
  });
});
