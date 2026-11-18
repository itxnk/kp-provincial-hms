import { randomUUID } from "node:crypto";
import { ForbiddenError, NotFoundError, ValidationError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { DEFAULT_ASSIGNMENT_POLICY, isUuid, validateReasonCode } from "../domain/assignment-rules";
import type { AssignmentPolicy } from "../domain/assignment-rules";
import { SESSION_REVOKED } from "../events";
import { bumpSessionVersion, lockUser } from "../repository/assignment-repository";
import { findOpenRoleCodes } from "../repository/session-repository";

export interface RevokeSessionsDeps {
  db: TxRunner;
  authorizer: Authorizer;
  policy?: AssignmentPolicy;
  now?: () => Date;
}

/** Province or one hospital. DISTRICT waits for D-14 (no district on AuditEvent). */
export type SessionScope = { type: "PROVINCE" } | { type: "HOSPITAL"; hospitalId: string };

export function validateSessionScope(scope: SessionScope): SessionScope {
  if (!scope || (scope.type !== "PROVINCE" && scope.type !== "HOSPITAL")) throw new ValidationError("Scope is not valid", { field: "scope" });
  if (scope.type === "HOSPITAL" && !isUuid(scope.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "scope.hospitalId" });
  return scope;
}

/**
 * Signs a person out everywhere (D-38, PROPOSED): bumps `sessionVersion`, so every open session fails its next request (D-25).
 * Needs `session.revoke` at the caller's working scope. At hospital scope the person must hold an open assignment at that hospital
 * (otherwise the same FORBIDDEN as any other out-of-scope target). A person who holds a privileged role needs province-level
 * authority. Nobody uses it on themselves (they log out). Each call ends sessions again, so it is not a no-op on retry.
 */
export async function revokeSessions(
  deps: RevokeSessionsDeps,
  ctx: RequestContext,
  input: { userId: string; scope: SessionScope; reasonCode?: string | null },
): Promise<{ userId: string }> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEFAULT_ASSIGNMENT_POLICY;
  if (!isUuid(input.userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  const scope = validateSessionScope(input.scope);
  const reasonCode = validateReasonCode(input.reasonCode);
  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");

  await deps.authorizer.require(ctx, "session.revoke", scope as ScopeRef);
  if (input.userId === ctx.principal.userId) throw new ForbiddenError("Not permitted", { reason: "SELF_REVOCATION" });

  const hospitalId = scope.type === "HOSPITAL" ? scope.hospitalId : null;
  const roleCodes = await deps.db.transaction((tx) => findOpenRoleCodes(tx, input.userId, now, hospitalId ?? undefined));
  if (hospitalId && roleCodes.length === 0) throw new ForbiddenError("Not permitted", { reason: "TARGET_OUT_OF_SCOPE" });
  const allRoleCodes = hospitalId ? await deps.db.transaction((tx) => findOpenRoleCodes(tx, input.userId, now)) : roleCodes;
  if (allRoleCodes.some((c) => policy.privilegedRoleCodes.has(c))) await deps.authorizer.require(ctx, "session.revoke", { type: "PROVINCE" });

  return deps.db.transaction(async (tx) => {
    if (!(await lockUser(tx, input.userId))) throw new NotFoundError("Person not found");
    await bumpSessionVersion(tx, input.userId);
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: scope.type,
        hospitalId,
        actionCode: "iam.session.revoke",
        resourceType: "GlobalUser",
        resourceId: input.userId,
        outcome: "SUCCESS",
        reasonCode,
        changeSummary: { userId: input.userId, scopeType: scope.type, hospitalId },
      },
      outbox: {
        scopeType: hospitalId ? "HOSPITAL" : "PROVINCE",
        hospitalId,
        aggregateType: "GlobalUser",
        aggregateId: input.userId,
        eventType: SESSION_REVOKED,
        idempotencyKey: randomUUID(),
        payload: { userId: input.userId, scopeType: scope.type, hospitalId },
      },
    });
    return { userId: input.userId };
  });
}
