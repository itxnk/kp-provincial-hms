import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { DEFAULT_ASSIGNMENT_POLICY, isUuid, revokedValidTo, validateReasonCode } from "../domain/assignment-rules";
import type { AssignmentPolicy } from "../domain/assignment-rules";
import { ROLE_ASSIGNMENT_CHANGED } from "../events";
import { bumpSessionVersion, findAssignmentById, lockUser, markRevoked } from "../repository/assignment-repository";
import type { AssignmentRow } from "../repository/assignment-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";

export interface RevokeRoleAssignmentDeps {
  db: TxRunner;
  authorizer: Authorizer;
  policy?: AssignmentPolicy;
  now?: () => Date;
}

export interface RevokeRoleAssignmentResult {
  assignmentId: string;
  /** false when the assignment had already ended (a retry): nothing was written and no session was ended. */
  revoked: boolean;
}

const scopeOf = (a: AssignmentRow): ScopeRef =>
  a.scopeType === "HOSPITAL" ? { type: "HOSPITAL", hospitalId: a.hospitalId! } : a.scopeType === "DISTRICT" ? { type: "DISTRICT", districtId: a.districtId! } : { type: "PROVINCE" };

/**
 * Ends a role assignment (D-37, PROPOSED): status REVOKED, the person's open sessions end, audit + outbox in the same transaction.
 * Authority is `role.assignment.manage` at the assignment's own scope, plus province-level authority for privileged roles. A person
 * cannot revoke their own roles. An unknown id gives the same FORBIDDEN as another hospital's assignment unless the caller holds
 * province-level authority, so assignment ids cannot be probed. Retrying a revoke that already happened is a no-op.
 */
export async function revokeRoleAssignment(
  deps: RevokeRoleAssignmentDeps,
  ctx: RequestContext,
  input: { assignmentId: string; reasonCode?: string | null },
): Promise<RevokeRoleAssignmentResult> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEFAULT_ASSIGNMENT_POLICY;
  if (!isUuid(input.assignmentId)) throw new ValidationError("Assignment id is not valid", { field: "assignmentId" });
  const reasonCode = validateReasonCode(input.reasonCode);

  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const actorUserId = ctx.principal.userId;

  const found = await deps.db.transaction((tx) => findAssignmentById(tx, input.assignmentId));
  if (!found) {
    await deps.authorizer.require(ctx, "role.assignment.manage", { type: "PROVINCE" });
    throw new NotFoundError("Assignment not found");
  }

  await deps.authorizer.require(ctx, "role.assignment.manage", scopeOf(found));
  if (found.userId === actorUserId) throw new ForbiddenError("Not permitted", { reason: "SELF_REVOCATION" });
  if (policy.privilegedRoleCodes.has(found.roleCode)) await deps.authorizer.require(ctx, "role.assignment.manage", { type: "PROVINCE" });
  // D-14 is open: no command may audit at DISTRICT scope yet.
  if (found.scopeType === "DISTRICT") throw new ValidationError("District-scope assignment is not available yet", { field: "assignmentId" });

  return deps.db.transaction(async (tx) => {
    await lockUser(tx, found.userId);
    const current = await findAssignmentById(tx, found.assignmentId);
    if (!current) throw new NotFoundError("Assignment not found");
    if (current.status === "REVOKED" || current.status === "EXPIRED") return { assignmentId: current.assignmentId, revoked: false };

    await markRevoked(tx, current.assignmentId, revokedValidTo(current, now));
    await bumpSessionVersion(tx, current.userId);

    const hospitalId = current.scopeType === "HOSPITAL" ? current.hospitalId : null;
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: current.scopeType,
        hospitalId,
        actionCode: "iam.role.revoke",
        resourceType: "UserRoleAssignment",
        resourceId: current.assignmentId,
        outcome: "SUCCESS",
        reasonCode,
        changeSummary: {
          userId: current.userId,
          roleCode: current.roleCode,
          scopeType: current.scopeType,
          hospitalId,
          statusBefore: current.status,
          sessionsEnded: true,
        },
      },
      outbox: {
        scopeType: hospitalId ? "HOSPITAL" : "PROVINCE",
        hospitalId,
        aggregateType: "UserRoleAssignment",
        aggregateId: current.assignmentId,
        eventType: ROLE_ASSIGNMENT_CHANGED,
        idempotencyKey: deterministicUuid(`${ROLE_ASSIGNMENT_CHANGED}:REVOKED:${current.assignmentId}`),
        payload: { assignmentId: current.assignmentId, userId: current.userId, roleCode: current.roleCode, scopeType: current.scopeType, hospitalId, change: "REVOKED" },
      },
    });
    return { assignmentId: current.assignmentId, revoked: true };
  });
}
