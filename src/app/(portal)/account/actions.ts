"use server";
import { randomUUID } from "node:crypto";
import { changeStaffPassword, createArgon2Hasher, loadLoginPolicy, loadPasswordPolicy } from "@/modules/identity-access";
import { requireUser, startSession } from "@/lib/session";
import { getTxRunner } from "@/shared/db";

export type ChangeMyPasswordState = { error: string | null; fieldErrors: Record<string, string>; done: boolean };

const hasher = createArgon2Hasher();
function minLength(): number {
  try {
    return loadPasswordPolicy().minLength;
  } catch {
    return 12;
  }
}

/** Signed-in staff change their own password. The user id comes from the session, never from the form. */
export async function changeMyPasswordAction(_prev: ChangeMyPasswordState, formData: FormData): Promise<ChangeMyPasswordState> {
  const me = await requireUser();
  const fail = (error: string | null, fieldErrors: Record<string, string> = {}): ChangeMyPasswordState => ({ error, fieldErrors, done: false });
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!currentPassword) return fail(null, { currentPassword: "Enter your current password." });
  if (!newPassword) return fail(null, { newPassword: "Enter a new password." });

  let result;
  try {
    result = await changeStaffPassword(
      { db: getTxRunner(), hasher, loginPolicy: loadLoginPolicy() },
      { userId: me.userId, currentPassword, newPassword, confirmPassword, correlationId: randomUUID() },
    );
  } catch {
    return fail("Something went wrong and your password was not changed. Please try again.");
  }
  if (result.ok) {
    await startSession(me.userId, result.sessionVersion); // other devices are signed out; this one stays signed in
    return { error: null, fieldErrors: {}, done: true };
  }
  switch (result.code) {
    case "WRONG_CURRENT_PASSWORD": return fail(null, { currentPassword: "Your current password is not correct." });
    case "WEAK_PASSWORD": return fail(null, { newPassword: `The new password must be at least ${minLength()} characters.` });
    case "MISMATCH": return fail(null, { confirmPassword: "The two new passwords do not match." });
    case "SAME_PASSWORD": return fail(null, { newPassword: "The new password must be different from your current password." });
    case "ACCOUNT_LOCKED": return fail("Too many wrong passwords. Your account is locked for a short time. Try again later.");
    default: return fail("Your password cannot be changed right now. Contact your hospital administrator.");
  }
}
