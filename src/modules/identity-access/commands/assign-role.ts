import { ConflictError, ForbiddenError, NotFoundError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { randomUUID } from "node:crypto";
import { DEFAULT_ASSIGNMENT_POLICY, sameWindow, validateAssignInput, validateReasonCode } from "../domain/assignment-rules";
import type { AssignRoleInput, AssignmentPolicy } from "../domain/assignment-rules";
import { ROLE_ASSIGNMENT_CHANGED } from "../events";
import { bumpSessionVersion, findOpenDuplicates, findRoleByCode, hospitalExists, insertAssignment, lockUser, requireMfaForUser } from "../repository/assignment-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";

export interface AssignRoleDeps {
  db: TxRunner;
  authorizer: Authorizer;
  policy?: AssignmentPolicy;
  now?: () => Date;
}

export type AssignRoleCommandInput = AssignRoleInput & { reasonCode?: string | null };

export interface AssignRoleResult {
  assignmentId: string;
  /** false when the same assignment already existed (a retry): nothing was written and no session was ended. */
  created: boolean;
}

/**
 * Gives a person a role at one scope (D-37, PROPOSED). Order: validate input -> authorize `role.assignment.manage` at the scope of the
 * assignment (+ province-level authority for privileged roles) -> one transaction (lock the person's account, check role and place,
 * insert, end their open sessions, audit + outbox). A person cannot change their own roles. DISTRICT scope waits for D-14.
 * Retrying the same assignment returns the existing one without writing anything.
 */
export async function assignRole(deps: AssignRoleDeps, ctx: RequestContext, input: AssignRoleCommandInput): Promise<AssignRoleResult> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEFAULT_ASSIGNMENT_POLICY;
  const v = validateAssignInput(input, now);
  const reasonCode = validateReasonCode(input.reasonCode);

  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const actorUserId = ctx.principal.userId;

  const scope: ScopeRef = v.scope.type === "HOSPITAL" ? { type: "HOSPITAL", hospitalId: v.scope.hospitalId } : { type: "PROVINCE" };
  await deps.authorizer.require(ctx, "role.assignment.manage", scope);
  if (v.userId === actorUserId) throw new ForbiddenError("Not permitted", { reason: "SELF_ASSIGNMENT" });
  if (policy.privilegedRoleCodes.has(v.roleCode)) await deps.authorizer.require(ctx, "role.assignment.manage", { type: "PROVINCE" });

  return deps.db.transaction(async (tx) => {
    const target = await lockUser(tx, v.userId);
    if (!target) throw new NotFoundError("Person not found");
    const role = await findRoleByCode(tx, v.roleCode);
    if (!role || !role.isActive) throw new NotFoundError("Role not found or inactive");
    if (v.scope.type === "HOSPITAL" && !(await hospitalExists(tx, v.scope.hospitalId))) throw new NotFoundError("Hospital not found");

    const open = await findOpenDuplicates(tx, v.userId, role.roleId, v.scope, now);
    if (open.length > 0) {
      const same = open.find((o) => sameWindow(o, v));
      if (same) return { assignmentId: same.assignmentId, created: false };
      throw new ConflictError("An assignment for this person, role and place already exists");
    }

    const assignmentId = randomUUID();
    await insertAssignment(tx, { assignmentId, userId: v.userId, roleId: role.roleId, scope: v.scope, validFrom: v.validFrom, validTo: v.validTo, assignedByUserId: actorUserId });
    // IAM-002 / D-85: privileged role assignment turns MFA on in the SAME transaction. Never auto-disable it later.
    const mfaRequiredByPolicy = policy.privilegedRoleCodes.has(v.roleCode);
    const mfaRequirementChanged = mfaRequiredByPolicy ? await requireMfaForUser(tx, v.userId) : false;
    await bumpSessionVersion(tx, v.userId);

    const hospitalId = v.scope.type === "HOSPITAL" ? v.scope.hospitalId : null;
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: v.scope.type,
        hospitalId,
        actionCode: "iam.role.assign",
        resourceType: "UserRoleAssignment",
        resourceId: assignmentId,
        outcome: "SUCCESS",
        reasonCode,
        changeSummary: {
          userId: v.userId,
          roleCode: v.roleCode,
          scopeType: v.scope.type,
          hospitalId,
          validFrom: v.validFrom.toISOString(),
          validTo: v.validTo ? v.validTo.toISOString() : null,
          sessionsEnded: true,
          mfaRequiredByPolicy,
          mfaRequirementChanged,
        },
      },
      outbox: {
        scopeType: hospitalId ? "HOSPITAL" : "PROVINCE",
        hospitalId,
        aggregateType: "UserRoleAssignment",
        aggregateId: assignmentId,
        eventType: ROLE_ASSIGNMENT_CHANGED,
        idempotencyKey: deterministicUuid(`${ROLE_ASSIGNMENT_CHANGED}:ASSIGNED:${assignmentId}`),
        payload: { assignmentId, userId: v.userId, roleCode: v.roleCode, scopeType: v.scope.type, hospitalId, change: "ASSIGNED" },
      },
    });
    return { assignmentId, created: true };
  });
}
