// DEV ONLY: richer SYNTHETIC test data: staff at several hospitals with different roles, and patients in every state the portal flows need.
// Idempotent (safe to run again). Refuses to run in production. Run AFTER `npm run db:seed` (roles) and `npm run db:seed:hospitals`.
// Usage: npm run db:seed:dev
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { PASSWORD_HASH_ALGORITHM, createArgon2Hasher, deterministicUuid, loadStaffIdentityKeys } from "@/modules/identity-access";
import { encryptStaffIdentity, staffIdentityLookupHash } from "@/modules/identity-access/domain/staff-identity";
import { encryptPatientField, loadPatientProtectionKeys, protectPatientCnic, protectPatientPhone } from "@/modules/patient-identity";
import { DEV_HOSPITALS, seedDevHospitals } from "./seed-dev-hospitals";

const STAFF_PASSWORD = "demo-password-123"; // NOSONAR: synthetic development-only demo password, never used outside local seeding
const PATIENT_PASSWORD = "Patient-pass-123456"; // NOSONAR: synthetic development-only demo password, never used outside local seeding // 19 characters: passes the 12-character minimum

type Scope = "PROVINCE" | string; // a hospital code (LRH, KTH, MMC) or PROVINCE
const STAFF: Array<{ email: string; name: string; cnic: string; roles: Array<[role: string, scope: Scope]> }> = [
  { email: "staff@kp-hms.test", name: "Demo Staff", cnic: "1730100000001", roles: [["PROVINCIAL_SUPER_ADMIN", "PROVINCE"]] },
  { email: "admin.lrh@kp-hms.test", name: "Hina Qureshi (Hospital Admin, LRH)", cnic: "1730100000002", roles: [["HOSPITAL_ADMIN", "LRH"]] },
  { email: "admin.kth@kp-hms.test", name: "Farid Khan (Hospital Admin, KTH)", cnic: "1730100000003", roles: [["HOSPITAL_ADMIN", "KTH"]] },
  { email: "reg.lrh@kp-hms.test", name: "Sana Gul (Registration Officer, LRH)", cnic: "1730100000004", roles: [["REGISTRATION_OFFICER", "LRH"]] },
  { email: "reg.kth@kp-hms.test", name: "Naveed Afridi (Registration Officer, KTH)", cnic: "1730100000005", roles: [["REGISTRATION_OFFICER", "KTH"]] },
  { email: "reg.mmc@kp-hms.test", name: "Rabia Shah (Registration Officer, MMC)", cnic: "1730100000006", roles: [["REGISTRATION_OFFICER", "MMC"]] },
  { email: "records.lrh@kp-hms.test", name: "Tariq Mehsud (Medical Records, LRH)", cnic: "1730100000007", roles: [["MEDICAL_RECORDS_OFFICER", "LRH"]] },
  { email: "doctor.lrh@kp-hms.test", name: "Dr Amna Yousafzai (Consultant, LRH)", cnic: "1730100000008", roles: [["CONSULTANT_SPECIALIST", "LRH"]] },
  { email: "multi@kp-hms.test", name: "Zahid Orakzai (Registration at LRH and KTH)", cnic: "1730100000009", roles: [["REGISTRATION_OFFICER", "LRH"], ["REGISTRATION_OFFICER", "KTH"]] },
  { email: "noroles@kp-hms.test", name: "Newly Added Staff (no role yet)", cnic: "1730100000010", roles: [] },
  // C-6: two more doctors for the booking screen (their clinic times and departments come from `npm run db:seed:demo`).
  { email: "doctor2.lrh@kp-hms.test", name: "Dr Kamran Afridi (Cardiologist, LRH)", cnic: "1730100000011", roles: [["CONSULTANT_SPECIALIST", "LRH"]] },
  { email: "doctor.kth@kp-hms.test", name: "Dr Sadia Bangash (Consultant, KTH)", cnic: "1730100000012", roles: [["CONSULTANT_SPECIALIST", "KTH"]] },
];

type PatientKind = "ACTIVE" | "DISABLED" | "HOSPITAL_ONLY";
const PATIENTS: Array<{ cnic: string; name: string; phone: string; dob: string; gender: string; kind: PatientKind; note: string }> = [
  { cnic: "1730200000001", name: "Ayesha Bibi", phone: "+923001000001", dob: "1990-05-17", gender: "FEMALE", kind: "ACTIVE", note: "portal account" },
  { cnic: "1730200000002", name: "Bilal Ahmad", phone: "+923001000002", dob: "1985-11-02", gender: "MALE", kind: "ACTIVE", note: "portal account" },
  { cnic: "1730200000003", name: "Zainab Khan", phone: "+923001000003", dob: "2001-03-28", gender: "FEMALE", kind: "ACTIVE", note: "portal account" },
  { cnic: "1730200000004", name: "Imran Shinwari", phone: "+923001000004", dob: "1972-08-09", gender: "MALE", kind: "ACTIVE", note: "portal account; use for assisted recovery (pretend the phone is lost)" },
  { cnic: "1730200000005", name: "Gul Rukh", phone: "+923001000005", dob: "1998-01-15", gender: "FEMALE", kind: "ACTIVE", note: "shares a phone with Shabnam (family phone)" },
  { cnic: "1730200000006", name: "Shabnam Rukh", phone: "+923001000005", dob: "2008-09-30", gender: "FEMALE", kind: "ACTIVE", note: "shares a phone with Gul Rukh" },
  { cnic: "1730200000007", name: "Disabled Patient", phone: "+923001000007", dob: "1980-12-12", gender: "MALE", kind: "DISABLED", note: "portal DISABLED: cannot sign in or recover" },
  { cnic: "1730200000008", name: "Walk-in Hamid", phone: "+923001000008", dob: "1969-04-04", gender: "MALE", kind: "HOSPITAL_ONLY", note: "hospital record, no account: use Claim your account (CNIC + date of birth 1969-04-04)" },
  { cnic: "1730200000009", name: "Walk-in Parveen", phone: "+923001000009", dob: "1993-07-21", gender: "FEMALE", kind: "HOSPITAL_ONLY", note: "hospital record, no account: claim with date of birth 1993-07-21" },
];

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-dev-data must not run in production");
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set");
  const u = new URL(raw);
  u.searchParams.delete("schema");
  const db = new Client({ connectionString: u.toString() });
  await db.connect();
  try {
    const sKeys = loadStaffIdentityKeys();
    const pKeys = loadPatientProtectionKeys();
    const hasher = createArgon2Hasher();
    const staffHash = await hasher.hash(STAFF_PASSWORD);
    const patientHash = await hasher.hash(PATIENT_PASSWORD);

    await db.query("BEGIN");
    await seedDevHospitals(db); // no-op when already there
    const roles = new Map<string, string>((await db.query(`SELECT "roleCode","roleId" FROM "Role"`)).rows.map((r) => [r.roleCode as string, r.roleId as string]));
    if (roles.size === 0) throw new Error("No roles found: run `npm run db:seed` first.");
    const hospitalId = (code: string) => deterministicUuid(`hospital:${code}`);

    // ---- staff ----
    let staffNew = 0;
    let grantsNew = 0;
    const actor = { id: "" };
    for (const s of STAFF) {
      let userId = (await db.query(`SELECT "userId" FROM "GlobalUser" WHERE lower("email") = $1`, [s.email])).rows[0]?.userId as string | undefined;
      if (!userId) {
        userId = randomUUID();
        await db.query(
          `INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","mfaRequired","staffIdentityEncrypted","staffIdentityLookupHash","updatedAt") VALUES ($1,$2,$3,'ACTIVE',false,$4,$5,now())`,
          [userId, s.name, s.email, encryptStaffIdentity(sKeys, s.cnic), staffIdentityLookupHash(sKeys, s.cnic)],
        );
        await db.query(
          `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","passwordChangedAt","updatedAt") VALUES ($1,$2,'PASSWORD',$3,$4,'ACTIVE',now(),now())`,
          [randomUUID(), userId, staffHash, PASSWORD_HASH_ALGORITHM],
        );
        staffNew++;
      }
      if (s.email === "staff@kp-hms.test") actor.id = userId!;
      (s as { userId?: string }).userId = userId!;
    }
    for (const s of STAFF) {
      const userId = (s as { userId?: string }).userId!;
      for (const [roleCode, scope] of s.roles) {
        const roleId = roles.get(roleCode);
        if (!roleId) throw new Error(`Role ${roleCode} is not in the catalogue`);
        const hid = scope === "PROVINCE" ? null : hospitalId(scope);
        const have = await db.query(
          `SELECT 1 FROM "UserRoleAssignment" WHERE "userId"=$1 AND "roleId"=$2 AND "scopeType"=$3 AND "hospitalId" IS NOT DISTINCT FROM $4::uuid AND "status"='ACTIVE' AND ("validTo" IS NULL OR "validTo" > now())`,
          [userId, roleId, scope === "PROVINCE" ? "PROVINCE" : "HOSPITAL", hid],
        );
        if (have.rowCount) continue;
        await db.query(
          `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
           VALUES ($1,$2,$3,$4,NULL,$5::uuid,now() - interval '1 minute',NULL,$6,'ACTIVE',now())`,
          [randomUUID(), userId, roleId, scope === "PROVINCE" ? "PROVINCE" : "HOSPITAL", hid, actor.id || userId],
        );
        grantsNew++;
      }
    }

    // ---- patients ----
    let patientsNew = 0;
    for (const p of PATIENTS) {
      const c = protectPatientCnic(pKeys, p.cnic);
      if ((await db.query(`SELECT 1 FROM "PatientIdentity" WHERE "identityLookupHash" = $1::bytea`, [c.identityLookupHash])).rowCount) continue;
      const ph = protectPatientPhone(pKeys, p.phone);
      const patientId = randomUUID();
      const hospitalOnly = p.kind === "HOSPITAL_ONLY";
      await db.query(
        `INSERT INTO "Patient"("patientId","fullName","dateOfBirth","genderCode","phoneEncrypted","phoneLookupHash","addressEncrypted","identityStatus","recordStatus","portalStatus","updatedAt")
         VALUES ($1,$2,$3::date,$4,$5::bytea,$6::bytea,$7::bytea,'PENDING','ACTIVE',$8,now())`,
        [patientId, p.name, p.dob, p.gender, ph.phoneEncrypted, ph.phoneLookupHash, encryptPatientField(pKeys, "House 1, University Town, Peshawar (synthetic)"), hospitalOnly ? null : p.kind],
      );
      await db.query(
        `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash","verificationStatus","verificationSource","isPrimary","updatedAt")
         VALUES ($1,$2,'CNIC',$3::bytea,$4::bytea,'UNAVAILABLE',$5,true,now())`,
        [randomUUID(), patientId, c.identityNumberEncrypted, c.identityLookupHash, hospitalOnly ? "MANUAL" : "SELF_DECLARED"],
      );
      if (!hospitalOnly) {
        await db.query(
          `INSERT INTO "PatientCredential"("patientCredentialId","patientId","passwordHash","hashAlgorithm","passwordChangedAt","updatedAt") VALUES ($1,$2,$3,$4,now(),now())`,
          [randomUUID(), patientId, patientHash, PASSWORD_HASH_ALGORITHM],
        );
      }
      patientsNew++;
    }
    await db.query("COMMIT");

    console.log(`Done: ${staffNew} new staff, ${grantsNew} new role assignments, ${patientsNew} new patients (existing ones were left alone).\n`);
    console.log(`STAFF (sign in at /login with CNIC and password ${STAFF_PASSWORD})`);
    for (const s of STAFF) console.log(`  ${s.cnic}  ${s.email.padEnd(26)} ${s.roles.map(([r, sc]) => `${r}@${sc}`).join(", ") || "(no role)"}`);
    console.log(`\nPATIENTS (sign in at /patient/login with CNIC and password ${PATIENT_PASSWORD}; hospital-only records have no password)`);
    for (const p of PATIENTS) console.log(`  ${p.cnic}  ${p.phone}  ${p.name.padEnd(18)} ${p.kind.padEnd(13)} ${p.note}`);
    console.log(`\nHospitals: ${DEV_HOSPITALS.map((h) => `${h.code} (/app/${h.slug})`).join(", ")}`);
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
