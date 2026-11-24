// C-8 (D-85): time-based one-time passwords, RFC 6238 (HMAC-SHA1, 6 digits, 30-second steps): the format every authenticator app understands.
// Pure and framework-free; no npm dependency. A secret is 20 random bytes shown to the person once as base32.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** A code from one step before or after the current one is accepted (clock drift between phone and server). */
export const TOTP_WINDOW_STEPS = 1;

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Not a base32 value");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const generateTotpSecret = (): Buffer => randomBytes(20);

/** The 6-digit code for one 30-second step (RFC 4226 truncation). */
export function totpCodeForStep(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", secret).update(counter).digest(); // NOSONAR: RFC 4226 / RFC 6238 define HOTP and TOTP with HMAC-SHA1; authenticator apps expect it
  const o = h[h.length - 1]! & 0x0f;
  const bin = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(bin % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

export const totpStepAt = (nowMs: number): number => Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);

export type TotpCheck = { ok: true; step: number } | { ok: false };

/**
 * Checks a typed code against the steps around `now`. `lastUsedStep` is the newest step already accepted for this person: a code from that
 * step or an older one is refused, so a code that was seen once (shoulder-surfing, a replayed request) is useless afterwards.
 */
export function verifyTotp(secret: Buffer, code: string, nowMs: number, lastUsedStep: bigint | null): TotpCheck {
  if (!/^\d{6}$/.test(code)) return { ok: false };
  const given = Buffer.from(code);
  const current = totpStepAt(nowMs);
  let matched: number | null = null;
  // Every step is compared (no early exit) so timing does not show which step matched.
  for (let s = current - TOTP_WINDOW_STEPS; s <= current + TOTP_WINDOW_STEPS; s++) {
    if (s < 0) continue;
    const ok = timingSafeEqual(given, Buffer.from(totpCodeForStep(secret, s)));
    if (ok && (lastUsedStep === null || BigInt(s) > lastUsedStep) && (matched === null || s > matched)) matched = s;
  }
  return matched === null ? { ok: false } : { ok: true, step: matched };
}

/** The address an authenticator app imports. `account` is a label for the person (never the CNIC). */
export function otpauthUri(o: { issuer: string; account: string; secret: Buffer }): string {
  const label = `${encodeURIComponent(o.issuer)}:${encodeURIComponent(o.account)}`;
  return `otpauth://totp/${label}?secret=${base32Encode(o.secret)}&issuer=${encodeURIComponent(o.issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}
