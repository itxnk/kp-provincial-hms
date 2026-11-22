import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { compareCodeUnits } from "@/shared/compare";
import "dotenv/config";

export const TEST_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://kp:kp_dev_password@localhost:5432/kp_hms_test?schema=public";

/**
 * The migration folders in the order they must run: by folder name (a UTC timestamp prefix), compared by code unit so the order never depends on
 * the machine's language. Files and hidden entries are ignored.
 */
export function listMigrationFolders(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(compareCodeUnits);
}

/** Drop everything and re-apply every migration in order: proves migrate-from-empty works. */
export async function resetAndMigrate(): Promise<Client> {
  const db = new Client({ connectionString: TEST_URL });
  await db.connect();
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  const dir = join(process.cwd(), "prisma", "migrations");
  const folders = listMigrationFolders(dir);
  for (const f of folders) await db.query(readFileSync(join(dir, f, "migration.sql"), "utf8"));
  return db;
}

export const id = () => randomUUID();

export async function seed(db: Client) {
  const districtA = id();
  const hospitalA = id();
  const hospitalB = id();
  const adminId = id();
  await db.query(
    `INSERT INTO "District"("districtId","districtCode","name","updatedAt") VALUES ($1,'PSH','Peshawar',now())`,
    [districtA],
  );
  for (const [hid, code] of [[hospitalA, "LRH"], [hospitalB, "KTH"]] as const) {
    await db.query(
      `INSERT INTO "Hospital"("hospitalId","hospitalCode","slug","name","tier","districtId","status","updatedAt")
       VALUES ($1,$2::varchar,lower($2::varchar),$2::varchar,'TERTIARY',$3,'DRAFT',now())`,
      [hid, code, districtA],
    );
  }
  await db.query(
    `INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Test Admin','ACTIVE',now())`,
    [adminId],
  );
  const roleId = id();
  await db.query(
    `INSERT INTO "Role"("roleId","roleCode","name","description","updatedAt") VALUES ($1,'HOSPITAL_ADMIN','Hospital Admin','test',now())`,
    [roleId],
  );
  return { districtA, hospitalA, hospitalB, adminId, roleId };
}
