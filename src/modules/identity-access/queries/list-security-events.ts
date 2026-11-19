import type { Authorizer, ScopeRef } from "@/shared/authorization";
import { ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { validateSessionScope } from "../commands/revoke-sessions";
import type { SessionScope } from "../commands/revoke-sessions";
import { isUuid } from "../domain/assignment-rules";
import { findSecurityEvents } from "../repository/session-repository";
import type { SecurityEventRow } from "../repository/session-repository";

export type SecurityEventView = SecurityEventRow;
export const DEFAULT_SECURITY_EVENT_LIMIT = 50;
export const MAX_SECURITY_EVENT_LIMIT = 200;

/**
 * Recent identity events (`iam.*`: logins, logouts, role and session changes) about one person, newest first, limited to the
 * caller's working scope (D-38): province authority sees all; a hospital scope sees only events recorded for that hospital.
 * Needs `session.revoke` at that scope. Change summaries are not returned. An unknown person gives an empty list.
 */
export async function listSecurityEvents(
  deps: { db: TxRunner; authorizer: Authorizer },
  ctx: RequestContext,
  userId: string,
  scope: SessionScope,
  opts: { limit?: number } = {},
): Promise<SecurityEventView[]> {
  if (!isUuid(userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  const s = validateSessionScope(scope);
  const limit = opts.limit ?? DEFAULT_SECURITY_EVENT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SECURITY_EVENT_LIMIT) throw new ValidationError("Limit is not valid", { field: "limit" });
  await deps.authorizer.require(ctx, "session.revoke", s as ScopeRef);
  return deps.db.transaction((tx) => findSecurityEvents(tx, userId, s.type === "HOSPITAL" ? s.hospitalId : null, limit));
}
