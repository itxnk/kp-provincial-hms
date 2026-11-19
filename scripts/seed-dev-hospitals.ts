// DEV ONLY: seeds the three hospitals named as examples in Architecture v1.5 (LRH, KTH, MMC) as SYNTHETIC registry rows.
// They are examples, not an approved pilot selection (pilot-site.md). Codes are placeholders (official format is open),
// status is DRAFT, and nothing here implies real capabilities or staffing. Idempotent. Usage: npx tsx scripts/seed-dev-hospitals.ts
import "dotenv/config";
import { Client } from "pg";
import { deterministicUuid } from "@/modules/identity-access";

export const DEV_DISTRICTS = [
  { code: "PSH", name: "Peshawar" },
  { code: "MRD", name: "Mardan" },
] as const;

export const DEV_HOSPITALS = [
  { code: "LRH", slug: "lrh", name: "Lady Reading Hospital (dev example)", district: "PSH" },
  { code: "KTH", slug: "kth", name: "Khyber Teaching Hospital (dev example)", district: "PSH" },
  { code: "MMC", slug: "mmc", name: "Mardan Medical Complex (dev example)", district: "MRD" },
] as const;

/** Idempotent. Caller owns the transaction. */
export async function seedDevHospitals(db: { query: (sql: string, params?: unknown[]) => Promise<unknown> }) {
  for (const d of DEV_DISTRICTS) {
    await db.query(
      `INSERT INTO "District"("districtId","districtCode","name","updatedAt") VALUES ($1::uuid,$2,$3,now())
       ON CONFLICT ("districtCode") DO NOTHING`,
      [deterministicUuid(`district:${d.code}`), d.code, d.name],
    );
  }
  for (const h of DEV_HOSPITALS) {
    await db.query(
      `INSERT INTO "Hospital"("hospitalId","hospitalCode","slug","name","tier","districtId","status","updatedAt")
       VALUES ($1::uuid,$2,$3,$4,'TERTIARY',$5::uuid,'DRAFT',now())
       ON CONFLICT ("hospitalCode") DO NOTHING`,
      [deterministicUuid(`hospital:${h.code}`), h.code, h.slug, h.name, deterministicUuid(`district:${h.district}`)],
    );
  }
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-dev-hospitals must not run in production");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const u = new URL(url);
  u.searchParams.delete("schema");
  const db = new Client({ connectionString: u.toString() });
  await db.connect();
  try {
    await db.query("BEGIN");
    await seedDevHospitals(db);
    await db.query("COMMIT");
    console.log(`Seeded ${DEV_DISTRICTS.length} districts and ${DEV_HOSPITALS.length} hospitals (synthetic, DRAFT).`);
  } catch (e) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    await db.end();
  }
}
// Run only when executed directly, not when imported by tests.
if (process.argv[1]?.endsWith("seed-dev-hospitals.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
