// PA-4 pure rules (report 4D, D-52): session times, refresh decisions, request limits. No database.
import { describe, expect, it } from "vitest";
import { DEV_PATIENT_AUTH_POLICY as P } from "../src/modules/identity-access/domain/patient-auth-policy";
import { decideRefresh, newSessionTimes, sessionIsLive, withinSession } from "../src/modules/identity-access/domain/patient-session-rules";
import { DEV_PATIENT_REQUEST_LIMITS, loadPatientRequestLimits } from "../src/modules/identity-access/domain/patient-request-limits";

const NOW = new Date("2026-11-15T10:00:00Z");
const at = (s: number) => new Date(NOW.getTime() + s * 1000);

describe("PA-4 session times", () => {
  it("a new session lives sessionMaxSeconds; access and refresh are the configured lifetimes", () => {
    const t = newSessionTimes(NOW, P);
    expect(t.sessionExpiresAt).toEqual(at(P.sessionMaxSeconds));
    expect(t.accessExpiresInSeconds).toBe(P.accessTokenValidSeconds);
    expect(t.refreshExpiresAt).toEqual(at(P.refreshTokenValidSeconds));
  });
  it("tokens never outlive the session, however often it is refreshed", () => {
    const end = at(1000);
    const t = withinSession(NOW, end, P);
    expect(t.accessExpiresInSeconds).toBe(600);
    expect(t.refreshExpiresAt).toEqual(end);
    const late = withinSession(at(900), end, P);
    expect(late.accessExpiresInSeconds).toBe(100);
    expect(late.refreshExpiresAt).toEqual(end);
    expect(withinSession(at(2000), end, P).accessExpiresInSeconds).toBe(0);
  });
});

describe("PA-4 refresh decision", () => {
  const ok = { token: { expiresAt: at(60), rotatedAt: null }, session: { expiresAt: at(3600), revokedAt: null } };
  it("accepts a fresh token of a live session", () => expect(decideRefresh(ok, NOW)).toBe("OK"));
  it("an already-rotated token is a REPLAY, even when the session also expired or was revoked", () => {
    expect(decideRefresh({ ...ok, token: { ...ok.token, rotatedAt: NOW } }, NOW)).toBe("REUSED");
    expect(decideRefresh({ token: { expiresAt: at(-5), rotatedAt: at(-9) }, session: { expiresAt: at(-1), revokedAt: at(-2) } }, NOW)).toBe("REUSED");
  });
  it("a revoked session refuses refresh", () => expect(decideRefresh({ ...ok, session: { ...ok.session, revokedAt: NOW } }, NOW)).toBe("SESSION_ENDED"));
  it("an expired token or session is refused, at the expiry instant too", () => {
    expect(decideRefresh({ ...ok, token: { expiresAt: NOW, rotatedAt: null } }, NOW)).toBe("EXPIRED");
    expect(decideRefresh({ ...ok, session: { expiresAt: at(-1), revokedAt: null } }, NOW)).toBe("EXPIRED");
  });
  it("sessionIsLive: not revoked and not past its end", () => {
    expect(sessionIsLive({ expiresAt: at(1), revokedAt: null }, NOW)).toBe(true);
    expect(sessionIsLive({ expiresAt: NOW, revokedAt: null }, NOW)).toBe(false);
    expect(sessionIsLive({ expiresAt: at(100), revokedAt: NOW }, NOW)).toBe(false);
  });
});

describe("PA-4 request limits", () => {
  it("the per-CNIC login limit stays above the lockout count, so the lock (not the throttle) stops a guesser", () => {
    expect(DEV_PATIENT_REQUEST_LIMITS.loginPerCnic).toBeGreaterThan(P.maxFailedAttempts);
    expect(DEV_PATIENT_REQUEST_LIMITS.loginOtpVerifyPerCnic).toBeGreaterThan(P.otpMaxAttempts);
  });
  it("production needs the new login values too", () => {
    expect(() => loadPatientRequestLimits({ NODE_ENV: "production" })).toThrow("PATIENT_LIMIT_LOGIN_PER_CLIENT");
    expect(loadPatientRequestLimits({ PATIENT_LIMIT_LOGIN_PER_CNIC: "50" }).loginPerCnic).toBe(50);
  });
});
