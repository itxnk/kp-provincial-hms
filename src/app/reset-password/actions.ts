"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { createArgon2Hasher, loadPasswordPolicy, resetPassword } from "@/modules/identity-access";
import { toActionFailure } from "@/lib/action-result";
import { getClientKey, getIdentityKeys, getRateLimiter, getResetPolicy } from "@/lib/staff-auth";
import { RESET_FAILED_MESSAGE, parseResetPasswordForm } from "@/lib/staff-forms";
import { getTxRunner } from "@/shared/db";

export type ResetState = { error: string | null; fieldErrors: Record<string, string[]>; reference?: string };
const hasher = createArgon2Hasher();

function minLengthOrNull(): number | null {
  try {
    return loadPasswordPolicy().minLength;
  } catch {
    return null; // a missing production setting must not take the page down; the command still enforces its own policy
  }
}

/**
 * Public, like login: no session exists and the CNIC plus the emailed code is the proof; the command checks it again. Every refusal is one
 * generic message (D-45). Success does not sign anyone in: the person signs in with the new password next.
 */
export async function resetPasswordAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const minLength = minLengthOrNull();
  const parsed = parseResetPasswordForm(formData, minLength);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.fieldErrors };
  const correlationId = randomUUID();
  try {
    const result = await resetPassword(
      { db: getTxRunner(), hasher, identityKeys: getIdentityKeys(), policy: getResetPolicy(), passwordPolicy: loadPasswordPolicy(), limiter: getRateLimiter() },
      { ...parsed.value, clientKey: await getClientKey(), correlationId },
    );
    if (!result.ok) return { error: result.code === "INVALID_INPUT" ? "Check the details and the new password." : RESET_FAILED_MESSAGE, fieldErrors: {} };
  } catch (err) {
    const failure = toActionFailure(err, { correlationId });
    return { error: failure.message, fieldErrors: {}, reference: failure.correlationId.slice(0, 8) };
  }
  redirect("/login?reason=reset");
}
