// Patient session and refresh-token rules (PA-4, report 4D, D-52). Pure. A session ends at `sessionMaxSeconds` however often it is refreshed.
import type { PatientAuthPolicy } from "./patient-auth-policy";

export interface SessionTimes {
  sessionExpiresAt: Date;
  accessExpiresInSeconds: number;
  refreshExpiresAt: Date;
}

/** Times for a brand-new session: the session lives `sessionMaxSeconds`; access and refresh tokens never outlive it. */
export function newSessionTimes(now: Date, policy: PatientAuthPolicy): SessionTimes {
  const sessionExpiresAt = new Date(now.getTime() + policy.sessionMaxSeconds * 1000);
  return withinSession(now, sessionExpiresAt, policy);
}

/** Times for a refresh inside an existing session (the session's own end is fixed when it is created). */
export function withinSession(now: Date, sessionExpiresAt: Date, policy: PatientAuthPolicy): SessionTimes {
  const left = Math.max(0, Math.floor((sessionExpiresAt.getTime() - now.getTime()) / 1000));
  return {
    sessionExpiresAt,
    accessExpiresInSeconds: Math.min(policy.accessTokenValidSeconds, left),
    refreshExpiresAt: new Date(now.getTime() + Math.min(policy.refreshTokenValidSeconds, left) * 1000),
  };
}

export interface RefreshView {
  token: { expiresAt: Date; rotatedAt: Date | null };
  session: { expiresAt: Date; revokedAt: Date | null };
}
/**
 * REUSED: this token was already exchanged for a newer one, so someone holds a stale copy: the caller must end the WHOLE session (report 4D:
 * "revocation of compromised sessions"). Checked first, even on an otherwise expired session, so a replay is always recorded as a replay.
 */
export type RefreshDecision = "OK" | "REUSED" | "SESSION_ENDED" | "EXPIRED";
export function decideRefresh(v: RefreshView, now: Date): RefreshDecision {
  if (v.token.rotatedAt) return "REUSED";
  if (v.session.revokedAt) return "SESSION_ENDED";
  if (v.session.expiresAt.getTime() <= now.getTime() || v.token.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "OK";
}

/** A session may authorise a request only while it is neither revoked nor past its end. */
export const sessionIsLive = (s: { expiresAt: Date; revokedAt: Date | null }, now: Date): boolean => !s.revokedAt && s.expiresAt.getTime() > now.getTime();
