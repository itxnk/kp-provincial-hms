// PD-4 (D-71): two read-only lookups over StaffDeployment (M01's table) for other modules' patient-facing views.
// Neither checks a permission: the caller (a patient-scope read) only passes ids that came from the patient's own rows.
import type { SqlDb } from "@/shared/sql";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every deployment (any hospital, any period) of one staff member. Used to turn the API's `doctor_id` (a user id) into deployment ids. */
export async function listDeploymentIdsForUser(db: SqlDb, userId: string): Promise<string[]> {
  if (!UUID.test(userId)) return [];
  const rows = await db.$queryRawUnsafe<Array<{ staffDeploymentId: string }>>(`SELECT "staffDeploymentId" FROM "StaffDeployment" WHERE "userId" = $1::uuid ORDER BY "staffDeploymentId"`, userId);
  return rows.map((r) => r.staffDeploymentId);
}

export interface DeploymentDoctor {
  staffDeploymentId: string;
  /** The API's `doctor_id`. */
  userId: string;
  fullName: string;
}
/** Doctor identity for a set of deployments: user id and full name only (V1.0 DOCTORS projection; no e-mail, phone or staff identity). */
export async function listDoctorsByDeploymentIds(db: SqlDb, deploymentIds: readonly string[]): Promise<DeploymentDoctor[]> {
  const ids = [...new Set(deploymentIds)].filter((v) => UUID.test(v));
  if (ids.length === 0) return [];
  return db.$queryRawUnsafe<DeploymentDoctor[]>(
    `SELECT d."staffDeploymentId", d."userId", u."fullName"
       FROM "StaffDeployment" d JOIN "GlobalUser" u ON u."userId" = d."userId"
      WHERE d."staffDeploymentId" = ANY($1::uuid[])`,
    ids,
  );
}

export interface ActiveDeployment {
  staffDeploymentId: string;
  hospitalId: string;
  hospitalDepartmentId: string;
}
/**
 * PD-5 (D-72): the deployments of one staff member that count on a given UTC day (D-34 rule: status ACTIVE and the day inside [effectiveFrom, effectiveTo])
 * and name a department. Used to find where a patient's booking for this doctor lands. No permission check: it reveals no data to the caller beyond ids
 * that the booking command turns into one fixed answer.
 */
export async function listActiveDeploymentsForUser(db: SqlDb, userId: string, day: string): Promise<ActiveDeployment[]> {
  if (!UUID.test(userId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  return db.$queryRawUnsafe<ActiveDeployment[]>(
    `SELECT "staffDeploymentId", "hospitalId", "hospitalDepartmentId"
       FROM "StaffDeployment"
      WHERE "userId" = $1::uuid AND "employmentStatus" = 'ACTIVE' AND "hospitalDepartmentId" IS NOT NULL
        AND "effectiveFrom" <= $2::date AND ("effectiveTo" IS NULL OR "effectiveTo" >= $2::date)
      ORDER BY "staffDeploymentId"`,
    userId,
    day,
  );
}

export interface UserName {
  userId: string;
  fullName: string;
}
/**
 * PD-6 (D-73): user id and FULL NAME only, for the doctor shown on a patient's own record or prescription (those rows hold the doctor's user id, not a
 * deployment). No e-mail, phone or staff identity. The caller only passes ids that came from the patient's own released rows.
 */
export async function listUserNames(db: SqlDb, userIds: readonly string[]): Promise<UserName[]> {
  const ids = [...new Set(userIds)].filter((v) => UUID.test(v));
  if (ids.length === 0) return [];
  return db.$queryRawUnsafe<UserName[]>(`SELECT "userId", "fullName" FROM "GlobalUser" WHERE "userId" = ANY($1::uuid[])`, ids);
}

/**
 * C-6 (D-79): which of these deployments count on a UTC day: status ACTIVE and the day inside [effectiveFrom, effectiveTo] (the D-34 rule, same as
 * listActiveDeploymentsForUser). Used to keep the patient's doctor list to doctors who can actually be booked. Returns ids only.
 */
export async function filterActiveDeploymentIds(db: SqlDb, deploymentIds: readonly string[], day: string): Promise<string[]> {
  const ids = [...new Set(deploymentIds)].filter((v) => UUID.test(v));
  if (ids.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  const rows = await db.$queryRawUnsafe<Array<{ staffDeploymentId: string }>>(
    `SELECT "staffDeploymentId" FROM "StaffDeployment"
      WHERE "staffDeploymentId" = ANY($1::uuid[]) AND "employmentStatus" = 'ACTIVE' AND "hospitalDepartmentId" IS NOT NULL
        AND "effectiveFrom" <= $2::date AND ("effectiveTo" IS NULL OR "effectiveTo" >= $2::date)`,
    ids,
    day,
  );
  return rows.map((r) => r.staffDeploymentId);
}

export interface ClinicDeployment {
  staffDeploymentId: string;
  userId: string;
  fullName: string;
  jobTitleCode: string;
  hospitalDepartmentId: string;
}
/**
 * Staff who can be given clinic times at one hospital on `day`: deployment ACTIVE, the day inside its period, and posted to a department.
 * No permission check: the caller (the schedule screen) authorizes `schedule.local.manage` at this hospital first.
 */
export async function listClinicDeployments(db: SqlDb, hospitalId: string, day: string): Promise<ClinicDeployment[]> {
  if (!UUID.test(hospitalId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  return db.$queryRawUnsafe<ClinicDeployment[]>(
    `SELECT d."staffDeploymentId", d."userId", u."fullName", d."jobTitleCode", d."hospitalDepartmentId"
       FROM "StaffDeployment" d JOIN "GlobalUser" u ON u."userId" = d."userId"
      WHERE d."hospitalId" = $1::uuid AND d."employmentStatus" = 'ACTIVE' AND d."hospitalDepartmentId" IS NOT NULL
        AND d."effectiveFrom" <= $2::date AND (d."effectiveTo" IS NULL OR d."effectiveTo" >= $2::date)
      ORDER BY u."fullName", d."staffDeploymentId" LIMIT 500`,
    hospitalId,
    day,
  );
}
