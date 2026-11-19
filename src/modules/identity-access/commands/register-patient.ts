import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { DEV_REGISTRATION_RULES, createPendingPatient, findPortalPatientByCnic, patientIdentityLookupHash, validateRegistration } from "@/modules/patient-identity";
import type { RegistrationInput, RegistrationRules } from "@/modules/patient-identity";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, deliverOtp, devOtpNote, issueOtp, limitsOf, nowOf, otpSendKeys, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface RegisterPatientDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
  rules?: RegistrationRules;
}
export interface RegisterPatientInput extends RegistrationInput {
  clientKey?: string;
  correlationId: string;
}
/**
 * `ok: true` means only "the request was accepted": the SAME answer (and the same numbers) whether the CNIC is new or already registered (D-50),
 * so the screen can always say "enter the code we sent". INVALID_INPUT lists field NAMES only. RATE_LIMITED depends on the CNIC hash and the client,
 * never on whether a patient exists.
 */
export type RegisterPatientResult =
  | { ok: true; otpValidSeconds: number; resendCooldownSeconds: number }
  | { ok: false; code: "INVALID_INPUT"; invalidFields: string[] }
  | { ok: false; code: "RATE_LIMITED" }
  | { ok: false; code: "CNIC_ALREADY_REGISTERED" }
  | { ok: false; code: "HOSPITAL_RECORD_EXISTS" }
  | { ok: false; code: "OTP_COOLDOWN"; retryAfterSeconds: number }
  | { ok: false; code: "OTP_SEND_FAILED" };

/**
 * Report 3.5 steps 4-7. Validates everything server-side, then in ONE transaction creates the PENDING patient (CNIC encrypted + keyed hash, phone
 * encrypted + hash, nothing in the clear), issues the registration OTP and writes the audit event. The OTP goes out through the sender after
 * the commit. No session is created and no password exists yet. An existing CNIC creates nothing and sends nothing (the phone supplied is never
 * trusted to claim a record, report 3.1); the caller sees the normal answer. The registered patient's real owner is helped by PA-9, not here.
 * Known limit: the work done differs slightly for a new CNIC (timing); sending through an outbox queue (M18) would remove it.
 */
export async function registerPatient(deps: RegisterPatientDeps, input: RegisterPatientInput): Promise<RegisterPatientResult> {
  const now = nowOf(deps);
  const v = validateRegistration(input, deps.rules ?? DEV_REGISTRATION_RULES, now);
  if (!v.ok) return { ok: false, code: "INVALID_INPUT", invalidFields: v.invalidFields };
  const { value } = v;
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", value.cnic13).toString("hex");
  const answer = { ok: true, otpValidSeconds: deps.policy.otpValidSeconds, resendCooldownSeconds: deps.policy.otpResendCooldownSeconds } as const;

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:register:client:${input.clientKey}`, l.registerPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:register:cnic:${hashHex}`, l.registerPerCnic, l.windowSeconds],
    ...otpSendKeys(deps.policy, "REGISTRATION", hashHex),
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.registration.start", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  const outcome = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId);
    const created = await createPendingPatient(tx, deps.keys, value, now);
    if (!created.created) {
      // One CNIC, one patient. The ONLY exception is the person who started this very registration and never finished it: same CNIC AND the same phone
      // as on file (PENDING, no password). They get a new code at that phone; the name and details already on file are NOT overwritten.
      // Anyone else (different phone, or an account that is already active) is refused, so a second person can never take over or duplicate a CNIC.
      const existing = await findPortalPatientByCnic(tx, deps.keys, value.cnic13);
      const unfinishedByThisPerson =
        !!existing && existing.portalStatus === "PENDING" && !!existing.phoneE164 && existing.phoneE164 === value.phoneE164 && !(await patientHasCredential(tx, existing.patientId));
      if (existing && existing.portalStatus === null) {
        // The hospital already has this person on file: they claim the record instead of creating a second one.
        await recordCommandEffects(tx, ctx, {
          audit: { scopeType: "SYSTEM", actionCode: "patient.registration.start", resourceType: "Patient", outcome: "DENIED", reasonCode: "HOSPITAL_RECORD_EXISTS" },
        });
        return { kind: "HOSPITAL" } as const;
      }
      if (!existing || !unfinishedByThisPerson) {
        await recordCommandEffects(tx, ctx, {
          audit: { scopeType: "SYSTEM", actionCode: "patient.registration.start", resourceType: "Patient", outcome: "DENIED", reasonCode: "IDENTITY_EXISTS" },
        });
        return { kind: "EXISTS" } as const;
      }
      const resumed = await issueOtp(tx, deps, { patientId: existing.patientId, phoneE164: existing.phoneE164!, purpose: "REGISTRATION", now });
      if (!resumed.sent) {
        devOtpNote(`registration code NOT sent: ${resumed.reason}`);
        return { kind: "WAIT", reason: resumed.reason, retryAfterSeconds: resumed.retryAfterSeconds } as const;
      }
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.registration.resume", resourceType: "Patient", resourceId: existing.patientId, outcome: "SUCCESS", changeSummary: { portalStatus: "PENDING" } },
      });
      return { kind: "SEND", patientId: existing.patientId, message: resumed.message } as const;
    }
    const issued = await issueOtp(tx, deps, { patientId: created.patientId, phoneE164: value.phoneE164, purpose: "REGISTRATION", now });
    if (!issued.sent) devOtpNote(`registration code NOT sent: ${issued.reason}`);
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "PATIENT",
        actionCode: "patient.registration.start",
        resourceType: "Patient",
        resourceId: created.patientId,
        outcome: "SUCCESS",
        // Names and codes only: no CNIC, phone, address or code (report 4E).
        changeSummary: { portalStatus: "PENDING", codeSent: issued.sent, ...(issued.sent ? {} : { withheldBecause: issued.reason }) },
      },
    });
    return issued.sent
      ? ({ kind: "SEND", patientId: created.patientId, message: issued.message } as const)
      : ({ kind: "WAIT", reason: issued.reason, retryAfterSeconds: issued.retryAfterSeconds } as const);
  });

  // Owner decision: tell the caller plainly that this CNIC is already registered (this deliberately reveals that a CNIC exists, unlike D-50).
  if (outcome.kind === "HOSPITAL") return { ok: false, code: "HOSPITAL_RECORD_EXISTS" };
  if (outcome.kind === "EXISTS") return { ok: false, code: "CNIC_ALREADY_REGISTERED" };
  // The code was NOT sent (cooldown or hourly limit on this phone): say so, never pretend it went out. The patient row is kept, so "Resend" works later.
  if (outcome.kind === "WAIT") return outcome.reason === "COOLDOWN" ? { ok: false, code: "OTP_COOLDOWN", retryAfterSeconds: outcome.retryAfterSeconds } : { ok: false, code: "RATE_LIMITED" };

  if (!(await deliverOtp(deps, outcome.message, outcome.patientId, input.correlationId))) return { ok: false, code: "OTP_SEND_FAILED" };
  return answer;
}
