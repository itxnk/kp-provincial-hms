// C-8 (D-85, PROPOSED): an administrator removes a colleague's authenticator and backup codes after the colleague lost the device. The person
// signs in with their password again, is asked to enrol a new authenticator, and every open session of theirs ends. Same authority rules as
// `revokeSessions`: `user.account.manage` at the scope; a person who holds a privileged role needs province-level authority; nobody resets their own.
import { randomUUID } from "node:crypto";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { DEFAULT_ASSIGNMENT_POLICY, isUuid, validateReasonCode } from "../domain/assignment-rules";
import type { AssignmentPolicy } from "../domain/assignment-rules";
import { USER_MFA_RESET } from "../events";
import { bumpSessionVersion, lockUser } from "../repository/assignment-repository";
import { deleteMfa } from "../repository/mfa-repository";
import { findOpenRoleCodes } from "../repository/session-repository";
import { validateSessionScope, type SessionScope } from "./revoke-sessions";

export interface ResetStaffMfaDeps { db: TxRunner; authorizer: Authorizer; policy?: AssignmentPolicy; now?: () => Date }

export async function resetStaffMfa(deps: ResetStaffMfaDeps, ctx: RequestContext, input: { userId: string; scope: SessionScope; reasonCode?: string | null }): Promise<{ userId: string; hadFactor: boolean }> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEFAULT_ASSIGNMENT_POLICY;
  if (!isUuid(input.userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  const scope = validateSessionScope(input.scope);
  const reasonCode = validateReasonCode(input.reasonCode);
  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");

  await deps.authorizer.require(ctx, "user.account.manage", scope as ScopeRef);
  if (input.userId === ctx.principal.userId) throw new ForbiddenError("Not permitted", { reason: "SELF_RESET" });

  const hospitalId = scope.type === "HOSPITAL" ? scope.hospitalId : null;
  const roleCodes = await deps.db.transaction((tx) => findOpenRoleCodes(tx, input.userId, now, hospitalId ?? undefined));
  if (hospitalId && roleCodes.length === 0) throw new ForbiddenError("Not permitted", { reason: "TARGET_OUT_OF_SCOPE" });
  const allRoleCodes = hospitalId ? await deps.db.transaction((tx) => findOpenRoleCodes(tx, input.userId, now)) : roleCodes;
  if (allRoleCodes.some((c) => policy.privilegedRoleCodes.has(c))) await deps.authorizer.require(ctx, "user.account.manage", { type: "PROVINCE" });

  return deps.db.transaction(async (tx) => {
    if (!(await lockUser(tx, input.userId))) throw new NotFoundError("Person not found");
    const { hadFactor } = await deleteMfa(tx, input.userId);
    await bumpSessionVersion(tx, input.userId);
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: scope.type, hospitalId, actionCode: "iam.mfa.reset", resourceType: "GlobalUser", resourceId: input.userId, outcome: "SUCCESS", reasonCode, changeSummary: { userId: input.userId, hadFactor, sessionsEnded: true } },
      outbox: { scopeType: hospitalId ? "HOSPITAL" : "PROVINCE", hospitalId, aggregateType: "GlobalUser", aggregateId: input.userId, eventType: USER_MFA_RESET, idempotencyKey: randomUUID(), payload: { userId: input.userId, hadFactor } },
    });
    return { userId: input.userId, hadFactor };
  });
}
