// Staff password recovery rules (D-45, PROPOSED): code generation, keyed hashing, policy. Pure and framework-free.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { StaffIdentityKeys } from "./staff-identity";

/** How long a reset code works, how many wrong tries it allows, and how often one may be requested. Injected, never hard-coded in a command. */
export interface ResetPolicy {
  codeValidSeconds: number;
  maxAttempts: number;
  /** Requests per CNIC and per client address inside `requestWindowSeconds` (stops mailbox flooding and probing). */
  maxRequestsPerCnic: number;
  maxRequestsPerClient: number;
  requestWindowSeconds: number;
}

/** DEV ONLY placeholder. Not an approved policy value. */
export const DEV_RESET_POLICY: ResetPolicy = {
  codeValidSeconds: 600,
  maxAttempts: 5,
  maxRequestsPerCnic: 3,
  maxRequestsPerClient: 10,
  requestWindowSeconds: 3600,
};

const positiveInt = (name: string, v: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} must be a positive whole number`);
  return n;
};

/** Production must set all five values (approved policy); only non-production falls back to the labelled dev placeholder. */
export function loadResetPolicy(env: Record<string, string | undefined> = process.env): ResetPolicy {
  const names = ["RESET_CODE_VALID_SECONDS", "RESET_CODE_MAX_ATTEMPTS", "RESET_MAX_REQUESTS_PER_CNIC", "RESET_MAX_REQUESTS_PER_CLIENT", "RESET_REQUEST_WINDOW_SECONDS"] as const;
  if (names.every((n) => env[n])) {
    return {
      codeValidSeconds: positiveInt(names[0], env[names[0]]!),
      maxAttempts: positiveInt(names[1], env[names[1]]!),
      maxRequestsPerCnic: positiveInt(names[2], env[names[2]]!),
      maxRequestsPerClient: positiveInt(names[3], env[names[3]]!),
      requestWindowSeconds: positiveInt(names[4], env[names[4]]!),
    };
  }
  if (env.NODE_ENV === "production") throw new Error(`${names.join(", ")} must be set in production (approved policy values)`);
  return DEV_RESET_POLICY;
}

export const RESET_CODE_LENGTH = 8;
export const isResetCodeShape = (v: unknown): v is string => typeof v === "string" && /^\d{8}$/.test(v);

/** A fresh 8-digit code from the system random source (about 26.6 bits; the attempt limit is what protects it). */
export const generateResetCode = (): string => String(randomInt(0, 10 ** RESET_CODE_LENGTH)).padStart(RESET_CODE_LENGTH, "0");

/** Keyed hash of a code, bound to its challenge so a stolen hash cannot be replayed for another one. Same key family as the CNIC lookup, separate context. */
export const hashResetCode = (keys: StaffIdentityKeys, challengeId: string, code: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`reset-code:v1:${challengeId}:${code}`).digest();

/** Protected reference to the address the code was sent to (the raw email is never stored in the challenge). */
export const hashResetDestination = (keys: StaffIdentityKeys, email: string): Buffer =>
  createHmac("sha256", keys.lookupKey).update(`reset-dest:v1:${email.trim().toLowerCase()}`).digest();

export const codeMatches = (expected: Buffer, actual: Buffer): boolean => expected.length === actual.length && timingSafeEqual(expected, actual);

/** What a reset-code message carries. The code appears here and nowhere that is stored. */
export interface ResetCodeMessage {
  email: string;
  fullName: string;
  code: string;
  expiresAt: Date;
}
/** Delivery adapter (email now; replaceable). It is called AFTER the transaction commits. The real provider is not chosen (INF-TBD). */
export interface ResetCodeSender {
  send(message: ResetCodeMessage): Promise<void>;
}
