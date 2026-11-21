"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import {
  activateStaffAccount,
  authenticateStaff,
  createArgon2Hasher,
  loadInvitePolicy,
  loadLoginPolicy,
  loadPasswordPolicy,
  type InvitePolicy,
} from "@/modules/identity-access";
import { toActionFailure } from "@/lib/action-result";
import { parseNewPasswordForm, passwordChangeFailureMessage } from "@/lib/staff-forms";
import { sessionSecret, startSession } from "@/lib/session";
import { setMfaChallenge } from "@/lib/mfa-challenge";
import { getClientKey, getIdentityKeys, getRateLimiter } from "@/lib/staff-auth";
import { getTxRunner } from "@/shared/db";

export type LoginState = {
  /** "change" = the right temporary password was given; the person must now choose their own (D-44). */
  step: "signin" | "change";
  error: string | null;
  /** The CNIC typed (the sign-in name, D-46). The password is never sent back. */
  cnic: string;
};

// One message for every failure, so the screen never reveals whether an account exists, is locked or suspended (D-23).
const GENERIC =
  "The CNIC or password is not correct, or this account cannot sign in. If this continues, contact your hospital administrator.";
const hasher = createArgon2Hasher();

/** A missing production setting must not take sign-in down for everyone: without it a first sign-in is refused (fail closed). */
function invitePolicyOrUndefined(): InvitePolicy | undefined {
  try {
    return loadInvitePolicy();
  } catch {
    return undefined;
  }
}

// Thin wrapper: all rules live in the M01 command.
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const cnic = String(formData.get("cnic") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const result = await authenticateStaff(
    { db: getTxRunner(), hasher, policy: loadLoginPolicy(), invitePolicy: invitePolicyOrUndefined(), identityKeys: getIdentityKeys(), limiter: getRateLimiter(), mfa: { sessionSecret: sessionSecret() } },
    { identifier: cnic, password, clientKey: await getClientKey(), correlationId: randomUUID() },
  );
  if (!result.ok) {
    if (result.code === "PASSWORD_CHANGE_REQUIRED") return { step: "change", error: null, cnic };
    if (result.code === "MFA_REQUIRED") {
      // Password was right; the second factor comes next (C-8). The proof travels in a short-lived httpOnly cookie, never in the page.
      await setMfaChallenge(result.challengeToken);
      redirect(result.mode === "enrol" ? "/login/mfa/setup" : "/login/mfa");
    }
    return { step: "signin", error: result.code === "INVALID_INPUT" ? "Enter your CNIC (13 digits) and password." : GENERIC, cnic };
  }
  await startSession(result.userId, result.sessionVersion);
  redirect("/");
}

export type ChangePasswordState = {
  /** A message for the whole form. Passwords are never sent back to the browser. */
  error: string | null;
  fieldErrors: Record<string, string[]>;
  reference?: string;
};

function minLengthOrNull(): number | null {
  try {
    return loadPasswordPolicy().minLength;
  } catch {
    return null; // a missing production setting must not take the page down; the command still enforces its own policy
  }
}

/**
 * Second step of a first sign-in (D-44). Public, like login: there is no session yet and the temporary password is the proof;
 * the command checks it again. Thin wrapper: the command decides everything and answers every refusal with one generic failure,
 * which is passed on without adding a reason. Success does not sign anyone in: the person signs in with the new password next.
 */
export async function changePasswordAction(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const correlationId = randomUUID();
  const minLength = minLengthOrNull();

  const parsed = parseNewPasswordForm(formData, minLength);
  if (!parsed.ok) return { error: parsed.fieldErrors.form?.[0] ?? "Some details need to be corrected.", fieldErrors: parsed.fieldErrors };

  try {
    const result = await activateStaffAccount(
      { db: getTxRunner(), hasher, loginPolicy: loadLoginPolicy(), identityKeys: getIdentityKeys(), invitePolicy: loadInvitePolicy(), passwordPolicy: loadPasswordPolicy() },
      { cnic: parsed.value.cnic, temporaryPassword: parsed.value.temporaryPassword, newPassword: parsed.value.newPassword, correlationId },
    );
    if (!result.ok) return { error: passwordChangeFailureMessage(result.code, minLength), fieldErrors: {} };
  } catch (err) {
    const failure = toActionFailure(err, { correlationId });
    return { error: failure.message, fieldErrors: {}, reference: failure.correlationId.slice(0, 8) };
  }
  redirect("/login?reason=activated");
}
