import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import { evaluateOtpAttempt, hashOtp, isOtpShape } from "../domain/patient-otp-rules";
import { generateOpaqueToken } from "../domain/patient-token-rules";
import { insertAuthToken, lockNewestOtp, markOtpVerified, patientHasCredential, recordWrongOtp, supersedeAuthTokens } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { randomUUID } from "node:crypto";

export type VerifyRegistrationOtpDeps = PatientAuthDeps;
export interface VerifyRegistrationOtpInput {
  cnic: unknown;
  code: unknown;
  clientKey?: string;
  correlationId: string;
}
/**
 * Like login (D-23): every failure after the shape checks is ONE answer, `VERIFICATION_FAILED`; the real reason (wrong code, expired, used, too many
 * tries, unknown CNIC, not pending) is only in the audit event's reasonCode. The token is returned once and exists afterwards only as a hash.
 */
export type VerifyRegistrationOtpResult =
  | { ok: true; setupToken: string; expiresAt: Date }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "VERIFICATION_FAILED" };

const FAILED = { ok: false, code: "VERIFICATION_FAILED" } as const;

/**
 * Report 3.5 steps 8-10. The code must be the NEWEST registration OTP of that pending patient, unused, unexpired, within its attempt budget and
 * issued for REGISTRATION (the keyed hash is bound to the OTP row and the purpose, so a login or recovery code can never pass). Each wrong guess is
 * counted and the third invalidates the OTP. Success spends the OTP (single use) and issues a short-lived single-use SETUP_PASSWORD token
 * (hash only stored); it does NOT create a session. OTP proves control of a phone, not identity (report 3.2): the patient stays PENDING.
 */
export async function verifyRegistrationOtp(deps: VerifyRegistrationOtpDeps, input: VerifyRegistrationOtpInput): Promise<VerifyRegistrationOtpResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic || !isOtpShape(input.code)) return { ok: false, code: "INVALID_INPUT" };
  const code = input.code;
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:verify:client:${input.clientKey}`, l.verifyPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:verify:cnic:${hashHex}`, l.verifyPerCnic, l.windowSeconds],
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.otp.verify", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<VerifyRegistrationOtpResult> => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.otp.verify", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (patient.portalStatus !== "PENDING" || (await patientHasCredential(tx, patient.patientId))) return deny("NOT_PENDING", patient.patientId);

    const otp = await lockNewestOtp(tx, patient.patientId, "REGISTRATION");
    if (!otp) return deny("NO_OTP", patient.patientId);
    const outcome = evaluateOtpAttempt(otp, "REGISTRATION", hashOtp(deps.keys, otp.otpId, "REGISTRATION", code), now, deps.policy);
    if (outcome.result === "WRONG") {
      await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);
      return deny(outcome.invalidate ? "OTP_INVALIDATED" : "BAD_CODE", patient.patientId);
    }
    if (outcome.result !== "OK") return deny(outcome.result, patient.patientId);

    await markOtpVerified(tx, otp.otpId, now);
    await supersedeAuthTokens(tx, patient.patientId, "SETUP_PASSWORD", now);
    const { token, hash } = generateOpaqueToken();
    const expiresAt = new Date(now.getTime() + deps.policy.setupTokenValidSeconds * 1000);
    await insertAuthToken(tx, { tokenId: randomUUID(), patientId: patient.patientId, otpId: otp.otpId, purpose: "SETUP_PASSWORD", tokenHash: hash, createdAt: now, expiresAt });
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.otp.verify", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { purpose: "REGISTRATION", next: "SETUP_PASSWORD" } },
    });
    return { ok: true, setupToken: token, expiresAt };
  });
}
