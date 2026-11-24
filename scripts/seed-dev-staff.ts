// DEV ONLY: creates one synthetic staff account so the real login can be tried. Usage: npx tsx scripts/seed-dev-staff.ts
// Synthetic data. Refuses to run in production. Needs `npm install @node-rs/argon2`.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { PASSWORD_HASH_ALGORITHM, createArgon2Hasher, loadStaffIdentityKeys } from "@/modules/identity-access";
import { encryptStaffIdentity, staffIdentityLookupHash } from "@/modules/identity-access/domain/staff-identity";

const EMAIL = "staff@kp-hms.test";
const PASSWORD = "demo-password-123"; // NOSONAR: synthetic development-only demo password, never used outside local seeding
const CNIC = "1730100000001"; // synthetic; staff sign in with this CNIC (D-46)

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-dev-staff must not run in production");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const keys = loadStaffIdentityKeys();
    const existing = await db.query(`SELECT 1 FROM "GlobalUser" WHERE lower("email")=$1`, [EMAIL]);
    if (existing.rowCount) return console.log(`${EMAIL} already exists; nothing changed.`);
    const passwordHash = await createArgon2Hasher().hash(PASSWORD);
    const userId = randomUUID();
    await db.query("BEGIN");
    await db.query(
      `INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","mfaRequired","staffIdentityEncrypted","staffIdentityLookupHash","updatedAt") VALUES ($1,'Demo Staff',$2,'ACTIVE',false,$3,$4,now())`,
      [userId, EMAIL, encryptStaffIdentity(keys, CNIC), staffIdentityLookupHash(keys, CNIC)],
    );
    await db.query(
      `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","passwordChangedAt","updatedAt")
       VALUES ($1,$2,'PASSWORD',$3,$4,'ACTIVE',now(),now())`,
      [randomUUID(), userId, passwordHash, PASSWORD_HASH_ALGORITHM],
    );
    await db.query("COMMIT");
    console.log(`Created ${EMAIL} (synthetic). Sign in with CNIC ${CNIC} and password ${PASSWORD}.`);
  } catch (e) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    await db.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
