// Issue 005: the migration helper must run folders in a fixed order, and its ordering must be tested without touching a real database.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { listMigrationFolders } from "./helpers";

const roots: string[] = [];
const makeDir = (names: string[], files: string[] = []) => {
  const root = mkdtempSync(join(tmpdir(), "kp-migrations-"));
  roots.push(root);
  for (const n of names) mkdirSync(join(root, n));
  for (const f of files) writeFileSync(join(root, f), "");
  return root;
};
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

describe("listMigrationFolders", () => {
  it("returns folders in name (timestamp) order whatever order the disk lists them in", () => {
    const dir = makeDir(["20261120100100_c6_checks", "20261113000000_m01_init", "20261120100000_c6_schedule", "20261116000000_pd_audit"]);
    expect(listMigrationFolders(dir)).toEqual(["20261113000000_m01_init", "20261116000000_pd_audit", "20261120100000_c6_schedule", "20261120100100_c6_checks"]);
  });
  it("puts a migration and its _checks follow-up in the right order when the timestamps tie on the prefix", () => {
    const dir = makeDir(["20261117100000_pd_records_prescriptions_checks", "20261117100000_pd_records_prescriptions"]);
    expect(listMigrationFolders(dir)).toEqual(["20261117100000_pd_records_prescriptions", "20261117100000_pd_records_prescriptions_checks"]);
  });
  it("ignores plain files such as migration_lock.toml", () => {
    const dir = makeDir(["20261113000000_a"], ["migration_lock.toml", "README.md"]);
    expect(listMigrationFolders(dir)).toEqual(["20261113000000_a"]);
  });
  it("is an empty list for an empty directory", () => {
    expect(listMigrationFolders(makeDir([]))).toEqual([]);
  });
  it("the real prisma/migrations folder is in strictly increasing order with no duplicate folder name", () => {
    const real = listMigrationFolders(join(process.cwd(), "prisma", "migrations"));
    expect(real.length).toBeGreaterThan(0);
    expect(new Set(real).size).toBe(real.length);
    for (let i = 1; i < real.length; i++) expect(real[i - 1]! < real[i]!, `${real[i - 1]} before ${real[i]}`).toBe(true);
    for (const name of real) expect(name).toMatch(/^\d{14}_[a-z0-9_]+$/);
  });
});
