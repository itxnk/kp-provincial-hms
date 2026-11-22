import { describe, expect, it } from "vitest";
import {
  generateOpaqueToken, hashOpaqueToken, isOpaqueTokenShape, checkAuthToken, issuePatientAccessToken, verifyPatientAccessToken,
} from "../src/modules/identity-access/domain/patient-token-rules";
import { validateNewPassword, afterFailure, afterSuccess, isLocked, canAuthenticate } from "../src/modules/identity-access/domain/patient-password-rules";
import { DEV_PATIENT_AUTH_POLICY as P } from "../src/modules/identity-access/domain/patient-auth-policy";
import { issueSessionToken, verifySessionToken } from "../src/modules/identity-access/domain/session-token";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-15T10:00:00Z");
const SECRET = "s".repeat(40);
const SID = "33333333-3333-4333-8333-333333333333";

describe("PA opaque setup/reset/refresh tokens (report 3.5, 3.8)", () => {
  it("are random, 43 characters, and only their SHA-256 is kept", () => {
    const a = generateOpaqueToken(), b = generateOpaqueToken();
    expect(a.token).not.toBe(b.token);
    expect(isOpaqueTokenShape(a.token)).toBe(true);
    expect(a.hash.length).toBe(32);
    expect(a.hash.equals(hashOpaqueToken(a.token))).toBe(true);
    expect(a.hash.toString("latin1").includes(a.token)).toBe(false);
    for (const bad of ["", "short", "x".repeat(44), "x".repeat(42) + "!", null]) expect(isOpaqueTokenShape(bad as unknown)).toBe(false);
  });
  it("are purpose-scoped, single use and expire", () => {
    const row = { purpose: "SETUP_PASSWORD" as const, expiresAt: new Date(NOW.getTime() + 1000), usedAt: null };
    expect(checkAuthToken(row, "SETUP_PASSWORD", NOW)).toBe("OK");
    expect(checkAuthToken(row, "RESET_PASSWORD", NOW)).toBe("WRONG_PURPOSE");
    expect(checkAuthToken({ ...row, usedAt: NOW }, "SETUP_PASSWORD", NOW)).toBe("USED");
    expect(checkAuthToken({ ...row, expiresAt: NOW }, "SETUP_PASSWORD", NOW)).toBe("EXPIRED");
  });
});

describe("PA access token (report 7: no patient data in the token)", () => {
  it("round trips, carries only the session id and times", () => {
    const t = issuePatientAccessToken(SID, 600, SECRET, NOW);
    const v = verifyPatientAccessToken(t, SECRET, NOW);
    expect(v.ok).toBe(true);
    if (v.ok) { expect(v.claims.patientSessionId).toBe(SID); expect(v.claims.expiresAt - v.claims.issuedAt).toBe(600); }
    const payload = JSON.parse(Buffer.from(t.split(".")[0]!, "base64url").toString());
    expect(Object.keys(payload).sort(compareAsText)).toEqual(["exp", "iat", "sid", "typ", "v"]);
  });
  it("expires, and rejects tampering, another secret and garbage", () => {
    const t = issuePatientAccessToken(SID, 600, SECRET, NOW);
    expect(verifyPatientAccessToken(t, SECRET, new Date(NOW.getTime() + 600_000))).toEqual({ ok: false, reason: "EXPIRED" });
    expect(verifyPatientAccessToken(t, "x".repeat(40), NOW)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
    expect(verifyPatientAccessToken(t.replace(/^./, (c) => (c === "A" ? "B" : "A")), SECRET, NOW).ok).toBe(false);
    expect(verifyPatientAccessToken("nope", SECRET, NOW)).toEqual({ ok: false, reason: "MALFORMED" });
  });
  it("a staff session token never verifies as a patient token, and the reverse", () => {
    const staff = issueSessionToken({ userId: SID, sessionVersion: 1n }, { maxAgeSeconds: 600 }, SECRET, NOW);
    expect(verifyPatientAccessToken(staff, SECRET, NOW).ok).toBe(false);
    expect(verifySessionToken(issuePatientAccessToken(SID, 600, SECRET, NOW), SECRET, NOW).ok).toBe(false);
  });
});

describe("PA password rules", () => {
  it("accepts a long enough matching password", () => expect(validateNewPassword("correct horse battery", "correct horse battery", P)).toBe("correct horse battery"));
  it("rejects short, too long, mismatched and CNIC-as-password, without echoing the password", () => {
    expect(() => validateNewPassword("short", "short", P)).toThrow("12 to 128");
    expect(() => validateNewPassword("x".repeat(129), "x".repeat(129), P)).toThrow("12 to 128");
    expect(() => validateNewPassword("correct horse battery", "correct horse batterY", P)).toThrow("do not match");
    expect(() => validateNewPassword("17301-1234567-1", "17301-1234567-1", { ...P, passwordMinLength: 8 }, "1730112345671")).toThrow("CNIC");
    try { validateNewPassword("secretsecret1", "different", P); } catch (e) { expect(String((e as Error).message).includes("secretsecret1")).toBe(false); }
  });
});

describe("PA lockout (report 3.7): 5 failures, 15 minutes", () => {
  it("counts up to the limit, then locks and resets the counter", () => {
    let s = afterSuccess();
    for (let i = 1; i <= 4; i++) { s = afterFailure(s, NOW, P); expect(s.failedAttemptCount).toBe(i); expect(isLocked(s, NOW)).toBe(false); }
    s = afterFailure(s, NOW, P);
    expect(isLocked(s, NOW)).toBe(true);
    expect(s.failedAttemptCount).toBe(0);
    expect(s.lockedUntil!.getTime()).toBe(NOW.getTime() + 900_000);
  });
  it("a lock ends on its own, and a failure after it starts a fresh count", () => {
    const locked = { failedAttemptCount: 0, lockedUntil: new Date(NOW.getTime() + 900_000) };
    const later = new Date(NOW.getTime() + 900_001);
    expect(isLocked(locked, later)).toBe(false);
    expect(afterFailure({ failedAttemptCount: 4, lockedUntil: new Date(NOW.getTime() - 1) }, NOW, P)).toEqual({ failedAttemptCount: 1, lockedUntil: null });
  });
  it("success, OTP login or reset clears everything", () => expect(afterSuccess()).toEqual({ failedAttemptCount: 0, lockedUntil: null }));
  it("only ACTIVE accounts with a credential may authenticate (pending, disabled, never-registered refused)", () => {
    expect(canAuthenticate("ACTIVE", true)).toBe(true);
    expect(canAuthenticate("ACTIVE", false)).toBe(false);
    for (const s of ["PENDING", "DISABLED", null]) expect(canAuthenticate(s, true)).toBe(false);
  });
});
