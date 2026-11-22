import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, otpauthUri, totpCodeForStep, totpStepAt, verifyTotp } from "../src/modules/identity-access/domain/totp";
import { BACKUP_CODE_COUNT, generateBackupCodes, normaliseBackupCode, parseMfaCodeInput } from "../src/modules/identity-access/domain/mfa-rules";
import { DEV_STAFF_MFA_KEYS, decryptMfaSecret, encryptMfaSecret, hashBackupCode, loadStaffMfaKeys } from "../src/modules/identity-access/domain/staff-mfa-keys";
import { issueMfaChallengeToken, verifyMfaChallengeToken } from "../src/modules/identity-access/domain/mfa-challenge-token";
import { issueSessionToken, verifySessionToken } from "../src/modules/identity-access/domain/session-token";

const SECRET = Buffer.from("12345678901234567890"); // RFC 6238 Appendix B (SHA-1)
const SESSION_SECRET = "s".repeat(40);

describe("C-8 TOTP (RFC 6238)", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches the RFC vector at t=%i", (t, code) => {
    expect(totpCodeForStep(SECRET, totpStepAt(t * 1000))).toBe(code);
  });
  it("base32 round-trips and decodes a known value", () => {
    expect(base32Encode(SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("gezd gnbv-GY3TQOJQGEZDGNBVGY3TQOJQ").equals(SECRET)).toBe(true);
    expect(() => base32Decode("not*base32")).toThrow();
  });
  it("accepts the current code and one step either side, not two", () => {
    const now = 1111111109 * 1000;
    const step = totpStepAt(now);
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step), now, null)).toEqual({ ok: true, step });
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step - 1), now, null)).toEqual({ ok: true, step: step - 1 });
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step + 1), now, null)).toEqual({ ok: true, step: step + 1 });
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step - 2), now, null).ok).toBe(false);
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step + 2), now, null).ok).toBe(false);
  });
  it("refuses a code from a step that was already used (replay)", () => {
    const now = 1111111109 * 1000;
    const step = totpStepAt(now);
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step), now, BigInt(step)).ok).toBe(false);
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step - 1), now, BigInt(step)).ok).toBe(false);
    expect(verifyTotp(SECRET, totpCodeForStep(SECRET, step + 1), now, BigInt(step)).ok).toBe(true);
  });
  it("refuses anything that is not six digits", () => {
    for (const bad of ["", "12345", "1234567", "12345a", " 123456", "abcdef"]) expect(verifyTotp(SECRET, bad, 0, null).ok).toBe(false);
  });
  it("builds an authenticator address without the CNIC", () => {
    const u = otpauthUri({ issuer: "KP HMS", account: "a.b@x.test", secret: SECRET });
    expect(u).toBe("otpauth://totp/KP%20HMS:a.b%40x.test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=KP%20HMS&algorithm=SHA1&digits=6&period=30");
  });
});

describe("C-8 input and backup-code rules", () => {
  it("tells an authenticator code from a backup code", () => {
    expect(parseMfaCodeInput("123 456")).toEqual({ kind: "TOTP", code: "123456" });
    expect(parseMfaCodeInput("k7m2p-9xq4d")).toEqual({ kind: "BACKUP", code: "K7M2P9XQ4D" });
    for (const bad of [null, 5, "", "12345", "K7M2P-9XQ4", "K7M2P-9XQ4DD", "K7M2P-9XQ4I", "x".repeat(100)]) expect(parseMfaCodeInput(bad)).toBeNull();
  });
  it("makes eight unique codes that parse back", () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(BACKUP_CODE_COUNT);
    expect(new Set(codes).size).toBe(BACKUP_CODE_COUNT);
    for (const c of codes) { expect(c).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/); expect(normaliseBackupCode(c)).not.toBeNull(); }
  });
});

describe("C-8 keys, encryption and the challenge token", () => {
  const U1 = "00000000-0000-4000-8000-000000000001";
  const U2 = "00000000-0000-4000-8000-000000000002";
  it("encrypts the secret so only the owner's id opens it", () => {
    const blob = encryptMfaSecret(DEV_STAFF_MFA_KEYS, U1, SECRET);
    expect(blob.includes(SECRET)).toBe(false);
    expect(decryptMfaSecret(DEV_STAFF_MFA_KEYS, U1, blob).equals(SECRET)).toBe(true);
    expect(() => decryptMfaSecret(DEV_STAFF_MFA_KEYS, U2, blob)).toThrow(); // copied to another person's row
    const tampered = Buffer.from(blob); tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 1, tampered.length - 1);
    expect(() => decryptMfaSecret(DEV_STAFF_MFA_KEYS, U1, tampered)).toThrow();
    expect(encryptMfaSecret(DEV_STAFF_MFA_KEYS, U1, SECRET).equals(blob)).toBe(false); // fresh IV
  });
  it("hashes backup codes per person", () => {
    expect(hashBackupCode(DEV_STAFF_MFA_KEYS, U1, "K7M2P9XQ4D").equals(hashBackupCode(DEV_STAFF_MFA_KEYS, U1, "K7M2P9XQ4D"))).toBe(true);
    expect(hashBackupCode(DEV_STAFF_MFA_KEYS, U1, "K7M2P9XQ4D").equals(hashBackupCode(DEV_STAFF_MFA_KEYS, U2, "K7M2P9XQ4D"))).toBe(false);
  });
  it("loads keys: dev placeholders, both-or-neither, different, required in production", () => {
    expect(loadStaffMfaKeys({})).toBe(DEV_STAFF_MFA_KEYS);
    expect(() => loadStaffMfaKeys({ NODE_ENV: "production" })).toThrow("must be set in production");
    expect(() => loadStaffMfaKeys({ STAFF_MFA_ENC_KEY: "a".repeat(64) })).toThrow("together");
    expect(() => loadStaffMfaKeys({ STAFF_MFA_ENC_KEY: "a".repeat(64), STAFF_MFA_HMAC_KEY: "a".repeat(64) })).toThrow("different");
    expect(() => loadStaffMfaKeys({ STAFF_MFA_ENC_KEY: "zz", STAFF_MFA_HMAC_KEY: "b".repeat(64) })).toThrow("64 hex");
    const k = loadStaffMfaKeys({ STAFF_MFA_ENC_KEY: "a".repeat(64), STAFF_MFA_HMAC_KEY: "b".repeat(64), NODE_ENV: "production" });
    expect(k.encryptionKey.length).toBe(32);
  });
  it("issues a challenge that expires, cannot be forged, and is not a session token", () => {
    const now = new Date("2026-11-21T10:00:00Z");
    const t = issueMfaChallengeToken({ userId: U1, sessionVersion: 7n }, SESSION_SECRET, now);
    const ok = verifyMfaChallengeToken(t, SESSION_SECRET, new Date(now.getTime() + 60_000));
    expect(ok).toMatchObject({ ok: true, claims: { userId: U1, sessionVersion: 7n } });
    expect(verifyMfaChallengeToken(t, SESSION_SECRET, new Date(now.getTime() + 301_000)).ok).toBe(false);
    expect(verifyMfaChallengeToken(t, "t".repeat(40), now).ok).toBe(false);
    expect(verifyMfaChallengeToken(t.slice(0, -2) + "xx", SESSION_SECRET, now).ok).toBe(false);
    expect(verifyMfaChallengeToken("junk", SESSION_SECRET, now).ok).toBe(false);
    expect(verifyMfaChallengeToken(undefined, SESSION_SECRET, now).ok).toBe(false);
    // neither token works in the other's place
    expect(verifySessionToken(t, SESSION_SECRET, now).ok).toBe(false);
    const session = issueSessionToken({ userId: U1, sessionVersion: 7n }, { maxAgeSeconds: 600 }, SESSION_SECRET, now);
    expect(verifyMfaChallengeToken(session, SESSION_SECRET, now).ok).toBe(false);
  });
});
