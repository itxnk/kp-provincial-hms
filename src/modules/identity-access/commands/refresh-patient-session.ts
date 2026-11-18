import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientById } from "@/modules/patient-identity";
import { canAuthenticate } from "../domain/patient-password-rules";
import { decideRefresh, withinSession } from "../domain/patient-session-rules";
import { PATIENT_REFRESH_LIMIT } from "../domain/patient-request-limits";
import { generateOpaqueToken, hashOpaqueToken, isOpaqueTokenShape } from "../domain/patient-token-rules";
import { insertRefreshToken, lockRefreshTokenByHash, markRefreshRotated, patientHasCredential, unrevokedSessionIds } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import { accessTokenFor, endPatientSession } from "./patient-session-support";
import type { PatientSessionDeps } from "./patient-session-support";
import { randomUUID } from "node:crypto";

export type RefreshPatientSessionDeps = PatientSessionDeps;
export interface RefreshPatientSessionInput {
  refreshToken: unknown;
  clientKey?: string;
  /** For the audit trail only (PD-1, V1.2 s.9). */
  userAgent?: string;
  correlationId: string;
}
export type RefreshPatientSessionResult =
  | { ok: true; patientSessionId: string; accessToken: string; accessExpiresAt: Date; refreshToken: string; refreshExpiresAt: Date }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "REFRESH_FAILED" };

const FAILED = { ok: false, code: "REFRESH_FAILED" } as const;

/**
 * Report 4D: refresh-token ROTATION with reuse detection. Every use exchanges the token for a new one (the old one is marked rotated, only hashes are
 * stored). Presenting an already-rotated token means a stale copy exists, so the WHOLE session is revoked (committed, with audit + outbox) and the
 * caller gets the same single failure as for an unknown or expired token. The token and session rows are locked, so two refreshes with the same
 * token end with exactly one winner (the other is a replay and ends the session: clients must not refresh in parallel). Expired and revoked
 * sessions are refused; a patient who is no longer ACTIVE has the session ended. New refresh tokens never outlive `sessionMaxSeconds`.
 */
export async function refreshPatientSession(deps: RefreshPatientSessionDeps, input: RefreshPatientSessionInput): Promise<RefreshPatientSessionResult> {
  if (!isOpaqueTokenShape(input.refreshToken)) return { ok: false, code: "INVALID_INPUT" };
  const presented = input.refreshToken;
  const now = nowOf(deps);
  const l = limitsOf(deps);

  if (!(await allowByKeys(deps.limiter, input.clientKey ? [[`pa:refresh:client:${input.clientKey}`, l.refreshPerClient, l.windowSeconds]] : []))) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.session.refresh", resourceType: "PatientSession", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<RefreshPatientSessionResult> => {
    const ctx = patientContext(input.correlationId, { ipAddress: input.clientKey, userAgent: input.userAgent });
    const deny = async (reasonCode: string, sessionId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: sessionId ? "PATIENT" : "SYSTEM", actionCode: "patient.session.refresh", resourceType: "PatientSession", resourceId: sessionId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const row = await lockRefreshTokenByHash(tx, hashOpaqueToken(presented));
    if (!row) return deny("UNKNOWN_TOKEN", null);
    // V1.2 s.2 (D-67): after the IP limit, 10 refreshes per minute per patient id. Counted only for a token that exists.
    if (!(await allowByKeys(deps.limiter, [[`pd:refresh:patient:${row.patientId}`, PATIENT_REFRESH_LIMIT.max, PATIENT_REFRESH_LIMIT.windowSeconds]]))) {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.session.refresh", resourceType: "PatientSession", resourceId: row.sessionId, outcome: "DENIED", reasonCode: "RATE_LIMITED", actorPatientId: row.patientId },
      });
      return { ok: false, code: "RATE_LIMITED" };
    }
    const decision = decideRefresh({ token: { expiresAt: row.tokenExpiresAt, rotatedAt: row.rotatedAt }, session: { expiresAt: row.sessionExpiresAt, revokedAt: row.revokedAt } }, now);
    if (decision === "REUSED") {
      // V1.2 s.6 (D-67): reuse of a rotated token revokes ALL of the patient's sessions (each with its own audit and revoked event), not just this one.
      for (const sessionId of await unrevokedSessionIds(tx, row.patientId)) await endPatientSession(tx, ctx, { sessionId, patientId: row.patientId, reason: "REFRESH_REUSE", now });
      await endPatientSession(tx, ctx, { sessionId: row.sessionId, patientId: row.patientId, reason: "REFRESH_REUSE", now });
      return deny("TOKEN_REUSED", row.sessionId);
    }
    if (decision !== "OK") return deny(`TOKEN_${decision}`, row.sessionId);

    const patient = await findPortalPatientById(tx, deps.keys, row.patientId);
    if (!patient || !canAuthenticate(patient.portalStatus, await patientHasCredential(tx, row.patientId))) {
      await endPatientSession(tx, ctx, { sessionId: row.sessionId, patientId: row.patientId, reason: "ACCOUNT_NOT_ACTIVE", now });
      return deny("ACCOUNT_NOT_ACTIVE", row.sessionId);
    }

    if (!(await markRefreshRotated(tx, row.refreshTokenId, now))) throw new Error("Refresh token was rotated concurrently"); // unreachable under the row lock
    const times = withinSession(now, row.sessionExpiresAt, deps.policy);
    const next = generateOpaqueToken();
    await insertRefreshToken(tx, { refreshTokenId: randomUUID(), sessionId: row.sessionId, tokenHash: next.hash, createdAt: now, expiresAt: times.refreshExpiresAt });
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.session.refresh", resourceType: "PatientSession", resourceId: row.sessionId, outcome: "SUCCESS", changeSummary: { patientId: row.patientId }, actorPatientId: row.patientId },
    });
    return { ok: true, patientSessionId: row.sessionId, ...accessTokenFor(deps, row.sessionId, times, now), refreshToken: next.token, refreshExpiresAt: times.refreshExpiresAt };
  });
}
