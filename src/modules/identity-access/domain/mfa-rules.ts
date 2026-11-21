// C-8 (D-85): input shapes and backup-code rules for staff MFA. Pure.
import { randomBytes } from "node:crypto";

export const BACKUP_CODE_COUNT = 8;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 characters, no I, O, 0, 1

/** Eight codes like "K7M2P-9XQ4D" (50 bits each). Shown to the person once; only keyed hashes are stored. */
export function generateBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const b = randomBytes(10);
    const c = Array.from(b, (x) => ALPHABET[x & 31]).join("");
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });
}
/** Upper-case, no spaces or dashes. Returns null when the text cannot be a backup code. */
export function normaliseBackupCode(input: string): string | null {
  const n = input.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-HJ-NP-Z2-9]{10}$/.test(n) ? n : null;
}

export type MfaCodeInput = { kind: "TOTP"; code: string } | { kind: "BACKUP"; code: string };
/** Six digits = an authenticator code; ten letters/digits = a backup code. Anything else is not a code. */
export function parseMfaCodeInput(input: unknown): MfaCodeInput | null {
  if (typeof input !== "string" || input.length > 64) return null;
  const digits = input.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) return { kind: "TOTP", code: digits };
  const backup = normaliseBackupCode(input);
  return backup ? { kind: "BACKUP", code: backup } : null;
}
