// DEV ONLY (step 5, D-86): one SYNTHETIC released medical record with a small demo PDF in the local file store, for the patient "Ayesha Bibi" (seeded by
// `npm run db:seed:dev`) at LRH, so the portal's Records screen has a file to open and download. Idempotent. Refuses to run in production.
// Run AFTER `npm run db:seed:hospitals` and `npm run db:seed:dev`. The file goes to DEV_FILE_STORE_DIR (default .dev-files).
// Usage: npm run db:seed:records
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Client } from "pg";
import { deterministicUuid } from "@/modules/identity-access";

const STORAGE_KEY = "demo/lab-report-demo.pdf";
// A tiny one-page PDF that says "SYNTHETIC DEMO RECORD". No real patient data.
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 58>>stream
BT /F1 16 Tf 20 60 Td (SYNTHETIC DEMO RECORD) Tj ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF
`;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-dev-record-file must not run in production");
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set");
  const u = new URL(raw);
  u.searchParams.delete("schema");
  const db = new Client({ connectionString: u.toString() });
  await db.connect();
  try {
    const patientId = (await db.query(`SELECT "patientId" FROM "Patient" WHERE "fullName" = 'Ayesha Bibi' ORDER BY "createdAt" LIMIT 1`)).rows[0]?.patientId as string | undefined;
    if (!patientId) throw new Error("Patient Ayesha Bibi is missing: run `npm run db:seed:dev` first.");
    const hospitalId = deterministicUuid("hospital:LRH");
    if (!(await db.query(`SELECT 1 FROM "Hospital" WHERE "hospitalId" = $1::uuid`, [hospitalId])).rowCount) throw new Error("Hospital LRH is missing: run `npm run db:seed:hospitals` first.");
    const authorId = (await db.query(`SELECT "userId" FROM "GlobalUser" WHERE lower("email") = 'doctor.lrh@kp-hms.test'`)).rows[0]?.userId as string | undefined;

    const root = resolve(process.env.DEV_FILE_STORE_DIR ?? join(process.cwd(), ".dev-files"));
    const path = join(root, STORAGE_KEY);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, PDF);

    await db.query(
      `INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","authorUserId","recordType","recordDate","contentType","storageKey","releasedToPatientAt","updatedAt")
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'LAB_REPORT',now() - interval '2 days','application/pdf',$5,now() - interval '1 day',now())
       ON CONFLICT ("patientRecordFileId") DO UPDATE SET "releasedToPatientAt" = EXCLUDED."releasedToPatientAt", "storageKey" = EXCLUDED."storageKey", "updatedAt" = now()`,
      [deterministicUuid("record-file:demo-lab-report"), hospitalId, patientId, authorId ?? null, STORAGE_KEY],
    );
    console.log(`Demo record released to Ayesha Bibi (sign in with CNIC 1730200000001). File written to ${path}`);
  } finally {
    await db.end();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
