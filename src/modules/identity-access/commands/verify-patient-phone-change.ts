// C-5 (D-78, closes G-10): step 2. The code must be the NEWEST PHONE_CHANGE code of this patient (unused, unexpired, within its tries). On success, in ONE
// transaction: the code is spent, M03 writes the new phone, every OTHER session ends (this one stays), an in-app notice is written, and audit + outbox
// are recorded. After commit a notice goes to the OLD number (best effort: a failed send is audited and never undoes the change).
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb } from "@/shared/sql";
import { changePatientPhone, decryptPatientField, findPortalPatientById } from "@/modules/patient-identity";
import type { PatientNoticeSender } from "../domain/patient-notice-sender";
import { maskPhone } from "../domain/patient-notice-sender";
import { evaluateOtpAttempt, hashOtp, isOtpShape } from "../domain/patient-otp-rules";
import { lockNewestOtp, markOtpVerified, readOtpPhoneEncrypted, recordWrongOtp, unrevokedSessionIds } from "../repository/patient-auth-repository";
import { deterministicUuid } from "../seed/seed-access-catalogue";
import { nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { endPatientSession } from "./patient-session-support";

/** Writes the patient's in-app notice inside the caller's transaction (M18, injected by the wiring so M01 imports no other module). */
export type PhoneChangeNotifyFn = (tx: SqlDb, ctx: RequestContext, input: { patientId: string; templateCode: string; payload: Record<string, string | number | boolean>; idempotencyKey: string }) => Promise<unknown>;

export interface VerifyPatientPhoneChangeDeps extends PatientAuthDeps {
  noticeSender: PatientNoticeSender;
  /** Optional: without it no in-app notice is written. */
  notify?: PhoneChangeNotifyFn;
}
export interface VerifyPatientPhoneChangeInput {
  /** From the verified session, never from the request body. */
  patientId: string;
  /** The session in use: it stays signed in, every other session of the patient ends. */
  patientSessionId: string;
  code: unknown;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export type VerifyPatientPhoneChangeResult =
  | { ok: true; otherSessionsEnded: number }
  /** The code was the wrong one (the try is counted). */
  | { ok: false; code: "INVALID_CODE" }
  /** Expired, used, out of tries, replaced, or nothing pending: ask for a new code. */
  | { ok: false; code: "CODE_UNAVAILABLE" | "NOT_AVAILABLE" };

export async function verifyPatientPhoneChange(deps: VerifyPatientPhoneChangeDeps, input: VerifyPatientPhoneChangeInput): Promise<VerifyPatientPhoneChangeResult> {
  if (!isOtpShape(input.code)) return { ok: false, code: "INVALID_CODE" };
  const code = input.code;
  const now = nowOf(deps);
  const client = { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null };

  const done = await deps.db.transaction(async (tx: SqlDb) => {
    const ctx = patientContext(input.correlationId, client);
    const deny = async (reasonCode: string, result: VerifyPatientPhoneChangeResult) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.phone.change.verify", resourceType: "profile", resourceId: input.patientId, outcome: "DENIED", actorPatientId: input.patientId, reasonCode },
      });
      return { result, notice: null };
    };
    const patient = await findPortalPatientById(tx, deps.keys, input.patientId);
    if (!patient || patient.portalStatus !== "ACTIVE") return deny("NOT_ELIGIBLE", { ok: false, code: "NOT_AVAILABLE" });

    const otp = await lockNewestOtp(tx, patient.patientId, "PHONE_CHANGE");
    if (!otp) return deny("NO_PENDING_CODE", { ok: false, code: "CODE_UNAVAILABLE" });
    const outcome = evaluateOtpAttempt(otp, "PHONE_CHANGE", hashOtp(deps.keys, otp.otpId, "PHONE_CHANGE", code), now, deps.policy);
    if (outcome.result === "WRONG") {
      await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);
      return deny(outcome.invalidate ? "OTP_INVALIDATED" : "BAD_CODE", { ok: false, code: "INVALID_CODE" });
    }
    if (outcome.result !== "OK") return deny(outcome.result, { ok: false, code: "CODE_UNAVAILABLE" });

    const blob = await readOtpPhoneEncrypted(tx, otp.otpId);
    if (!blob) return deny("NO_PENDING_NUMBER", { ok: false, code: "CODE_UNAVAILABLE" });
    const newPhone = decryptPatientField(deps.keys, blob);

    await markOtpVerified(tx, otp.otpId, now);
    const changed = await changePatientPhone(tx, deps.keys, { patientId: patient.patientId, newPhoneE164: newPhone, correlationId: input.correlationId, ipAddress: client.ipAddress, userAgent: client.userAgent, now });
    if (!changed.ok) throw new Error("phone change refused by the owner module"); // rolls everything back, including the spent code
    let ended = 0;
    for (const sessionId of await unrevokedSessionIds(tx, patient.patientId)) {
      if (sessionId === input.patientSessionId) continue;
      if (await endPatientSession(tx, ctx, { sessionId, patientId: patient.patientId, reason: "PHONE_CHANGED", now })) ended++;
    }
    if (deps.notify && changed.changed) {
      await deps.notify(tx, ctx, { patientId: patient.patientId, templateCode: "PHONE_NUMBER_CHANGED", payload: {}, idempotencyKey: deterministicUuid(`patient.phone.changed:${otp.otpId}`) });
    }
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.phone.change.verify", resourceType: "profile", resourceId: input.patientId, outcome: "SUCCESS", actorPatientId: input.patientId, changeSummary: { otherSessionsEnded: ended, changed: changed.changed } },
    });
    return { result: { ok: true, otherSessionsEnded: ended } as const, notice: changed.changed && changed.previousPhoneE164 ? { old: changed.previousPhoneE164, newMasked: maskPhone(newPhone) } : null };
  });

  if (done.notice) {
    try {
      await deps.noticeSender.send({ kind: "PHONE_CHANGED", phone: done.notice.old, newPhoneMasked: done.notice.newMasked, at: now });
    } catch (e) {
      console.error(`[patient notice] delivery failed (PHONE_CHANGED): ${e instanceof Error ? e.message : "unknown error"}`);
      await deps.db.transaction((tx: SqlDb) =>
        recordCommandEffects(tx, patientContext(input.correlationId, client), {
          audit: { scopeType: "PATIENT", actionCode: "patient.notice.delivery", resourceType: "Patient", resourceId: input.patientId, outcome: "FAILURE", reasonCode: "DELIVERY_FAILED", actorPatientId: input.patientId },
        }),
      );
    }
  }
  return done.result;
}
