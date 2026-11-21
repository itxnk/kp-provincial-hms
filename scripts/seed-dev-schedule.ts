// DEV ONLY (C-6, D-79): SYNTHETIC clinic data so the patient booking screen has something to show: two departments, three doctors on duty and their
// weekly OPD times. It also sets LRH and KTH to ACTIVE, because a patient can only book at an ACTIVE hospital. That bypasses the go-live approval a real
// hospital goes through (Module 02 is not finished), which is acceptable ONLY for development data. Idempotent. Refuses to run in production.
// Run AFTER `npm run db:seed`, `npm run db:seed:hospitals` and `npm run db:seed:dev`. Usage: npm run db:seed:demo
import "dotenv/config";
import { Client } from "pg";
import { deterministicUuid } from "@/modules/identity-access";

const TEMPLATES = [
  { code: "GENERAL_MEDICINE", name: "General Medicine", group: "CLINICAL" },
  { code: "CARDIOLOGY", name: "Cardiology", group: "CLINICAL" },
] as const;

// day numbers: 1 = Monday .. 7 = Sunday. Times are the hospital's local clock.
const DOCTORS: Array<{ email: string; hospital: string; department: (typeof TEMPLATES)[number]["code"]; sessions: Array<{ days: number[]; start: string; end: string }> }> = [
  { email: "doctor.lrh@kp-hms.test", hospital: "LRH", department: "GENERAL_MEDICINE", sessions: [{ days: [1, 2, 3, 4, 5], start: "09:00", end: "12:00" }] },
  { email: "doctor2.lrh@kp-hms.test", hospital: "LRH", department: "CARDIOLOGY", sessions: [{ days: [1, 3, 5], start: "14:00", end: "17:00" }] },
  { email: "doctor.kth@kp-hms.test", hospital: "KTH", department: "GENERAL_MEDICINE", sessions: [{ days: [2, 4, 6], start: "10:00", end: "13:00" }] },
];

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-dev-schedule must not run in production");
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set");
  const u = new URL(raw);
  u.searchParams.delete("schema");
  const db = new Client({ connectionString: u.toString() });
  await db.connect();
  try {
    await db.query("BEGIN");
    const actor = (await db.query(`SELECT "userId" FROM "GlobalUser" WHERE lower("email") = 'staff@kp-hms.test'`)).rows[0]?.userId as string | undefined;
    const hospitals = [...new Set(DOCTORS.map((d) => d.hospital))];
    for (const code of hospitals) {
      const ok = await db.query(`SELECT 1 FROM "Hospital" WHERE "hospitalId" = $1::uuid`, [deterministicUuid(`hospital:${code}`)]);
      if (!ok.rowCount) throw new Error(`Hospital ${code} is missing: run \`npm run db:seed:hospitals\` first.`);
    }
    for (const t of TEMPLATES) {
      await db.query(
        `INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","isActive","updatedAt") VALUES ($1::uuid,$2,$3,$4,true,now())
         ON CONFLICT ("departmentCode") DO NOTHING`,
        [deterministicUuid(`dept-template:${t.code}`), t.code, t.name, t.group],
      );
    }
    for (const code of hospitals) {
      await db.query(
        `UPDATE "Hospital" SET "status" = 'ACTIVE', "goLiveApprovedAt" = COALESCE("goLiveApprovedAt", now()), "goLiveApprovedByUserId" = COALESCE("goLiveApprovedByUserId", $2::uuid), "updatedAt" = now() WHERE "hospitalId" = $1::uuid AND "status" <> 'ACTIVE'`,
        [deterministicUuid(`hospital:${code}`), actor ?? null],
      );
    }
    let schedules = 0;
    for (const d of DOCTORS) {
      const userId = (await db.query(`SELECT "userId" FROM "GlobalUser" WHERE lower("email") = $1`, [d.email])).rows[0]?.userId as string | undefined;
      if (!userId) throw new Error(`Staff ${d.email} is missing: run \`npm run db:seed:dev\` first.`);
      const hospitalId = deterministicUuid(`hospital:${d.hospital}`);
      const templateId = (await db.query(`SELECT "departmentTemplateId" FROM "DepartmentTemplate" WHERE "departmentCode" = $1`, [d.department])).rows[0].departmentTemplateId as string;
      const deptId = deterministicUuid(`hospital-dept:${d.hospital}:${d.department}`);
      await db.query(
        `INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1::uuid,$2::uuid,$3::uuid,'ACTIVE',now())
         ON CONFLICT ("hospitalId","departmentTemplateId") DO UPDATE SET "status" = 'ACTIVE', "updatedAt" = now()`,
        [deptId, hospitalId, templateId],
      );
      // The department row may already exist under another id (an earlier run, or a real one): use the id that is really there.
      const realDept = (await db.query(`SELECT "hospitalDepartmentId" FROM "HospitalDepartment" WHERE "hospitalId" = $1::uuid AND "departmentTemplateId" = $2::uuid`, [hospitalId, templateId])).rows[0].hospitalDepartmentId as string;
      const deploymentId = deterministicUuid(`deployment:${d.email}:${d.hospital}`);
      await db.query(
        `INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","updatedAt")
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'CONSULTANT','ACTIVE','2026-01-01',NULL,now())
         ON CONFLICT ("staffDeploymentId") DO UPDATE SET "employmentStatus" = 'ACTIVE', "effectiveTo" = NULL, "hospitalDepartmentId" = EXCLUDED."hospitalDepartmentId", "updatedAt" = now()`,
        [deploymentId, hospitalId, userId, realDept],
      );
      for (const s of d.sessions) {
        for (const day of s.days) {
          const r = await db.query(
            `INSERT INTO "DoctorSchedule"("doctorScheduleId","hospitalId","staffDeploymentId","hospitalDepartmentId","scheduleType","dayOfWeek","startTime","endTime","effectiveFrom","effectiveTo","scheduleVersion","createdByUserId","updatedAt")
             VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'OPD',$5,$6::time,$7::time,'2026-01-01',NULL,1,$8::uuid,now())
             ON CONFLICT ("doctorScheduleId") DO NOTHING`,
            [deterministicUuid(`schedule:${d.email}:${day}:${s.start}`), hospitalId, deploymentId, realDept, day, s.start, s.end, actor ?? null],
          );
          schedules += r.rowCount ?? 0;
        }
      }
    }
    await db.query("COMMIT");
    console.log(`Demo clinic data ready: ${hospitals.join(", ")} set to ACTIVE, ${DOCTORS.length} doctors with ${schedules} new weekly sessions (slots are 15 minutes).`);
    console.log("Sign in as a seeded patient (see seed:dev), open Appointments > Book an appointment.");
  } catch (e) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    await db.end();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
