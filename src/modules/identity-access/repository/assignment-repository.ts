import type { SqlDb } from "@/shared/sql";
import type { AssignmentScope } from "../domain/assignment-rules";

export interface AssignmentRow {
  assignmentId: string;
  userId: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  roleIsActive: boolean;
  scopeType: "PROVINCE" | "DISTRICT" | "HOSPITAL";
  districtId: string | null;
  hospitalId: string | null;
  /** District of the assignment's hospital (HOSPITAL scope only), for scope coverage checks. */
  hospitalDistrictId: string | null;
  validFrom: Date;
  validTo: Date | null;
  assignedByUserId: string;
  status: string;
  createdAt: Date;
}

const SELECT = `SELECT a."userRoleAssignmentId" AS "assignmentId", a."userId", a."roleId", r."roleCode", r."name" AS "roleName",
       r."isActive" AS "roleIsActive", a."scopeType", a."districtId", a."hospitalId", h."districtId" AS "hospitalDistrictId",
       a."validFrom", a."validTo", a."assignedByUserId", a."status", a."createdAt"
  FROM "UserRoleAssignment" a
  JOIN "Role" r ON r."roleId" = a."roleId"
  LEFT JOIN "Hospital" h ON h."hospitalId" = a."hospitalId"`;

/**
 * Locks the target's account row until the transaction ends and returns its status. One assign/revoke per person at a time, so the
 * duplicate check below cannot race with a concurrent assign (no partial unique index is needed). Null when the person does not exist.
 */
export async function lockUser(tx: SqlDb, userId: string): Promise<{ accountStatus: string } | null> {
  const rows = await tx.$queryRawUnsafe<{ accountStatus: string }[]>(
    `SELECT "accountStatus" FROM "GlobalUser" WHERE "userId"=$1::uuid FOR UPDATE`,
    userId,
  );
  return rows[0] ?? null;
}

/** Ends every open session of the person: the session cookie carries sessionVersion and is re-checked against this value on each request (D-25). */
/** Enables the durable MFA requirement without ever weakening an existing account policy. Caller must hold the GlobalUser row lock. */
export async function requireMfaForUser(tx: SqlDb, userId: string): Promise<boolean> {
  const changed = await tx.$executeRawUnsafe(
    `UPDATE "GlobalUser" SET "mfaRequired"=true, "updatedAt"=now()
      WHERE "userId"=$1::uuid AND "mfaRequired"=false`,
    userId,
  );
  return changed > 0;
}

export async function bumpSessionVersion(tx: SqlDb, userId: string): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "GlobalUser" SET "sessionVersion" = "sessionVersion" + 1, "updatedAt" = now() WHERE "userId"=$1::uuid`, userId);
}

export async function findRoleByCode(tx: SqlDb, roleCode: string): Promise<{ roleId: string; roleCode: string; isActive: boolean } | null> {
  const rows = await tx.$queryRawUnsafe<{ roleId: string; roleCode: string; isActive: boolean }[]>(
    `SELECT "roleId","roleCode","isActive" FROM "Role" WHERE "roleCode"=$1`,
    roleCode,
  );
  return rows[0] ?? null;
}

export async function hospitalExists(tx: SqlDb, hospitalId: string): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "Hospital" WHERE "hospitalId"=$1::uuid`, hospitalId);
  return rows.length > 0;
}

/** ACTIVE or PENDING assignments of the same person, role and place that have not ended. */
export async function findOpenDuplicates(tx: SqlDb, userId: string, roleId: string, scope: AssignmentScope, now: Date): Promise<AssignmentRow[]> {
  return tx.$queryRawUnsafe<AssignmentRow[]>(
    `${SELECT}
     WHERE a."userId"=$1::uuid AND a."roleId"=$2::uuid AND a."scopeType"=$3
       AND a."districtId" IS NOT DISTINCT FROM $4::uuid AND a."hospitalId" IS NOT DISTINCT FROM $5::uuid
       AND a."status" IN ('ACTIVE','PENDING')
       AND (a."validTo" IS NULL OR a."validTo" > $6::timestamptz)`,
    userId,
    roleId,
    scope.type,
    scope.type === "DISTRICT" ? scope.districtId : null,
    scope.type === "HOSPITAL" ? scope.hospitalId : null,
    now.toISOString(),
  );
}

export async function insertAssignment(
  tx: SqlDb,
  row: { assignmentId: string; userId: string; roleId: string; scope: AssignmentScope; validFrom: Date; validTo: Date | null; assignedByUserId: string },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","validTo","assignedByUserId","status","updatedAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::uuid,$6::uuid,$7::timestamptz,$8::timestamptz,$9::uuid,'ACTIVE',now())`,
    row.assignmentId,
    row.userId,
    row.roleId,
    row.scope.type,
    row.scope.type === "DISTRICT" ? row.scope.districtId : null,
    row.scope.type === "HOSPITAL" ? row.scope.hospitalId : null,
    row.validFrom.toISOString(),
    row.validTo ? row.validTo.toISOString() : null,
    row.assignedByUserId,
  );
}

export async function findAssignmentById(db: SqlDb, assignmentId: string): Promise<AssignmentRow | null> {
  const rows = await db.$queryRawUnsafe<AssignmentRow[]>(`${SELECT} WHERE a."userRoleAssignmentId"=$1::uuid`, assignmentId);
  return rows[0] ?? null;
}

export async function markRevoked(tx: SqlDb, assignmentId: string, validTo: Date | null): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "UserRoleAssignment" SET "status"='REVOKED', "validTo"=$2::timestamptz, "updatedAt"=now() WHERE "userRoleAssignmentId"=$1::uuid`,
    assignmentId,
    validTo ? validTo.toISOString() : null,
  );
}

export async function findAssignmentsForUser(db: SqlDb, userId: string): Promise<AssignmentRow[]> {
  return db.$queryRawUnsafe<AssignmentRow[]>(`${SELECT} WHERE a."userId"=$1::uuid ORDER BY a."createdAt" DESC, a."userRoleAssignmentId"`, userId);
}
