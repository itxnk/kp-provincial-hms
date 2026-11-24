import { timingSafeEqual } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findClaimCandidate, normalizePatientCnic, patientIdentityLookupHash, startPortalClaim } from "@/modules/patient-identity";
import type { PatientOtpSender } from "../domain/patient-otp-sender";
import { patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, deliverOtp, devOtpNote, issueOtp, limitsOf, nowOf, otpSendKeys, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface ClaimPatientAccountDeps extends PatientAuthDeps {
  sender: PatientOtpSender;
}
export interface ClaimPatientAccountInput {
  cnic: unknown;
  /** YYYY-MM-DD. Second factor: the CNIC alone is not enough to claim a hospital record. */
  dateOfBirth: unknown;
  clientKey?: string;
  correlationId: string;
}
/**
 * Same answer whether or not anything matched (no hint that a CNIC or date of birth is on file). INVALID_INPUT is about the SHAPE of the two values only.
 * After `ok`, the patient continues with the normal code check (`otp/verify`), then `auth/set-password`, exactly like registration.
 */
export type ClaimPatientAccountResult =
  | { ok: true; otpValidSeconds: number; resendCooldownSeconds: number }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Claiming a portal account for a patient the HOSPITAL created (report 3.1, roadmap PA-9). A code goes ONLY when ALL of these hold: the CNIC belongs to a
 * hospital-created record (not a self-registered one) with no portal account (or an unfinished claim), the date of birth typed matches the record, and a phone
 * is on file. The code goes to the phone ON FILE, never to a number the caller typed. Every other case gets the same answer and no message, so the
 * screen cannot be used to find out who is a patient. A successful start moves the record to PENDING; the normal verify and set-password steps finish it.
 * Limits are the same as registration (by client, and cooldown plus hourly limit by CNIC hash).
 */
export async function claimPatientAccount(deps: ClaimPatientAccountDeps, input: ClaimPatientAccountInput): Promise<ClaimPatientAccountResult> {
  const cnic = normalizePatientCnic(input.cnic);
  const dob = typeof input.dateOfBirth === "string" ? input.dateOfBirth.trim() : "";
  if (!cnic || !ISO_DATE.test(dob) || Number.isNaN(Date.parse(dob))) return { ok: false, code: "INVALID_INPUT" };
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");
  const answer = { ok: true, otpValidSeconds: deps.policy.otpValidSeconds, resendCooldownSeconds: deps.policy.otpResendCooldownSeconds } as const;

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:claim:client:${input.clientKey}`, l.registerPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    ...otpSendKeys(deps.policy, "REGISTRATION", hashHex),
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.claim.request", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  const toSend = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      devOtpNote(`claim code NOT sent: ${reasonCode}`);
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.claim.request", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return null;
    };
    const c = await findClaimCandidate(tx, deps.keys, cnic);
    if (!c) return deny("UNKNOWN_IDENTIFIER", null);
    if (c.selfRegistered) return deny("SELF_REGISTERED", c.patientId);
    // Claimable: no portal account yet, or a claim that was started and never finished (PENDING without a password).
    const open = c.portalStatus === null || (c.portalStatus === "PENDING" && !(await patientHasCredential(tx, c.patientId)));
    if (!open) return deny(`PORTAL_${c.portalStatus ?? "NONE"}`, c.patientId);
    if (!c.dateOfBirth) return deny("NO_DATE_OF_BIRTH_ON_FILE", c.patientId);
    if (!c.phoneE164) return deny("NO_PHONE_ON_FILE", c.patientId);
    if (!same(c.dateOfBirth, dob)) return deny("DATE_OF_BIRTH_MISMATCH", c.patientId);

    if (c.portalStatus === null && !(await startPortalClaim(tx, c.patientId, now))) return deny("CLAIM_RACE", c.patientId);
    const issued = await issueOtp(tx, deps, { patientId: c.patientId, phoneE164: c.phoneE164, purpose: "REGISTRATION", now });
    if (!issued.sent) return deny(issued.reason, c.patientId);
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.claim.request", resourceType: "Patient", resourceId: c.patientId, outcome: "SUCCESS", changeSummary: { portalStatus: "PENDING" } },
    });
    return { patientId: c.patientId, message: issued.message };
  });

  // A delivery failure is audited and logged inside deliverOtp but NEVER shown: an error that appears only when an account matched would tell the caller
  // the account exists (report 3.1, 3.7, 3.8). The caller always gets the same answer.
  if (toSend) await deliverOtp(deps, toSend.message, toSend.patientId, input.correlationId);
  return answer;
}
