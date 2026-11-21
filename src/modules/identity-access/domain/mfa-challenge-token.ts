// C-8 (D-85): the short-lived proof that the PASSWORD step of a staff sign-in succeeded and the second factor is still to come.
// It is signed with a key derived from the session secret under a different label, so it can never be used as a session token (and a session token is not a challenge).
// It grants nothing by itself: the second factor is still required, and it dies when the person's sessionVersion changes.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const MFA_CHALLENGE_SECONDS = 300;
export interface MfaChallengeClaims { userId: string; sessionVersion: bigint; expiresAt: number }
export type MfaChallengeVerify = { ok: true; claims: MfaChallengeClaims } | { ok: false };

const key = (secret: string) => createHash("sha256").update("kp-hms/staff-mfa-challenge/v1").update(secret).digest();
const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const assertSecret = (s: string) => { if (s.length < 32) throw new Error("Session secret must be at least 32 characters"); };

export function issueMfaChallengeToken(who: { userId: string; sessionVersion: bigint }, secret: string, now: Date = new Date(), ttlSeconds = MFA_CHALLENGE_SECONDS): string {
  assertSecret(secret);
  const iat = Math.floor(now.getTime() / 1000);
  const payload = b64(JSON.stringify({ v: 1, p: "staff-mfa", uid: who.userId, sv: who.sessionVersion.toString(), iat, exp: iat + ttlSeconds }));
  return `${payload}.${b64(createHmac("sha256", key(secret)).update(payload).digest())}`;
}

export function verifyMfaChallengeToken(token: unknown, secret: string, now: Date = new Date()): MfaChallengeVerify {
  assertSecret(secret);
  if (typeof token !== "string" || token.length > 600) return { ok: false };
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false };
  const given = Buffer.from(parts[1], "base64url");
  const expected = createHmac("sha256", key(secret)).update(parts[0]).digest();
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false };
  try {
    const c = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as Record<string, unknown>;
    if (c.v !== 1 || c.p !== "staff-mfa" || typeof c.uid !== "string" || typeof c.sv !== "string" || !/^\d+$/.test(c.sv) || typeof c.exp !== "number") return { ok: false };
    if (c.exp <= Math.floor(now.getTime() / 1000)) return { ok: false };
    return { ok: true, claims: { userId: c.uid, sessionVersion: BigInt(c.sv), expiresAt: c.exp } };
  } catch {
    return { ok: false };
  }
}
