import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { verifySessionToken } from "../domain/session-token";

/**
 * Records the logout. Clearing the cookie is the caller's job. Idempotent: a missing, invalid or already-expired
 * token is not an error (the person still ends up signed out), it just writes no audit event.
 */
export async function logoutStaff(
  deps: { db: TxRunner; secret: string; now?: () => Date },
  input: { sessionToken: string | null | undefined; correlationId: string },
): Promise<{ ok: true }> {
  if (!input.sessionToken) return { ok: true };
  const v = verifySessionToken(input.sessionToken, deps.secret, (deps.now ?? (() => new Date()))());
  if (!v.ok) return { ok: true };
  const ctx: RequestContext = {
    principal: { kind: "USER", userId: v.claims.userId, sessionVersion: v.claims.sessionVersion },
    activeHospitalId: null,
    correlationId: input.correlationId,
  };
  await deps.db.transaction((tx) =>
    recordCommandEffects(tx, ctx, {
      audit: { scopeType: "SYSTEM", actionCode: "iam.staff.logout", resourceType: "GlobalUser", resourceId: v.claims.userId, outcome: "SUCCESS" },
    }),
  );
  return { ok: true };
}
