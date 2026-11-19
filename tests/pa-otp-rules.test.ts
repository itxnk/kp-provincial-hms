import { describe, expect, it } from "vitest";
import { DEV_PATIENT_AUTH_POLICY as P, loadPatientAuthPolicy } from "../src/modules/identity-access/domain/patient-auth-policy";
import { decideSend, evaluateOtpAttempt, generateOtp, hashOtp, isOtpShape, type OtpRow } from "../src/modules/identity-access/domain/patient-otp-rules";
import { DEV_PATIENT_PROTECTION_KEYS as K } from "../src/modules/patient-identity";

const NOW = new Date("2026-11-15T10:00:00Z");
const ago = (s: number) => new Date(NOW.getTime() - s * 1000);
const ID = "11111111-1111-4111-8111-111111111111";
const row = (over: Partial<OtpRow> = {}, code = "123456"): OtpRow => ({
  purpose: "REGISTRATION", otpHash: hashOtp(K, ID, "REGISTRATION", code), attempts: 0, expiresAt: new Date(NOW.getTime() + 300_000), isUsed: false, ...over,
});

describe("PA policy defaults are the report's numbers (report 3.4, 3.6, 3.7)", () => {
  it("6 digits, 5 minutes, 3 tries, 60 s, 3 per hour, 5 failures / 15 minutes, 24 h pending", () => {
    expect(P.otpLength).toBe(6); expect(P.otpValidSeconds).toBe(300); expect(P.otpMaxAttempts).toBe(3);
    expect(P.otpResendCooldownSeconds).toBe(60); expect(P.otpMaxSendsPerHour).toBe(3);
    expect(P.maxFailedAttempts).toBe(5); expect(P.lockoutSeconds).toBe(900); expect(P.pendingRetentionSeconds).toBe(86400);
  });
  it("production needs every open value (token lifetimes, session, password length); report values may fall back", () => {
    expect(() => loadPatientAuthPolicy({ NODE_ENV: "production" })).toThrow("PATIENT_SETUP_TOKEN_SECONDS");
    const env = { NODE_ENV: "production", PATIENT_SETUP_TOKEN_SECONDS: "600", PATIENT_RESET_TOKEN_SECONDS: "600", PATIENT_ACCESS_TOKEN_SECONDS: "600",
      PATIENT_REFRESH_TOKEN_SECONDS: "604800", PATIENT_SESSION_MAX_SECONDS: "2592000", PATIENT_PASSWORD_MIN_LENGTH: "10" };
    const p = loadPatientAuthPolicy(env);
    expect(p.passwordMinLength).toBe(10); expect(p.otpValidSeconds).toBe(300);
    expect(() => loadPatientAuthPolicy({ ...env, PATIENT_OTP_MAX_ATTEMPTS: "0" })).toThrow("positive");
  });
});

describe("PA OTP generation and hashing", () => {
  it("is exactly six digits, leading zeros kept, and the shape check agrees", () => {
    for (let i = 0; i < 200; i++) expect(isOtpShape(generateOtp())).toBe(true);
    for (const bad of ["12345", "1234567", "12345a", " 12345", "", null, 123456]) expect(isOtpShape(bad as unknown)).toBe(false);
  });
  it("hash is 32 bytes, bound to the row and the purpose, and never contains the code", () => {
    const h = hashOtp(K, ID, "LOGIN", "123456");
    expect(h.length).toBe(32);
    expect(h.equals(hashOtp(K, ID, "LOGIN", "123456"))).toBe(true);
    expect(h.equals(hashOtp(K, ID, "REGISTRATION", "123456"))).toBe(false);
    expect(h.equals(hashOtp(K, "22222222-2222-4222-8222-222222222222", "LOGIN", "123456"))).toBe(false);
    expect(h.toString("latin1").includes("123456")).toBe(false);
  });
});

describe("PA OTP send limits (report 3.4)", () => {
  it("first send is allowed", () => expect(decideSend([], NOW, P)).toEqual({ ok: true }));
  it("60 second cooldown after the latest send, with the wait reported", () => {
    expect(decideSend([ago(10)], NOW, P)).toEqual({ ok: false, reason: "COOLDOWN", retryAfterSeconds: 50 });
    expect(decideSend([ago(60)], NOW, P)).toEqual({ ok: true });
  });
  it("at most 3 sends in a rolling hour; the 4th waits until the oldest ages out", () => {
    const d = decideSend([ago(3000), ago(1500), ago(300)], NOW, P);
    expect(d).toEqual({ ok: false, reason: "HOURLY_LIMIT", retryAfterSeconds: 600 });
    expect(decideSend([ago(3700), ago(1500), ago(300)], NOW, P)).toEqual({ ok: true });
  });
});

describe("PA OTP attempt decisions (report 3.4)", () => {
  const H = (c: string, purpose: "REGISTRATION" | "LOGIN" | "FORGOT_PASSWORD" = "REGISTRATION") => hashOtp(K, ID, purpose, c);
  it("correct code is accepted", () => expect(evaluateOtpAttempt(row(), "REGISTRATION", H("123456"), NOW, P)).toEqual({ result: "OK" }));
  it("wrong code counts one failure; the 3rd failure invalidates", () => {
    expect(evaluateOtpAttempt(row(), "REGISTRATION", H("000000"), NOW, P)).toEqual({ result: "WRONG", attempts: 1, invalidate: false });
    expect(evaluateOtpAttempt(row({ attempts: 2 }), "REGISTRATION", H("000000"), NOW, P)).toEqual({ result: "WRONG", attempts: 3, invalidate: true });
  });
  it("after the limit even the right code is refused", () => {
    expect(evaluateOtpAttempt(row({ attempts: 3 }), "REGISTRATION", H("123456"), NOW, P)).toEqual({ result: "TOO_MANY_ATTEMPTS" });
  });
  it("a used code is refused (single use)", () => expect(evaluateOtpAttempt(row({ isUsed: true }), "REGISTRATION", H("123456"), NOW, P)).toEqual({ result: "USED" }));
  it("an expired code is refused at and after the expiry instant", () => {
    expect(evaluateOtpAttempt(row({ expiresAt: NOW }), "REGISTRATION", H("123456"), NOW, P)).toEqual({ result: "EXPIRED" });
    expect(evaluateOtpAttempt(row({ expiresAt: ago(1) }), "REGISTRATION", H("123456"), NOW, P)).toEqual({ result: "EXPIRED" });
  });
  it("an OTP from another purpose is refused and not counted (registration code used for login or recovery)", () => {
    expect(evaluateOtpAttempt(row(), "LOGIN", H("123456", "LOGIN"), NOW, P)).toEqual({ result: "WRONG_PURPOSE" });
    expect(evaluateOtpAttempt(row(), "FORGOT_PASSWORD", H("123456", "FORGOT_PASSWORD"), NOW, P)).toEqual({ result: "WRONG_PURPOSE" });
  });
});
