// C-8 (D-85): keys for staff MFA. One encrypts the TOTP secret, one makes the keyed hash of backup codes. Two DIFFERENT 64-hex-character values.
// Same custody rules as the staff identity keys (INF-TBD-07): production refuses to run without them. Losing the encryption key means every enrolled person must be reset.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

export interface StaffMfaKeys {
  encryptionKey: Buffer;
  hashKey: Buffer;
}
/** DEV ONLY placeholder keys. Not secret. Never used in production. */
export const DEV_STAFF_MFA_KEYS: StaffMfaKeys = { encryptionKey: Buffer.alloc(32, 0x33), hashKey: Buffer.alloc(32, 0x44) };

const parseKey = (name: string, v: string): Buffer => {
  if (!/^[0-9a-fA-F]{64}$/.test(v)) throw new Error(`${name} must be 64 hex characters (32 bytes)`);
  return Buffer.from(v, "hex");
};

export function loadStaffMfaKeys(env: Record<string, string | undefined> = process.env): StaffMfaKeys {
  const enc = env.STAFF_MFA_ENC_KEY;
  const mac = env.STAFF_MFA_HMAC_KEY;
  if (enc || mac) {
    if (!enc || !mac) throw new Error("STAFF_MFA_ENC_KEY and STAFF_MFA_HMAC_KEY must be set together");
    const encryptionKey = parseKey("STAFF_MFA_ENC_KEY", enc);
    const hashKey = parseKey("STAFF_MFA_HMAC_KEY", mac);
    if (encryptionKey.equals(hashKey)) throw new Error("STAFF_MFA_ENC_KEY and STAFF_MFA_HMAC_KEY must be different keys");
    return { encryptionKey, hashKey };
  }
  if (env.NODE_ENV === "production") throw new Error("STAFF_MFA_ENC_KEY and STAFF_MFA_HMAC_KEY must be set in production");
  return DEV_STAFF_MFA_KEYS;
}

const VERSION = 0x01;
/** AES-256-GCM. Layout: 1 version byte | 12-byte IV | 16-byte tag | ciphertext. The user id is authenticated data: a secret copied to another person's row does not decrypt. */
export function encryptMfaSecret(keys: StaffMfaKeys, userId: string, secret: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keys.encryptionKey, iv);
  c.setAAD(Buffer.from(userId));
  const body = Buffer.concat([c.update(secret), c.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, c.getAuthTag(), body]);
}
export function decryptMfaSecret(keys: StaffMfaKeys, userId: string, blob: Buffer): Buffer {
  if (blob.length < 30 || blob[0] !== VERSION) throw new Error("Stored MFA secret has an unknown format");
  const d = createDecipheriv("aes-256-gcm", keys.encryptionKey, blob.subarray(1, 13));
  d.setAAD(Buffer.from(userId));
  d.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([d.update(blob.subarray(29)), d.final()]);
}
/** Keyed hash of a normalised backup code, bound to the person. */
export const hashBackupCode = (keys: StaffMfaKeys, userId: string, normalised: string): Buffer =>
  createHmac("sha256", keys.hashKey).update(`staff-mfa-backup:${userId}:${normalised}`).digest();
