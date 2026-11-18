// Protection of patient CNIC and phone (PA-2, D-47/D-48): format rules, AES-256-GCM encryption, keyed HMAC lookup hashes.
// Pure and framework-free. A raw CNIC, phone or address is never stored in the clear, logged or audited. Not NADRA-verified (report 3.2).
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Report 3.1: exactly 13 digits after removing spaces and dashes. Letters, other lengths or other characters are refused.
 * Returns the 13 digits, or null. (Official normalisation rules are still open, DB-TBD-02: nothing beyond this is assumed.)
 */
export function normalizePatientCnic(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const t = input.replace(/[\s-]/g, "");
  return /^\d{13}$/.test(t) ? t : null;
}

/**
 * Report 3.3: store phones as +923XXXXXXXXX. Accepts 03XXXXXXXXX, 3XXXXXXXXX, 923XXXXXXXXX, +923XXXXXXXXX and 00923XXXXXXXXX
 * (spaces and dashes ignored). Returns the standard form or null. Mobile only: landlines are not accepted for OTP.
 */
export function normalizePkMobile(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  let t = input.replace(/[\s-]/g, "");
  if (t.startsWith("+")) t = t.slice(1);
  else if (t.startsWith("00")) t = t.slice(2);
  if (t.startsWith("92")) t = t.slice(2);
  else if (t.startsWith("0")) t = t.slice(1);
  return /^3\d{9}$/.test(t) ? `+92${t}` : null;
}

/** Two independent 32-byte keys: one encrypts, one makes the keyed lookup hashes (and, in M01, the OTP hashes under separate labels). */
export interface PatientProtectionKeys {
  encryptionKey: Buffer;
  lookupKey: Buffer;
}

/** DEV ONLY placeholder keys. Never used in production (see loadPatientProtectionKeys). Not secret. */
export const DEV_PATIENT_PROTECTION_KEYS: PatientProtectionKeys = {
  encryptionKey: Buffer.alloc(32, 0x33),
  lookupKey: Buffer.alloc(32, 0x44),
};

const parseKey = (name: string, v: string): Buffer => {
  if (!/^[0-9a-fA-F]{64}$/.test(v)) throw new Error(`${name} must be 64 hex characters (32 bytes)`);
  return Buffer.from(v, "hex");
};

/** Key custody and rotation are not decided yet (INF-TBD-07): production refuses to run without both values. */
export function loadPatientProtectionKeys(env: Record<string, string | undefined> = process.env): PatientProtectionKeys {
  const enc = env.PATIENT_IDENTITY_ENC_KEY;
  const mac = env.PATIENT_IDENTITY_HMAC_KEY;
  if (enc || mac) {
    if (!enc || !mac) throw new Error("PATIENT_IDENTITY_ENC_KEY and PATIENT_IDENTITY_HMAC_KEY must be set together");
    const encryptionKey = parseKey("PATIENT_IDENTITY_ENC_KEY", enc);
    const lookupKey = parseKey("PATIENT_IDENTITY_HMAC_KEY", mac);
    if (encryptionKey.equals(lookupKey)) throw new Error("PATIENT_IDENTITY_ENC_KEY and PATIENT_IDENTITY_HMAC_KEY must be different keys");
    return { encryptionKey, lookupKey };
  }
  if (env.NODE_ENV === "production") throw new Error("PATIENT_IDENTITY_ENC_KEY and PATIENT_IDENTITY_HMAC_KEY must be set in production");
  return DEV_PATIENT_PROTECTION_KEYS;
}

const VERSION = 0x01;

/** AES-256-GCM. Layout: 1 version byte | 12-byte IV | 16-byte auth tag | ciphertext. A fresh IV every call. */
export function encryptPatientField(keys: PatientProtectionKeys, plain: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys.encryptionKey, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

/** Throws when the data or the key is wrong. Used only where the value must be used (sending an OTP to the phone on file). */
export function decryptPatientField(keys: PatientProtectionKeys, blob: Buffer): string {
  if (blob.length < 1 + 12 + 16 || blob[0] !== VERSION) throw new Error("Unrecognised patient field format");
  const decipher = createDecipheriv("aes-256-gcm", keys.encryptionKey, blob.subarray(1, 13));
  decipher.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]).toString("utf8");
}

/** HMAC-SHA256 over identityType + normalised number (Data Dictionary). Same CNIC, same hash: the UNIQUE index catches duplicates. */
export const patientIdentityLookupHash = (keys: PatientProtectionKeys, identityType: "CNIC" | "B_FORM", normalized: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`patient-identity:v1:${identityType}:${normalized}`).digest();

/** Keyed hash of a standard-form phone. Not unique anywhere: it only counts OTP sends and finds records for recovery. */
export const patientPhoneLookupHash = (keys: PatientProtectionKeys, e164: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`patient-phone:v1:${e164}`).digest();

/** Everything the database stores for a CNIC. */
export function protectPatientCnic(keys: PatientProtectionKeys, cnic13: string): { identityNumberEncrypted: Buffer; identityLookupHash: Buffer } {
  return { identityNumberEncrypted: encryptPatientField(keys, cnic13), identityLookupHash: patientIdentityLookupHash(keys, "CNIC", cnic13) };
}

/** Everything the database stores for a phone. */
export function protectPatientPhone(keys: PatientProtectionKeys, e164: string): { phoneEncrypted: Buffer; phoneLookupHash: Buffer } {
  return { phoneEncrypted: encryptPatientField(keys, e164), phoneLookupHash: patientPhoneLookupHash(keys, e164) };
}
