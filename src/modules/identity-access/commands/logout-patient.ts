import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { hashOpaqueToken, isOpaqueTokenShape, verifyPatientAccessToken } from "../domain/patient-token-rules";
import { findPatientSession, lockRefreshTokenByHash } from "../repository/patient-auth-repository";
import { nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { endPatientSession } from "./patient-session-support";

export interface LogoutPatientDeps extends PatientAuthDeps {
  sessionSecret: string;
}
export interface LogoutPatientInput {
  /** Either one identifies the session. The refresh token still works after the access token has expired, so it is the better one to send. */
  accessToken?: unknown;
  refreshToken?: unknown;
  /** Caller address and User-Agent, for the audit trail only (PD-1, V1.2 s.9). */
  clientKey?: string;
  userAgent?: string;
  correlationId: string;
}
/** Idempotent: an unknown, expired or already-ended session still ends with the person signed out, so the answer is the same. */
export type LogoutPatientResult = { ok: true } | { ok: false; code: "INVALID_INPUT" };

/**
 * Report 4D: logout revokes the session (every refresh token of it stops working, and the access token fails `getCurrentPatient` at once because
 * the session row is checked on every request). Clearing cookies is the caller's job. Audit + outbox `patient.session.revoked` are written only when
 * a live session was actually ended.
 */
export async function logoutPatient(deps: LogoutPatientDeps, input: LogoutPatientInput): Promise<LogoutPatientResult> {
  const hasAccess = typeof input.accessToken === "string" && input.accessToken.length > 0;
  const hasRefresh = isOpaqueTokenShape(input.refreshToken);
  if (!hasAccess && !hasRefresh) return { ok: false, code: "INVALID_INPUT" };
  const now = nowOf(deps);

  await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId, { ipAddress: input.clientKey, userAgent: input.userAgent });
    let sessionId: string | null = null;
    let patientId: string | null = null;
    if (hasRefresh) {
      const r = await lockRefreshTokenByHash(tx, hashOpaqueToken(input.refreshToken as string));
      if (r) ({ sessionId, patientId } = { sessionId: r.sessionId, patientId: r.patientId });
    }
    if (!sessionId && hasAccess) {
      const v = verifyPatientAccessToken(input.accessToken as string, deps.sessionSecret, now);
      if (v.ok) {
        const s = await findPatientSession(tx, v.claims.patientSessionId);
        if (s) ({ sessionId, patientId } = { sessionId: s.sessionId, patientId: s.patientId });
      }
    }
    if (!sessionId || !patientId) return;
    const ended = await endPatientSession(tx, ctx, { sessionId, patientId, reason: "LOGOUT", now });
    if (!ended) {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.logout", resourceType: "PatientSession", resourceId: sessionId, outcome: "DENIED", reasonCode: "ALREADY_ENDED", actorPatientId: patientId },
      });
    }
  });
  return { ok: true };
}
