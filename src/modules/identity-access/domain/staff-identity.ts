// Staff identity (CNIC) handling for account creation (D-44, PROPOSED): shape check, encryption, keyed lookup hash.
// Pure and framework-free. The Data Dictionary fields are GlobalUser.staffIdentityEncrypted (BYTEA, encrypted CNIC) and
// GlobalUser.staffIdentityLookupHash (BYTEA, HMAC lookup, UNIQUE where supplied). A raw CNIC is never stored, logged or audited.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Shape check only: 13 digits, written either as 1234512345671 or 12345-1234567-1. The official CNIC/B-Form normalisation and
 * verification rules are still open (DB-TBD-02), so nothing beyond the shape is assumed here. Returns the 13 digits, or null.
 */
export function normalizeCnic(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const t = input.trim();
  if (!/^(\d{13}|\d{5}-\d{7}-\d)$/.test(t)) return null;
  return t.replace(/-/g, "");
}

/** Two independent 32-byte keys: one encrypts the CNIC, one makes the keyed lookup hash. */
export interface StaffIdentityKeys {
  encryptionKey: Buffer;
  lookupKey: Buffer;
}

/** DEV ONLY placeholder keys so local work needs no setup. Never used in production (see loadStaffIdentityKeys). Not secret. */
export const DEV_STAFF_IDENTITY_KEYS: StaffIdentityKeys = {
  encryptionKey: Buffer.alloc(32, 0x11),
  lookupKey: Buffer.alloc(32, 0x22),
};

const parseKey = (name: string, v: string): Buffer => {
  if (!/^[0-9a-fA-F]{64}$/.test(v)) throw new Error(`${name} must be 64 hex characters (32 bytes)`);
  return Buffer.from(v, "hex");
};

/**
 * Keys come from the environment. Key custody, rotation and recovery are not decided yet (INF-TBD-07), so production refuses
 * to run without both values instead of falling back to the placeholders.
 */
export function loadStaffIdentityKeys(env: Record<string, string | undefined> = process.env): StaffIdentityKeys {
  const enc = env.STAFF_IDENTITY_ENC_KEY;
  const mac = env.STAFF_IDENTITY_HMAC_KEY;
  if (enc || mac) {
    if (!enc || !mac) throw new Error("STAFF_IDENTITY_ENC_KEY and STAFF_IDENTITY_HMAC_KEY must be set together");
    const encryptionKey = parseKey("STAFF_IDENTITY_ENC_KEY", enc);
    const lookupKey = parseKey("STAFF_IDENTITY_HMAC_KEY", mac);
    if (encryptionKey.equals(lookupKey)) throw new Error("STAFF_IDENTITY_ENC_KEY and STAFF_IDENTITY_HMAC_KEY must be different keys");
    return { encryptionKey, lookupKey };
  }
  if (env.NODE_ENV === "production") throw new Error("STAFF_IDENTITY_ENC_KEY and STAFF_IDENTITY_HMAC_KEY must be set in production");
  return DEV_STAFF_IDENTITY_KEYS;
}

const VERSION = 0x01;

/** AES-256-GCM. Layout: 1 version byte | 12-byte IV | 16-byte auth tag | ciphertext. A fresh IV every call. */
export function encryptStaffIdentity(keys: StaffIdentityKeys, cnic: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys.encryptionKey, iv);
  const body = Buffer.concat([cipher.update(cnic, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

/** For tightly controlled verification only (nothing in the app displays a CNIC yet). Throws when the data or the key is wrong. */
export function decryptStaffIdentity(keys: StaffIdentityKeys, blob: Buffer): string {
  if (blob.length < 1 + 12 + 16 || blob[0] !== VERSION) throw new Error("Unrecognised staff identity format");
  const decipher = createDecipheriv("aes-256-gcm", keys.encryptionKey, blob.subarray(1, 13));
  decipher.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]).toString("utf8");
}

/** HMAC-SHA256 lookup hash of the 13 digits: the same CNIC always gives the same hash, so the unique index catches duplicates. */
export function staffIdentityLookupHash(keys: StaffIdentityKeys, cnic: string): Buffer {
  return createHmac("sha256", keys.lookupKey).update(`staff-cnic:v1:${cnic}`).digest();
}
