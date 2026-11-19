import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import { evaluateOtpAttempt, hashOtp, isOtpShape } from "../domain/patient-otp-rules";
import { canAuthenticate } from "../domain/patient-password-rules";
import { lockCredentialByPatientId, lockNewestOtp, markOtpVerified, recordWrongOtp, setLoginSuccessState } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import { startPatientSession } from "./patient-session-support";
import type { PatientSessionDeps, StartedPatientSession } from "./patient-session-support";

export type VerifyPatientLoginOtpDeps = PatientSessionDeps;
export interface VerifyPatientLoginOtpInput {
  cnic: unknown;
  code: unknown;
  clientKey?: string;
  userAgent?: string;
  correlationId: string;
}
/** Like the password login: every failure after the shape checks is ONE answer; the real reason is only in the audit reasonCode. */
export type VerifyPatientLoginOtpResult =
  | ({ ok: true } & StartedPatientSession)
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "AUTHENTICATION_FAILED" };

const FAILED = { ok: false, code: "AUTHENTICATION_FAILED" } as const;

/**
 * Report 3.7 option 2, steps 3-4. The code must be the NEWEST LOGIN OTP of an ACTIVE patient with a credential, unused, unexpired, within its attempt
 * budget (3 wrong tries invalidate it) and issued for LOGIN (the keyed hash is bound to the row and the purpose, so a registration or recovery code
 * can never pass). The row is locked, so simultaneous guesses are counted one after the other. Success spends the OTP, clears any password lock and
 * failed-attempt counter (D-51, PROPOSED: a code sent to the registered phone is a separate factor), and creates a session with authMethod OTP.
 */
export async function verifyPatientLoginOtp(deps: VerifyPatientLoginOtpDeps, input: VerifyPatientLoginOtpInput): Promise<VerifyPatientLoginOtpResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic || !isOtpShape(input.code)) return { ok: false, code: "INVALID_INPUT" };
  const code = input.code;
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:loginotpv:client:${input.clientKey}`, l.loginOtpVerifyPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:loginotpv:cnic:${hashHex}`, l.loginOtpVerifyPerCnic, l.windowSeconds],
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.login.otp.verify", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<VerifyPatientLoginOtpResult> => {
    const ctx = patientContext(input.correlationId, { ipAddress: input.clientKey, userAgent: input.userAgent });
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.login.otp.verify", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    // Lock order is always credential row, then OTP row, like the password login, so the two never wait on each other in a circle.
    const cred = await lockCredentialByPatientId(tx, patient.patientId);
    if (!canAuthenticate(patient.portalStatus, !!cred)) return deny(`PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);

    const otp = await lockNewestOtp(tx, patient.patientId, "LOGIN");
    if (!otp) return deny("NO_OTP", patient.patientId);
    const outcome = evaluateOtpAttempt(otp, "LOGIN", hashOtp(deps.keys, otp.otpId, "LOGIN", code), now, deps.policy);
    if (outcome.result === "WRONG") {
      await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);
      return deny(outcome.invalidate ? "OTP_INVALIDATED" : "BAD_CODE", patient.patientId);
    }
    if (outcome.result !== "OK") return deny(outcome.result, patient.patientId);

    await markOtpVerified(tx, otp.otpId, now);
    await setLoginSuccessState(tx, cred!.credentialId, now);
    const session = await startPatientSession(tx, deps, { patientId: patient.patientId, method: "OTP", now });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "PATIENT", actionCode: "patient.login", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", actorPatientId: patient.patientId,
        changeSummary: { method: "OTP", patientSessionId: session.patientSessionId, clearedLock: !!cred!.lockedUntil || cred!.failedAttemptCount > 0 },
      },
    });
    return { ok: true, ...session };
  });
}
