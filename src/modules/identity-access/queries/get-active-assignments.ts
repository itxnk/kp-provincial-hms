import type { TxRunner } from "@/shared/sql";
import type { ActiveAssignment } from "../domain/workspace-access";

/**
 * The person's current role assignments. Current means: assignment ACTIVE and inside its validity window, role active,
 * account ACTIVE. This is read fresh on every call, never taken from the session token (module spec: current
 * assignment is authoritative). An active StaffDeployment is not checked yet: that table is T-04 item f.
 */
export async function getActiveAssignments(
  deps: { db: TxRunner; now?: () => Date },
  userId: string,
): Promise<ActiveAssignment[]> {
  const now = (deps.now ?? (() => new Date()))();
  return deps.db.transaction((tx) =>
    tx.$queryRawUnsafe<ActiveAssignment[]>(
      `SELECT a."userRoleAssignmentId" AS "assignmentId", r."roleCode", r."name" AS "roleName",
              a."scopeType", a."districtId", a."hospitalId"
         FROM "UserRoleAssignment" a
         JOIN "Role" r ON r."roleId" = a."roleId"
         JOIN "GlobalUser" u ON u."userId" = a."userId"
        WHERE a."userId" = $1::uuid
          AND a."status" = 'ACTIVE'
          AND a."validFrom" <= $2::timestamptz
          AND (a."validTo" IS NULL OR a."validTo" > $2::timestamptz)
          AND r."isActive" = true
          AND u."accountStatus" = 'ACTIVE'
        ORDER BY r."name", a."createdAt"`,
      userId,
      now.toISOString(),
    ),
  );
}
