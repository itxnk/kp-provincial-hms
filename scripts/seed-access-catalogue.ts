// Seeds the Role/Permission catalogue (synthetic, deterministic). Usage: npm run db:seed
import "dotenv/config";
import { Client } from "pg";
import { seedAccessCatalogue } from "@/modules/identity-access";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("BEGIN");
    const tx = { $executeRawUnsafe: async (q: string, ...v: unknown[]) => (await db.query(q, v)).rowCount ?? 0 };
    const result = await seedAccessCatalogue(tx);
    await db.query("COMMIT");
    console.log("Seeded access catalogue:", result);
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    await db.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
