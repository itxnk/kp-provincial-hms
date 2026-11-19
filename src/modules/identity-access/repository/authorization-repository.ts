import type { SqlDb } from "@/shared/sql";
import type { DeploymentRow } from "../domain/deployment-rules";
import type { GrantRow, PermissionGrantRow } from "../domain/scope-rules";

export interface AuthUserRow {
  accountStatus: string;
  sessionVersion: bigint | number | string;
}

export async function findAuthUser(db: SqlDb, userId: string): Promise<AuthUserRow | undefined> {
  const rows = await db.$queryRawUnsafe<AuthUserRow[]>(
    `SELECT "accountStatus","sessionVersion" FROM "GlobalUser" WHERE "userId"=$1::uuid`,
    userId,
  );
  return rows[0];
}

/** District of a hospital, or null when the hospital does not exist. */
export async function findHospitalDistrict(db: SqlDb, hospitalId: string): Promise<string | null> {
  const rows = await db.$queryRawUnsafe<{ districtId: string }[]>(
    `SELECT "districtId" FROM "Hospital" WHERE "hospitalId"=$1::uuid`,
    hospitalId,
  );
  return rows[0]?.districtId ?? null;
}

/**
 * Every role grant for one permission that reaches the user through a CURRENT assignment:
 * status ACTIVE, validFrom <= now < validTo, role active. Read fresh on every call; nothing is cached or taken
 * from a token (module spec: current assignment, not stale role claims, is authoritative).
 */
export async function findGrantsForPermission(db: SqlDb, userId: string, permissionCode: string, now: Date): Promise<GrantRow[]> {
  return db.$queryRawUnsafe<GrantRow[]>(
    `SELECT a."scopeType", a."districtId", a."hospitalId", rp."effect"
       FROM "UserRoleAssignment" a
       JOIN "Role" r ON r."roleId" = a."roleId" AND r."isActive"
       JOIN "RolePermission" rp ON rp."roleId" = r."roleId"
       JOIN "Permission" p ON p."permissionId" = rp."permissionId" AND p."permissionCode" = $2
      WHERE a."userId" = $1::uuid
        AND a."status" = 'ACTIVE'
        AND a."validFrom" <= $3::timestamptz
        AND (a."validTo" IS NULL OR a."validTo" > $3::timestamptz)`,
    userId,
    permissionCode,
    now.toISOString(),
  );
}

/** Every deployment of the user at one hospital. DATE columns are returned as `YYYY-MM-DD` text to avoid driver time-zone shifts. */
export async function findDeploymentsAtHospital(db: SqlDb, userId: string, hospitalId: string): Promise<DeploymentRow[]> {
  return db.$queryRawUnsafe<DeploymentRow[]>(
    `SELECT "hospitalId", "employmentStatus",
            to_char("effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom",
            to_char("effectiveTo",'YYYY-MM-DD')   AS "effectiveTo"
       FROM "StaffDeployment"
      WHERE "userId" = $1::uuid AND "hospitalId" = $2::uuid`,
    userId,
    hospitalId,
  );
}

/** Same filter as `findGrantsForPermission`, for every permission at once (current assignments, active role, fresh read). */
export async function findAllGrants(db: SqlDb, userId: string, now: Date): Promise<PermissionGrantRow[]> {
  return db.$queryRawUnsafe<PermissionGrantRow[]>(
    `SELECT p."permissionCode", a."scopeType", a."districtId", a."hospitalId", rp."effect"
       FROM "UserRoleAssignment" a
       JOIN "Role" r ON r."roleId" = a."roleId" AND r."isActive"
       JOIN "RolePermission" rp ON rp."roleId" = r."roleId"
       JOIN "Permission" p ON p."permissionId" = rp."permissionId"
      WHERE a."userId" = $1::uuid
        AND a."status" = 'ACTIVE'
        AND a."validFrom" <= $2::timestamptz
        AND (a."validTo" IS NULL OR a."validTo" > $2::timestamptz)`,
    userId,
    now.toISOString(),
  );
}
