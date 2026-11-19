"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requestPasswordReset } from "@/modules/identity-access";
import { toActionFailure } from "@/lib/action-result";
import { getClientKey, getIdentityKeys, getRateLimiter, getResetCodeSender, getResetPolicy } from "@/lib/staff-auth";
import { TOO_MANY_REQUESTS_MESSAGE, parseForgotPasswordForm } from "@/lib/staff-forms";
import { getTxRunner } from "@/shared/db";

export type ForgotState = { error: string | null; notice: string | null; fieldErrors: Record<string, string[]>; reference?: string };

/**
 * Public, like login. Thin wrapper: the command decides everything and answers the same way whether or not an account matches (D-45),
 * so the screen says only "if an account matches, a code was sent". Success moves on to the reset screen.
 */
export async function forgotPasswordAction(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const parsed = parseForgotPasswordForm(formData);
  if (!parsed.ok) return { error: null, notice: null, fieldErrors: parsed.fieldErrors };
  const correlationId = randomUUID();
  try {
    const result = await requestPasswordReset(
      { db: getTxRunner(), identityKeys: getIdentityKeys(), policy: getResetPolicy(), sender: getResetCodeSender(), limiter: getRateLimiter() },
      { cnic: parsed.value.cnic, clientKey: await getClientKey(), correlationId },
    );
    if (!result.ok) {
      if (result.code === "RATE_LIMITED") return { error: TOO_MANY_REQUESTS_MESSAGE, notice: null, fieldErrors: {} };
      return { error: null, notice: null, fieldErrors: { cnic: ["Enter 13 digits, with or without dashes."] } };
    }
  } catch (err) {
    const failure = toActionFailure(err, { correlationId });
    return { error: failure.message, notice: null, fieldErrors: {}, reference: failure.correlationId.slice(0, 8) };
  }
  redirect(`/reset-password?sent=1`);
}
