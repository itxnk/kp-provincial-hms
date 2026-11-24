// Pure rules for the staff create screen and the first-sign-in password step (F-6, reworked for D-44, C-09). No framework and no
// database, so they are easy to test. These are shape checks and wording only. Every real rule (duplicate email or CNIC,
// temporary-password window, lockout, password policy, who may create accounts) is decided by the M01 command on the server.
import { isPlausibleEmail } from "@/shared/email-format";

export interface FormLike {
  get(name: string): unknown;
}
const text = (fd: FormLike, name: string): string => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const rawText = (fd: FormLike, name: string): string => {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
};

// Same limits and shapes as the command (GlobalUser.fullName VARCHAR(200), email VARCHAR(254), CNIC 13 digits). Checked here only
// so a typo is caught before the round trip; the command checks again.
const MAX_NAME = 200;
const MAX_EMAIL = 254;
const CNIC = /^(\d{13}|\d{5}-\d{7}-\d)$/;
/** A temporary password is 16 characters today; this only stops absurd input from being sent. */
const MAX_TEMP_PASSWORD = 200;
const MAX_PASSWORD = 1024;

export const isEmailShape = (v: string): boolean => v.length > 0 && v.length <= MAX_EMAIL && isPlausibleEmail(v);
/** Shape only: 13 digits, with or without the two dashes. The official CNIC rules are still open (DB-TBD-02). */
export const isCnicShape = (v: string): boolean => CNIC.test(v);

type FieldErrors = Record<string, string[]>;
const add = (errors: FieldErrors, field: string, msg: string) => void (errors[field] ??= []).push(msg);

// ---- Create ----

export interface CreateStaffFormValue {
  fullName: string;
  email: string;
  cnic: string;
}
export type ParsedCreateStaffForm = { ok: true; value: CreateStaffFormValue } | { ok: false; fieldErrors: FieldErrors };

/**
 * The create form sends a name, an email and a CNIC, nothing else. The scope is fixed on the server (this screen lives in the
 * command centre, so the account is created at PROVINCE scope) and is never read from the form. The password is never part of
 * the form: the system generates it.
 */
export function parseCreateStaffForm(fd: FormLike): ParsedCreateStaffForm {
  const errors: FieldErrors = {};
  const fullName = text(fd, "fullName").replace(/\s+/g, " ");
  if (!fullName) add(errors, "fullName", "Enter the person's full name.");
  else if (fullName.length > MAX_NAME) add(errors, "fullName", "The name can be at most 200 characters.");

  const email = text(fd, "email").toLowerCase();
  if (!email) add(errors, "email", "Enter the person's email address.");
  else if (!isEmailShape(email)) add(errors, "email", "Enter a valid email address, for example name@example.com.");

  const cnic = text(fd, "cnic");
  if (!cnic) add(errors, "cnic", "Enter the person's CNIC.");
  else if (!isCnicShape(cnic)) add(errors, "cnic", "Enter the 13-digit CNIC, for example 12345-1234567-1.");

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, value: { fullName, email, cnic } };
}

/** Where to go to give a newly created person a role. Only a real user id becomes a link. */
export function assignmentsLinkFor(userId: string): string | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ? `/command/assignments?user=${userId}` : null;
}

const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });
export const formatPakistanDateTime = (d: Date | string): string => {
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? "the expiry time" : `${dateTimeFmt.format(date)} (Pakistan time)`;
};

/**
 * What the admin is told after creating an account. The temporary password itself is shown in its own field on the screen,
 * once; it is never part of this text.
 */
export function createdNotice(expiresAtText: string): { title: string; detail: string; handover: string } {
  return {
    title: "Account created.",
    detail: `The temporary password works until ${expiresAtText}. The person signs in with their CNIC and this password and is asked to choose their own password straight away.`,
    handover: "Give it to the person privately (in person or by phone). It is shown only now and cannot be looked up again.",
  };
}

// ---- First sign-in: choose your own password ----

export interface NewPasswordFormValue {
  cnic: string;
  temporaryPassword: string;
  newPassword: string;
}
export type ParsedNewPasswordForm = { ok: true; value: NewPasswordFormValue } | { ok: false; fieldErrors: FieldErrors };

/**
 * `minLength` comes from the password policy on the server. Passwords are never trimmed or changed: spaces are allowed. The
 * CNIC and the temporary password come back from the sign-in step as hidden fields (the person typed them a moment ago); whether
 * they are right is not checked here, the command answers with one generic failure.
 */
export function parseNewPasswordForm(fd: FormLike, minLength: number | null): ParsedNewPasswordForm {
  const errors: FieldErrors = {};
  const cnic = text(fd, "cnic");
  const temporaryPassword = rawText(fd, "temporaryPassword");
  if (!isCnicShape(cnic) || !temporaryPassword || temporaryPassword.length > MAX_TEMP_PASSWORD) add(errors, "form", "Go back and sign in again.");

  const newPassword = rawText(fd, "newPassword");
  const confirm = rawText(fd, "confirmPassword");
  if (!newPassword) add(errors, "newPassword", "Choose a password.");
  else if (newPassword.length > MAX_PASSWORD) add(errors, "newPassword", "That password is too long.");
  else if (minLength !== null && newPassword.length < minLength) add(errors, "newPassword", `Use at least ${minLength} characters.`);
  else if (newPassword === temporaryPassword) add(errors, "newPassword", "Choose a password that is different from the temporary password.");

  if (!confirm) add(errors, "confirmPassword", "Type the password again.");
  else if (newPassword && confirm !== newPassword) add(errors, "confirmPassword", "The two passwords do not match.");

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, value: { cnic, temporaryPassword, newPassword } };
}

/**
 * Like login (D-23): one message for every reason this step can fail, so the screen never says whether the account exists, the
 * temporary password expired, or the account is locked. INVALID_INPUT is about the form, not the account.
 */
export function passwordChangeFailureMessage(code: "INVALID_INPUT" | "ACTIVATION_FAILED", minLength: number | null): string {
  if (code === "INVALID_INPUT") {
    const rule = minLength !== null ? ` The password must be at least ${minLength} characters and different from the temporary password.` : "";
    return `Check the new password.${rule}`;
  }
  return "We couldn't set your password. Go back and sign in again, or ask your administrator for a new temporary password.";
}

/** Shown above the second step of sign-in. */
export const FIRST_SIGN_IN_PROMPT = "This is your first sign-in. Choose your own password to continue.";
export const ACTIVATED_NOTICE = "Your password is set and your account is active. Sign in with your new password.";

// ---- Forgot password and reset (D-45, D-46) ----

export interface ForgotPasswordFormValue {
  cnic: string;
}
export type ParsedForgotPasswordForm = { ok: true; value: ForgotPasswordFormValue } | { ok: false; fieldErrors: FieldErrors };

export function parseForgotPasswordForm(fd: FormLike): ParsedForgotPasswordForm {
  const cnic = text(fd, "cnic");
  if (!cnic) return { ok: false, fieldErrors: { cnic: ["Enter your CNIC."] } };
  if (!isCnicShape(cnic)) return { ok: false, fieldErrors: { cnic: ["Enter 13 digits, with or without dashes."] } };
  return { ok: true, value: { cnic } };
}

/** The same words whether or not an account matches (D-45): it must never confirm that a CNIC is registered. */
export const FORGOT_ACCEPTED_NOTICE =
  "If an account matches that CNIC, a code has been sent to the email address on file. The code works for a short time. Enter it below with your new password.";
export const RESET_DONE_NOTICE = "Your password has been changed. Sign in with your new password.";

export interface ResetPasswordFormValue {
  cnic: string;
  code: string;
  newPassword: string;
}
export type ParsedResetPasswordForm = { ok: true; value: ResetPasswordFormValue } | { ok: false; fieldErrors: FieldErrors };

/** Passwords are never trimmed. The code is 8 digits; spaces around it are ignored. */
export function parseResetPasswordForm(fd: FormLike, minLength: number | null): ParsedResetPasswordForm {
  const errors: FieldErrors = {};
  const cnic = text(fd, "cnic");
  if (!cnic) add(errors, "cnic", "Enter your CNIC.");
  else if (!isCnicShape(cnic)) add(errors, "cnic", "Enter 13 digits, with or without dashes.");

  const code = text(fd, "code").replace(/\s+/g, "");
  if (!code) add(errors, "code", "Enter the code from your email.");
  else if (!/^\d{8}$/.test(code)) add(errors, "code", "The code is 8 digits.");

  const newPassword = rawText(fd, "newPassword");
  const confirm = rawText(fd, "confirmPassword");
  if (!newPassword) add(errors, "newPassword", "Choose a password.");
  else if (newPassword.length > MAX_PASSWORD) add(errors, "newPassword", "That password is too long.");
  else if (minLength !== null && newPassword.length < minLength) add(errors, "newPassword", `Use at least ${minLength} characters.`);
  if (!confirm) add(errors, "confirmPassword", "Type the password again.");
  else if (newPassword && confirm !== newPassword) add(errors, "confirmPassword", "The two passwords do not match.");

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, value: { cnic, code, newPassword } };
}

/** One message for every reason the reset can fail (wrong, used or expired code, unknown CNIC): it names none (D-23, D-45). */
export const RESET_FAILED_MESSAGE =
  "We couldn't change your password. Check the code and your CNIC, or request a new code. If this continues, contact your hospital administrator.";
export const TOO_MANY_REQUESTS_MESSAGE = "Too many requests. Please wait a while and try again.";
