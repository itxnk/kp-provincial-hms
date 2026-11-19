// Session pieces shared by the patient login commands (PA-4). Internal to M01: not exported from the module's public API.
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb } from "@/shared/sql";
import { PATIENT_SESSION_REVOKED } from "../events";
import { newSessionTimes } from "../domain/patient-session-rules";
import type { SessionTimes } from "../domain/patient-session-rules";
import { generateOpaqueToken, issuePatientAccessToken } from "../domain/patient-token-rules";
import { insertPatientSession, insertRefreshToken, revokePatientSession } from "../repository/patient-auth-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface PatientSessionDeps extends PatientAuthDeps {
  /** Signs the access token (the same secret family as the staff session; the token label keeps the two apart). */
  sessionSecret: string;
}
/** Tokens are returned ONCE; afterwards only the refresh token's hash exists (report 4D). */
export interface StartedPatientSession {
  patientSessionId: string;
  accessToken: string;
  accessExpiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
  sessionExpiresAt: Date;
}

export const accessTokenFor = (deps: PatientSessionDeps, sessionId: string, t: SessionTimes, now: Date) => ({
  accessToken: issuePatientAccessToken(sessionId, t.accessExpiresInSeconds, deps.sessionSecret, now),
  accessExpiresAt: new Date(now.getTime() + t.accessExpiresInSeconds * 1000),
});

/** Creates the session row and its first refresh token inside the caller's transaction. */
export async function startPatientSession(tx: SqlDb, deps: PatientSessionDeps, a: { patientId: string; method: "PASSWORD" | "OTP"; now: Date }): Promise<StartedPatientSession> {
  const times = newSessionTimes(a.now, deps.policy);
  const patientSessionId = randomUUID();
  await insertPatientSession(tx, { sessionId: patientSessionId, patientId: a.patientId, authMethod: a.method, createdAt: a.now, expiresAt: times.sessionExpiresAt });
  const refresh = generateOpaqueToken();
  await insertRefreshToken(tx, { refreshTokenId: randomUUID(), sessionId: patientSessionId, tokenHash: refresh.hash, createdAt: a.now, expiresAt: times.refreshExpiresAt });
  return { patientSessionId, ...accessTokenFor(deps, patientSessionId, times, a.now), refreshToken: refresh.token, refreshExpiresAt: times.refreshExpiresAt, sessionExpiresAt: times.sessionExpiresAt };
}

/**
 * Ends one session: revoked row + audit + outbox event `patient.session.revoked` in the caller's transaction. Does nothing (and returns false) when the
 * session was already ended, so the first reason is kept and no duplicate event is written.
 */
export async function endPatientSession(tx: SqlDb, ctx: RequestContext, a: { sessionId: string; patientId: string; reason: string; now: Date }): Promise<boolean> {
  if (!(await revokePatientSession(tx, a.sessionId, a.reason, a.now))) return false;
  await recordCommandEffects(tx, ctx, {
    audit: { scopeType: "PATIENT", actionCode: "patient.session.revoke", resourceType: "PatientSession", resourceId: a.sessionId, outcome: "SUCCESS", reasonCode: a.reason, changeSummary: { patientId: a.patientId }, ...(ctx.principal.kind === "PATIENT" ? { actorPatientId: a.patientId } : {}) },
    outbox: {
      scopeType: "PROVINCE",
      aggregateType: "PatientSession",
      aggregateId: a.sessionId,
      eventType: PATIENT_SESSION_REVOKED,
      idempotencyKey: deterministicUuid(`${PATIENT_SESSION_REVOKED}:${a.sessionId}`),
      payload: { patientSessionId: a.sessionId, patientId: a.patientId, reason: a.reason },
    },
  });
  return true;
}
