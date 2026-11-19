import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed session token (D-25, D-30): base64url(JSON claims) + "." + base64url(HMAC-SHA256).
 * It proves who the session was issued to. Whether it is still valid is decided on every request
 * by comparing sessionVersion and account status against the database, never by trusting the token alone.
 */
export interface SessionPolicy {
  /** Absolute lifetime. The approved value is not in the config catalogue yet, so it is injected. */
  maxAgeSeconds: number;
}
/** DEV ONLY placeholder (8 hours). Not an approved policy value. */
export const DEV_SESSION_POLICY: SessionPolicy = { maxAgeSeconds: 8 * 3600 };

export function loadSessionPolicy(env: Record<string, string | undefined> = process.env): SessionPolicy {
  const v = env.SESSION_MAX_AGE_SECONDS;
  if (v) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new Error("SESSION_MAX_AGE_SECONDS must be a positive whole number");
    return { maxAgeSeconds: n };
  }
  if (env.NODE_ENV === "production") throw new Error("SESSION_MAX_AGE_SECONDS must be set in production (approved policy value)");
  return DEV_SESSION_POLICY;
}

export function loadSessionSecret(env: Record<string, string | undefined> = process.env): string {
  const s = env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters");
  return s;
}

export interface SessionClaims {
  userId: string;
  sessionVersion: bigint;
  issuedAt: number; // epoch seconds
  expiresAt: number; // epoch seconds
}
export type VerifyResult = { ok: true; claims: SessionClaims } | { ok: false; reason: "MALFORMED" | "BAD_SIGNATURE" | "EXPIRED" };

const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const sign = (secret: string, part: string) => createHmac("sha256", secret).update(part).digest();
const assertSecret = (secret: string) => {
  if (secret.length < 32) throw new Error("Session secret must be at least 32 characters");
};

export function issueSessionToken(
  who: { userId: string; sessionVersion: bigint },
  policy: SessionPolicy,
  secret: string,
  now: Date = new Date(),
): string {
  assertSecret(secret);
  const iat = Math.floor(now.getTime() / 1000);
  const payload = b64(JSON.stringify({ v: 1, uid: who.userId, sv: who.sessionVersion.toString(), iat, exp: iat + policy.maxAgeSeconds }));
  return `${payload}.${b64(sign(secret, payload))}`;
}

export function verifySessionToken(token: string, secret: string, now: Date = new Date()): VerifyResult {
  assertSecret(secret);
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "MALFORMED" };
  const [payload, sig] = parts as [string, string];
  const given = Buffer.from(sig, "base64url");
  const expected = sign(secret, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "BAD_SIGNATURE" };
  try {
    const c = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (c.v !== 1 || typeof c.uid !== "string" || typeof c.sv !== "string" || !/^\d+$/.test(c.sv) || typeof c.iat !== "number" || typeof c.exp !== "number") {
      return { ok: false, reason: "MALFORMED" };
    }
    if (c.exp <= Math.floor(now.getTime() / 1000)) return { ok: false, reason: "EXPIRED" };
    return { ok: true, claims: { userId: c.uid, sessionVersion: BigInt(c.sv), issuedAt: c.iat, expiresAt: c.exp } };
  } catch {
    return { ok: false, reason: "MALFORMED" };
  }
}
