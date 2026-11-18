import type { Authorizer, ScopeRef } from "@/shared/authorization";
import { ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { isCurrentWindow, isUuid } from "../domain/assignment-rules";
import { assignmentCovers } from "../domain/scope-rules";
import { findAssignmentsForUser } from "../repository/assignment-repository";

export interface AssignmentView {
  assignmentId: string;
  userId: string;
  roleCode: string;
  roleName: string;
  scopeType: "PROVINCE" | "DISTRICT" | "HOSPITAL";
  districtId: string | null;
  hospitalId: string | null;
  validFrom: Date;
  validTo: Date | null;
  status: string;
  /** In force right now: ACTIVE, inside its window, role active. Same rule the authorizer applies. */
  isCurrent: boolean;
  assignedByUserId: string;
  createdAt: Date;
}

/**
 * One person's role assignments (every status, newest first), limited to the places the caller may manage. The caller names the scope
 * they are working in (PROVINCE for /command, HOSPITAL for /app/[hospitalSlug]) and must hold `role.assignment.manage` there; only
 * assignments inside that scope are returned, so a Hospital Admin sees nothing of the person's other hospitals. An unknown person
 * gives an empty list, never a not-found signal.
 */
export async function listAssignmentsForUser(
  deps: { db: TxRunner; authorizer: Authorizer; now?: () => Date },
  ctx: RequestContext,
  userId: string,
  scope: ScopeRef,
): Promise<AssignmentView[]> {
  const now = (deps.now ?? (() => new Date()))();
  if (!isUuid(userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  await deps.authorizer.require(ctx, "role.assignment.manage", scope);

  const grant = {
    scopeType: scope.type,
    districtId: scope.type === "DISTRICT" ? scope.districtId : null,
    hospitalId: scope.type === "HOSPITAL" ? scope.hospitalId : null,
  } as const;
  const rows = await deps.db.transaction((tx) => findAssignmentsForUser(tx, userId));
  return rows
    .filter((a) => {
      const where: ScopeRef =
        a.scopeType === "HOSPITAL" ? { type: "HOSPITAL", hospitalId: a.hospitalId! } : a.scopeType === "DISTRICT" ? { type: "DISTRICT", districtId: a.districtId! } : { type: "PROVINCE" };
      return assignmentCovers(grant, where, a.hospitalDistrictId);
    })
    .map((a) => ({
      assignmentId: a.assignmentId,
      userId: a.userId,
      roleCode: a.roleCode,
      roleName: a.roleName,
      scopeType: a.scopeType,
      districtId: a.districtId,
      hospitalId: a.hospitalId,
      validFrom: a.validFrom,
      validTo: a.validTo,
      status: a.status,
      isCurrent: a.roleIsActive && isCurrentWindow(a, now),
      assignedByUserId: a.assignedByUserId,
      createdAt: a.createdAt,
    }));
}
