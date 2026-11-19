import type { TxRunner } from "@/shared/sql";
import { verifySessionToken } from "../domain/session-token";
import { findUserForSession } from "../repository/staff-auth-repository";

export type CurrentPrincipalResult =
  | { ok: true; userId: string; fullName: string; sessionVersion: bigint; expiresAt: Date }
  | { ok: false; code: "NO_SESSION" | "SESSION_EXPIRED" | "SESSION_REVOKED" };

/**
 * Called on every protected request. The token only says who the session was issued to; the database decides
 * whether it still counts: the account must be ACTIVE and sessionVersion must match (D-25).
 */
export async function getCurrentPrincipal(
  deps: { db: TxRunner; secret: string; now?: () => Date },
  input: { sessionToken: string | null | undefined },
): Promise<CurrentPrincipalResult> {
  if (!input.sessionToken) return { ok: false, code: "NO_SESSION" };
  const now = (deps.now ?? (() => new Date()))();
  const v = verifySessionToken(input.sessionToken, deps.secret, now);
  if (!v.ok) return { ok: false, code: v.reason === "EXPIRED" ? "SESSION_EXPIRED" : "NO_SESSION" };
  const user = await deps.db.transaction((tx) => findUserForSession(tx, v.claims.userId));
  if (!user || user.accountStatus !== "ACTIVE" || BigInt(user.sessionVersion) !== v.claims.sessionVersion) {
    return { ok: false, code: "SESSION_REVOKED" };
  }
  return { ok: true, userId: user.userId, fullName: user.fullName, sessionVersion: v.claims.sessionVersion, expiresAt: new Date(v.claims.expiresAt * 1000) };
}
