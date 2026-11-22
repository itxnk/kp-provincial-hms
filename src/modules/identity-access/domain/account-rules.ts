// Pure rules for staff account creation and first sign-in (D-41, replaced in part by D-44): no database, no framework.
import { randomInt } from "node:crypto";
import { ValidationError } from "@/shared/errors";
import { isUuid, validateReasonCode } from "./assignment-rules";
import { normalizeCnic } from "./staff-identity";
import { isPlausibleEmail } from "@/shared/email-format";

export type AccountScope = { type: "PROVINCE" } | { type: "HOSPITAL"; hospitalId: string };

export interface CreateStaffAccountInput {
  fullName: string;
  /** Becomes the login identifier (D-26). Stored trimmed and in lower case. */
  email: string;
  /** Required (D-44). 13 digits, with or without dashes. Stored encrypted with a keyed lookup hash; never as a key, never audited. */
  cnic: string;
  /** The place the account is created for. Authority is `user.account.manage` at this scope. */
  scope: AccountScope;
  reasonCode?: string | null;
}

export interface ValidatedAccount {
  fullName: string;
  email: string;
  /** The 13 digits, no dashes. */
  cnic: string;
  scope: AccountScope;
  reasonCode: string | null;
}

// GlobalUser.fullName is VARCHAR(200), email VARCHAR(254).
const MAX_NAME = 200;
const MAX_EMAIL = 254;
// A shape check only (one @, no spaces, a dot in the domain). Real ownership is proved when the invitee activates.

export const normalizeEmail = (v: string): string => v.trim().toLowerCase();

export function validateCreateInput(input: CreateStaffAccountInput): ValidatedAccount {
  const fullName = typeof input.fullName === "string" ? input.fullName.trim().replace(/\s+/g, " ") : "";
  if (!fullName || fullName.length > MAX_NAME) throw new ValidationError("Full name is required (up to 200 characters)", { field: "fullName" });
  const email = typeof input.email === "string" ? normalizeEmail(input.email) : "";
  if (!email || email.length > MAX_EMAIL || !isPlausibleEmail(email)) throw new ValidationError("Email address is not valid", { field: "email" });
  const cnic = normalizeCnic(input.cnic);
  if (!cnic) throw new ValidationError("CNIC must be 13 digits", { field: "cnic" });
  const s = input.scope as { type?: string; hospitalId?: unknown } | undefined;
  if (!s || (s.type !== "PROVINCE" && s.type !== "HOSPITAL")) {
    // DISTRICT waits for D-14 (no command may audit at DISTRICT scope yet), as for role assignment (D-37).
    throw new ValidationError("Scope is not valid", { field: "scope" });
  }
  if (s.type === "HOSPITAL" && !isUuid(s.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "scope.hospitalId" });
  const scope: AccountScope = s.type === "HOSPITAL" ? { type: "HOSPITAL", hospitalId: s.hospitalId as string } : { type: "PROVINCE" };
  return { fullName, email, cnic, scope, reasonCode: validateReasonCode(input.reasonCode) };
}

/**
 * How long a temporary password stays usable (D-44). The type keeps its D-41 name. The approved value is not in the config
 * catalogue yet, so it is injected (like LoginPolicy, D-29).
 */
export interface InvitePolicy {
  inviteValidSeconds: number;
}
/** DEV ONLY placeholder (7 days). Not an approved policy value. */
export const DEV_INVITE_POLICY: InvitePolicy = { inviteValidSeconds: 7 * 24 * 3600 };

/** The password rule. The approved policy is still open (D-27, D-29), so only a minimum length is injected. */
export interface PasswordPolicy {
  minLength: number;
}
/** DEV ONLY placeholder. Not an approved policy value. */
export const DEV_PASSWORD_POLICY: PasswordPolicy = { minLength: 12 };
/** Technical guard against huge inputs being hashed. Not a password policy. */
export const MAX_PASSWORD_LENGTH = 1024;

const positiveInt = (name: string, v: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} must be a positive whole number`);
  return n;
};

export function loadInvitePolicy(env: Record<string, string | undefined> = process.env): InvitePolicy {
  if (env.INVITE_VALID_SECONDS) return { inviteValidSeconds: positiveInt("INVITE_VALID_SECONDS", env.INVITE_VALID_SECONDS) };
  if (env.NODE_ENV === "production") throw new Error("INVITE_VALID_SECONDS must be set in production (approved policy value)");
  return DEV_INVITE_POLICY;
}

export function loadPasswordPolicy(env: Record<string, string | undefined> = process.env): PasswordPolicy {
  if (env.PASSWORD_MIN_LENGTH) return { minLength: positiveInt("PASSWORD_MIN_LENGTH", env.PASSWORD_MIN_LENGTH) };
  if (env.NODE_ENV === "production") throw new Error("PASSWORD_MIN_LENGTH must be set in production (approved policy value)");
  return DEV_PASSWORD_POLICY;
}

/** True when the new password may be set. Never reveals the rule through a thrown message: callers map it to INVALID_INPUT. */
export const isAcceptablePassword = (password: unknown, policy: PasswordPolicy): password is string =>
  typeof password === "string" && password.length >= policy.minLength && password.length <= MAX_PASSWORD_LENGTH;

/** No 0/O, 1/l/I: the admin reads this out or types it for someone else. 56 symbols x 16 characters is about 93 bits. */
const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export const TEMP_PASSWORD_LENGTH = 16;

/**
 * System-generated temporary password (D-44). It is returned once to the admin who created the account and stored only as an
 * Argon2id hash. It is not subject to the password policy (the person's own new password is), and it works only until the
 * person sets their own password or the window ends.
 */
export const generateTemporaryPassword = (): string =>
  Array.from({ length: TEMP_PASSWORD_LENGTH }, () => TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)]).join("");

export const inviteExpiresAt = (issuedAt: Date, policy: InvitePolicy): Date => new Date(issuedAt.getTime() + policy.inviteValidSeconds * 1000);
export const isInviteExpired = (issuedAt: Date | string, now: Date, policy: InvitePolicy): boolean =>
  inviteExpiresAt(new Date(issuedAt), policy).getTime() <= now.getTime();
