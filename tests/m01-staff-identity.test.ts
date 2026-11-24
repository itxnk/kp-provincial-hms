// CNIC handling for account creation (D-44): shape, encryption, keyed lookup hash, key loading. Pure, no database.
import { describe, expect, it } from "vitest";
import {
  DEV_STAFF_IDENTITY_KEYS,
  decryptStaffIdentity,
  encryptStaffIdentity,
  loadStaffIdentityKeys,
  normalizeCnic,
  staffIdentityLookupHash,
} from "../src/modules/identity-access/domain/staff-identity";

const CNIC = "1730112345671"; // synthetic, shaped like a CNIC
const HEX_A = "a".repeat(64);
const HEX_B = "b".repeat(64);

describe("normalizeCnic", () => {
  it("accepts 13 digits with or without the two dashes and returns the digits only", () => {
    expect(normalizeCnic("1730112345671")).toBe(CNIC);
    expect(normalizeCnic("17301-1234567-1")).toBe(CNIC);
    expect(normalizeCnic("  17301-1234567-1 ")).toBe(CNIC);
  });
  it("rejects every other shape", () => {
    for (const v of ["", "123", "17301-12345671", "173011234567", "17301123456712", "17301-1234567-12", "abcde-1234567-1", "17301 1234567 1", "17301--1234567-1", null, undefined, 1730112345671]) {
      expect(normalizeCnic(v), String(v)).toBeNull();
    }
  });
});

describe("encryption and lookup hash", () => {
  it("round-trips, and the ciphertext does not contain the CNIC", () => {
    const blob = encryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, CNIC);
    expect(blob.toString("utf8")).not.toContain(CNIC);
    expect(blob.toString("hex")).not.toContain(Buffer.from(CNIC).toString("hex"));
    expect(decryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, blob)).toBe(CNIC);
  });
  it("uses a fresh IV every time, so equal CNICs give different ciphertexts", () => {
    const a = encryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, CNIC);
    const b = encryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, CNIC);
    expect(a.equals(b)).toBe(false);
  });
  it("refuses tampered data, a wrong key and an unknown format", () => {
    const blob = encryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, CNIC);
    const tampered = Buffer.from(blob);
    tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 0xff, tampered.length - 1);
    expect(() => decryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, tampered)).toThrow();
    expect(() => decryptStaffIdentity({ ...DEV_STAFF_IDENTITY_KEYS, encryptionKey: Buffer.alloc(32, 0x33) }, blob)).toThrow();
    expect(() => decryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, Buffer.from([2, ...blob.subarray(1)]))).toThrow(/format/);
    expect(() => decryptStaffIdentity(DEV_STAFF_IDENTITY_KEYS, Buffer.alloc(5))).toThrow(/format/);
  });
  it("the lookup hash is stable, 32 bytes, differs per CNIC and per key, and is not the plain CNIC", () => {
    const h = staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, CNIC);
    expect(h).toHaveLength(32);
    expect(staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, CNIC).equals(h)).toBe(true);
    expect(staffIdentityLookupHash(DEV_STAFF_IDENTITY_KEYS, "1730112345672").equals(h)).toBe(false);
    expect(staffIdentityLookupHash({ ...DEV_STAFF_IDENTITY_KEYS, lookupKey: Buffer.alloc(32, 0x44) }, CNIC).equals(h)).toBe(false);
    expect(h.toString("utf8")).not.toContain(CNIC);
  });
});

describe("loadStaffIdentityKeys: keys are injected, never invented in production", () => {
  it("production must set both keys", () => {
    expect(() => loadStaffIdentityKeys({ NODE_ENV: "production" })).toThrow(/STAFF_IDENTITY_ENC_KEY/);
  });
  it("one key alone is refused, in any environment", () => {
    expect(() => loadStaffIdentityKeys({ STAFF_IDENTITY_ENC_KEY: HEX_A })).toThrow(/together/);
    expect(() => loadStaffIdentityKeys({ STAFF_IDENTITY_HMAC_KEY: HEX_B })).toThrow(/together/);
  });
  it("keys must be 64 hex characters and different from each other", () => {
    expect(() => loadStaffIdentityKeys({ STAFF_IDENTITY_ENC_KEY: "short", STAFF_IDENTITY_HMAC_KEY: HEX_B })).toThrow(/64 hex/);
    expect(() => loadStaffIdentityKeys({ STAFF_IDENTITY_ENC_KEY: HEX_A, STAFF_IDENTITY_HMAC_KEY: HEX_A })).toThrow(/different/);
  });
  it("env keys win; outside production the labelled dev placeholders are used", () => {
    const k = loadStaffIdentityKeys({ STAFF_IDENTITY_ENC_KEY: HEX_A, STAFF_IDENTITY_HMAC_KEY: HEX_B, NODE_ENV: "production" });
    expect(k.encryptionKey.toString("hex")).toBe(HEX_A);
    expect(k.lookupKey.toString("hex")).toBe(HEX_B);
    expect(loadStaffIdentityKeys({})).toBe(DEV_STAFF_IDENTITY_KEYS);
    expect(DEV_STAFF_IDENTITY_KEYS.encryptionKey.equals(DEV_STAFF_IDENTITY_KEYS.lookupKey)).toBe(false);
  });
});
