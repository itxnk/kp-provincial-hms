import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import { evaluateOtpAttempt, hashOtp, isOtpShape } from "../domain/patient-otp-rules";
import { canAuthenticate } from "../domain/patient-password-rules";
import { generateOpaqueToken } from "../domain/patient-token-rules";
import { insertAuthToken, lockNewestOtp, markOtpVerified, patientHasCredential, recordWrongOtp, supersedeAuthTokens } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export type VerifyForgotPasswordOtpDeps = PatientAuthDeps;
export interface VerifyForgotPasswordOtpInput {
  cnic: unknown;
  code: unknown;
  clientKey?: string;
  correlationId: string;
}
/** One answer for every failure after the shape checks (D-23 style); the real reason is only in the audit reasonCode. The token is returned once, stored as a hash. */
export type VerifyForgotPasswordOtpResult =
  | { ok: true; resetToken: string; expiresAt: Date }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "VERIFICATION_FAILED" };

const FAILED = { ok: false, code: "VERIFICATION_FAILED" } as const;

/**
 * Report 3.8 steps 5-6. The code must be the NEWEST FORGOT_PASSWORD code of an ACTIVE patient with a credential, unused, unexpired, within its
 * attempt budget (the third wrong try invalidates it) and issued for FORGOT_PASSWORD (the keyed hash is bound to the row and the purpose, so a
 * registration or login code can never pass). Success spends the code and issues a short-lived, single-use RESET_PASSWORD token (hash only stored;
 * older unused reset tokens are spent). It changes nothing else: no session, no lock change, no password change.
 */
export async function verifyForgotPasswordOtp(deps: VerifyForgotPasswordOtpDeps, input: VerifyForgotPasswordOtpInput): Promise<VerifyForgotPasswordOtpResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic || !isOtpShape(input.code)) return { ok: false, code: "INVALID_INPUT" };
  const code = input.code;
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:forgotv:client:${input.clientKey}`, l.forgotVerifyPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:forgotv:cnic:${hashHex}`, l.forgotVerifyPerCnic, l.windowSeconds],
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.password.forgot.verify", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<VerifyForgotPasswordOtpResult> => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.password.forgot.verify", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (!canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) return deny(`PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);

    const otp = await lockNewestOtp(tx, patient.patientId, "FORGOT_PASSWORD");
    if (!otp) return deny("NO_OTP", patient.patientId);
    const outcome = evaluateOtpAttempt(otp, "FORGOT_PASSWORD", hashOtp(deps.keys, otp.otpId, "FORGOT_PASSWORD", code), now, deps.policy);
    if (outcome.result === "WRONG") {
      await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);
      return deny(outcome.invalidate ? "OTP_INVALIDATED" : "BAD_CODE", patient.patientId);
    }
    if (outcome.result !== "OK") return deny(outcome.result, patient.patientId);

    await markOtpVerified(tx, otp.otpId, now);
    await supersedeAuthTokens(tx, patient.patientId, "RESET_PASSWORD", now);
    const { token, hash } = generateOpaqueToken();
    const expiresAt = new Date(now.getTime() + deps.policy.resetTokenValidSeconds * 1000);
    await insertAuthToken(tx, { tokenId: randomUUID(), patientId: patient.patientId, otpId: otp.otpId, purpose: "RESET_PASSWORD", tokenHash: hash, createdAt: now, expiresAt });
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.password.forgot.verify", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { purpose: "FORGOT_PASSWORD", next: "RESET_PASSWORD" } },
    });
    return { ok: true, resetToken: token, expiresAt };
  });
}
