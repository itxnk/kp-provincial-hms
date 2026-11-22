"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { confirmStaffMfaEnrolment, verifyStaffMfa } from "@/modules/identity-access";
import { clearMfaChallenge, readMfaChallenge } from "@/lib/mfa-challenge";
import { startSession } from "@/lib/session";
import { getClientKey, getStaffMfaDeps } from "@/lib/staff-auth";

export type MfaState = { error: string | null };
export type EnrolState = { error: string | null; backupCodes: string[] | null };

const BAD_INPUT = "Enter the 6-digit code from your authenticator app, or one of your backup codes.";
// One message for every refusal: it never says whether the code was wrong, reused, or the account is blocked.
const GENERIC = "That code is not correct, or sign-in is temporarily blocked. If this continues, contact your administrator.";

/** Every later sign-in: authenticator code or one backup code. Thin wrapper; all rules live in the M01 command. */
export async function verifyMfaAction(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const token = await readMfaChallenge();
  if (!token) redirect("/login?reason=ended");
  const result = await verifyStaffMfa(getStaffMfaDeps(), { challengeToken: token, code: String(formData.get("code") ?? ""), clientKey: await getClientKey(), correlationId: randomUUID() });
  if (!result.ok) {
    if (result.code === "CHALLENGE_INVALID") { await clearMfaChallenge(); redirect("/login?reason=ended"); }
    return { error: result.code === "INVALID_INPUT" ? BAD_INPUT : GENERIC };
  }
  await startSession(result.userId, result.sessionVersion);
  await clearMfaChallenge();
  redirect("/");
}

/** First sign-in: the person types the first code from the new authenticator. On success they are signed in and see their backup codes once. */
export async function confirmEnrolAction(_prev: EnrolState, formData: FormData): Promise<EnrolState> {
  const token = await readMfaChallenge();
  if (!token) redirect("/login?reason=ended");
  const result = await confirmStaffMfaEnrolment(getStaffMfaDeps(), { challengeToken: token, code: String(formData.get("code") ?? ""), clientKey: await getClientKey(), correlationId: randomUUID() });
  if (!result.ok) {
    if (result.code === "CHALLENGE_INVALID") { await clearMfaChallenge(); redirect("/login?reason=ended"); }
    return { error: result.code === "INVALID_INPUT" ? "Enter the 6-digit code shown in your authenticator app." : GENERIC, backupCodes: null };
  }
  await startSession(result.userId, result.sessionVersion);
  await clearMfaChallenge();
  return { error: null, backupCodes: result.backupCodes };
}
