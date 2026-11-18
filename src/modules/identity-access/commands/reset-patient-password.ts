import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import { ValidationError } from "@/shared/errors";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientById } from "@/modules/patient-identity";
import { PATIENT_PASSWORD_RESET } from "../events";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { canAuthenticate, validateNewPassword } from "../domain/patient-password-rules";
import { checkAuthToken, hashOpaqueToken, isOpaqueTokenShape } from "../domain/patient-token-rules";
import { deterministicUuid } from "../seed/seed-access-catalogue";
import { lockAuthTokenByHash, lockCredentialByPatientId, markAuthTokenUsed, setPatientPasswordHash, supersedeAuthTokens, unrevokedSessionIds } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { endPatientSession } from "./patient-session-support";

export interface ResetPatientPasswordDeps extends PatientAuthDeps {
  hasher: PasswordHasher;
}
export interface ResetPatientPasswordInput {
  resetToken: unknown;
  password: unknown;
  confirmPassword: unknown;
  clientKey?: string;
  correlationId: string;
}
/**
 * INVALID_PASSWORD carries the policy message (public knowledge, never the password) and does NOT use up the token, so the patient can retry.
 * Every token problem (unknown, expired, used, wrong purpose, account no longer eligible) is ONE answer, `RESET_FAILED`; the reason is audited.
 */
export type ResetPatientPasswordResult =
  | { ok: true }
  | { ok: false; code: "INVALID_PASSWORD"; field: string; message: string }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "RESET_FAILED" };

const FAILED = { ok: false, code: "RESET_FAILED" } as const;
export const PASSWORD_RESET_REASON = "PASSWORD_RESET";

/**
 * Report 3.8 steps 7-10. Needs the RESET_PASSWORD token from `verifyForgotPasswordOtp`. In ONE transaction: lock the token row, check purpose, unused and
 * unexpired; the patient must still be ACTIVE with a credential; validate the new password; lock the credential row; store the new Argon2id hash; spend
 * the token (and any other open reset token); clear the failed-attempt counter and the lock; end EVERY unrevoked session (each with its own audit +
 * `patient.session.revoked` event, reason PASSWORD_RESET, and with a session gone its refresh tokens can no longer be used); write audit + outbox
 * (`patient.password.reset`, patient id only, one per reset). It does NOT sign the patient in: they go to the login screen.
 */
export async function resetPatientPassword(deps: ResetPatientPasswordDeps, input: ResetPatientPasswordInput): Promise<ResetPatientPasswordResult> {
  if (!isOpaqueTokenShape(input.resetToken)) return { ok: false, code: "INVALID_INPUT" };
  const token = input.resetToken;
  const now = nowOf(deps);
  const l = limitsOf(deps);

  if (!(await allowByKeys(deps.limiter, input.clientKey ? [[`pa:reset:client:${input.clientKey}`, l.resetPerClient, l.windowSeconds]] : []))) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.password.reset", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<ResetPatientPasswordResult> => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.password.reset", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const row = await lockAuthTokenByHash(tx, hashOpaqueToken(token));
    if (!row) return deny("UNKNOWN_TOKEN", null);
    const check = checkAuthToken(row, "RESET_PASSWORD", now);
    if (check !== "OK") return deny(`TOKEN_${check}`, row.patientId);
    const patient = await findPortalPatientById(tx, deps.keys, row.patientId);
    const credential = patient ? await lockCredentialByPatientId(tx, patient.patientId) : null;
    if (!patient || !credential || !canAuthenticate(patient.portalStatus, true)) return deny("NOT_ELIGIBLE", row.patientId);

    let password: string;
    try {
      password = validateNewPassword(input.password, input.confirmPassword, deps.policy, patient.cnic13);
    } catch (e) {
      if (e instanceof ValidationError) return { ok: false, code: "INVALID_PASSWORD", field: String(e.details?.field ?? "password"), message: e.message };
      throw e;
    }

    const passwordHash = await deps.hasher.hash(password);
    await markAuthTokenUsed(tx, row.tokenId, now);
    await supersedeAuthTokens(tx, patient.patientId, "RESET_PASSWORD", now);
    await setPatientPasswordHash(tx, { credentialId: credential.credentialId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    let endedSessions = 0;
    for (const sessionId of await unrevokedSessionIds(tx, patient.patientId)) {
      if (await endPatientSession(tx, ctx, { sessionId, patientId: patient.patientId, reason: PASSWORD_RESET_REASON, now })) endedSessions++;
    }
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.password.reset", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { sessionsEnded: endedSessions, lockCleared: true } },
      outbox: {
        scopeType: "PROVINCE",
        aggregateType: "Patient",
        aggregateId: patient.patientId,
        eventType: PATIENT_PASSWORD_RESET,
        // One event per reset: keyed by the spent token, not by the patient (a patient may reset more than once).
        idempotencyKey: deterministicUuid(`${PATIENT_PASSWORD_RESET}:${row.tokenId}`),
        payload: { patientId: patient.patientId },
      },
    });
    return { ok: true };
  });
}
