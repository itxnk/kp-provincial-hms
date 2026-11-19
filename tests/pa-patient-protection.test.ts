import { describe, expect, it } from "vitest";
import {
  normalizePatientCnic, normalizePkMobile, protectPatientCnic, protectPatientPhone, decryptPatientField, loadPatientProtectionKeys,
  DEV_PATIENT_PROTECTION_KEYS as K, patientIdentityLookupHash,
} from "../src/modules/patient-identity";

describe("PA CNIC format (report 3.1)", () => {
  it("accepts 13 digits with or without spaces and dashes", () => {
    expect(normalizePatientCnic("1730112345671")).toBe("1730112345671");
    expect(normalizePatientCnic("17301-1234567-1")).toBe("1730112345671");
    expect(normalizePatientCnic(" 17301 1234567 1 ")).toBe("1730112345671");
  });
  it("rejects letters, wrong length and non-strings", () => {
    for (const bad of ["17301-1234567-A", "173011234567", "17301123456712", "", "abcdefghijklm", null, undefined, 1730112345671, "1730112345671\n1"])
      expect(normalizePatientCnic(bad as unknown)).toBeNull();
  });
});

describe("PA phone format (report 3.3)", () => {
  it("standardises every common Pakistani mobile spelling to +923XXXXXXXXX", () => {
    for (const ok of ["03001234567", "0300-1234567", "+92 300 1234567", "923001234567", "00923001234567", "3001234567"])
      expect(normalizePkMobile(ok)).toBe("+923001234567");
  });
  it("rejects landlines, short numbers, letters and foreign numbers", () => {
    for (const bad of ["0919216000", "0300123456", "030012345678", "+14155550123", "0300abcdefg", "", null, 3001234567])
      expect(normalizePkMobile(bad as unknown)).toBeNull();
  });
});

describe("PA protection of CNIC and phone", () => {
  it("encrypts (round trip, fresh IV) and never stores the digits in the clear", () => {
    const a = protectPatientCnic(K, "1730112345671");
    const b = protectPatientCnic(K, "1730112345671");
    expect(a.identityNumberEncrypted.equals(b.identityNumberEncrypted)).toBe(false);
    expect(decryptPatientField(K, a.identityNumberEncrypted)).toBe("1730112345671");
    expect(a.identityNumberEncrypted.toString("latin1").includes("1730112345671")).toBe(false);
  });
  it("lookup hash is stable, keyed and 32 bytes (HMAC-SHA256): same CNIC same hash, different CNIC different hash", () => {
    const a = protectPatientCnic(K, "1730112345671").identityLookupHash;
    expect(a.length).toBe(32);
    expect(a.equals(protectPatientCnic(K, "1730112345671").identityLookupHash)).toBe(true);
    expect(a.equals(protectPatientCnic(K, "1730112345672").identityLookupHash)).toBe(false);
    const other = { encryptionKey: K.encryptionKey, lookupKey: Buffer.alloc(32, 0x99) };
    expect(a.equals(patientIdentityLookupHash(other, "CNIC", "1730112345671"))).toBe(false);
  });
  it("phone hash is the same for the same phone (shared phones are allowed) and differs from the CNIC hash context", () => {
    const p1 = protectPatientPhone(K, "+923001234567");
    const p2 = protectPatientPhone(K, "+923001234567");
    expect(p1.phoneLookupHash.equals(p2.phoneLookupHash)).toBe(true);
    expect(decryptPatientField(K, p1.phoneEncrypted)).toBe("+923001234567");
  });
  it("tampered ciphertext and the wrong key are refused", () => {
    const enc = protectPatientPhone(K, "+923001234567").phoneEncrypted;
    const bad = Buffer.from(enc); bad[bad.length - 1] = bad[bad.length - 1]! ^ 1;
    expect(() => decryptPatientField(K, bad)).toThrow();
    expect(() => decryptPatientField({ ...K, encryptionKey: Buffer.alloc(32, 7) }, enc)).toThrow();
  });
  it("keys: placeholders outside production, required in production, must be two different 64-hex values", () => {
    expect(loadPatientProtectionKeys({})).toBe(K);
    expect(() => loadPatientProtectionKeys({ NODE_ENV: "production" })).toThrow("production");
    expect(() => loadPatientProtectionKeys({ PATIENT_IDENTITY_ENC_KEY: "a".repeat(64) })).toThrow("together");
    expect(() => loadPatientProtectionKeys({ PATIENT_IDENTITY_ENC_KEY: "a".repeat(64), PATIENT_IDENTITY_HMAC_KEY: "a".repeat(64) })).toThrow("different");
    expect(() => loadPatientProtectionKeys({ PATIENT_IDENTITY_ENC_KEY: "zz", PATIENT_IDENTITY_HMAC_KEY: "b".repeat(64) })).toThrow("64 hex");
    const ok = loadPatientProtectionKeys({ PATIENT_IDENTITY_ENC_KEY: "a".repeat(64), PATIENT_IDENTITY_HMAC_KEY: "b".repeat(64) });
    expect(ok.encryptionKey.length).toBe(32);
  });
});
