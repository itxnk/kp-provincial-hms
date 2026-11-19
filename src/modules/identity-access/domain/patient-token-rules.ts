// Opaque tokens and the access token for patients (PA-2, D-52). Pure. Setup/reset/refresh tokens are random 32-byte values stored only as
// SHA-256 hashes (random input, so a plain hash is enough). The access token carries only a session id and times: no CNIC, phone or address.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type AuthTokenPurpose = "SETUP_PASSWORD" | "RESET_PASSWORD";

export const generateOpaqueToken = (): { token: string; hash: Buffer } => {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashOpaqueToken(token) };
};
export const hashOpaqueToken = (token: string): Buffer => createHash("sha256").update(token, "utf8").digest();
/** 32 random bytes in base64url is 43 characters. Anything else cannot be one of ours. */
export const isOpaqueTokenShape = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);

export interface TokenRow {
  purpose: AuthTokenPurpose;
  expiresAt: Date;
  usedAt: Date | null;
}
export type TokenCheck = "OK" | "WRONG_PURPOSE" | "USED" | "EXPIRED";
/** Setup and reset tokens are not interchangeable (report 3.8) and work once. */
export function checkAuthToken(row: TokenRow, expected: AuthTokenPurpose, now: Date): TokenCheck {
  if (row.purpose !== expected) return "WRONG_PURPOSE";
  if (row.usedAt) return "USED";
  if (row.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "OK";
}

export interface PatientAccessClaims {
  patientSessionId: string;
  issuedAt: number; // epoch seconds
  expiresAt: number;
}
export type PatientAccessVerify = { ok: true; claims: PatientAccessClaims } | { ok: false; reason: "MALFORMED" | "BAD_SIGNATURE" | "EXPIRED" };

const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
// A distinct label keeps a patient token from ever verifying as a staff session token, and the reverse.
const sign = (secret: string, part: string) => createHmac("sha256", secret).update(`patient-access:v1.${part}`).digest();
const assertSecret = (secret: string) => {
  if (secret.length < 32) throw new Error("Session secret must be at least 32 characters");
};

export function issuePatientAccessToken(patientSessionId: string, validSeconds: number, secret: string, now: Date = new Date()): string {
  assertSecret(secret);
  const iat = Math.floor(now.getTime() / 1000);
  const payload = b64(JSON.stringify({ v: 1, typ: "patient", sid: patientSessionId, iat, exp: iat + validSeconds }));
  return `${payload}.${b64(sign(secret, payload))}`;
}

export function verifyPatientAccessToken(token: string, secret: string, now: Date = new Date()): PatientAccessVerify {
  assertSecret(secret);
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "MALFORMED" };
  const [payload, sig] = parts as [string, string];
  const given = Buffer.from(sig, "base64url");
  const expected = sign(secret, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "BAD_SIGNATURE" };
  try {
    const c = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (c.v !== 1 || c.typ !== "patient" || typeof c.sid !== "string" || typeof c.iat !== "number" || typeof c.exp !== "number") return { ok: false, reason: "MALFORMED" };
    if (c.exp <= Math.floor(now.getTime() / 1000)) return { ok: false, reason: "EXPIRED" };
    return { ok: true, claims: { patientSessionId: c.sid, issuedAt: c.iat, expiresAt: c.exp } };
  } catch {
    return { ok: false, reason: "MALFORMED" };
  }
}
