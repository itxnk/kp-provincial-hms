import { recordCommandEffects } from "@/shared/audit-outbox";
import { ValidationError } from "@/shared/errors";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientById } from "@/modules/patient-identity";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { afterFailure, afterSuccess, canAuthenticate, isLocked, validateNewPassword } from "../domain/patient-password-rules";
import { lockCredentialByPatientId, setLoginFailureState, setPatientPasswordHash, unrevokedSessionIds } from "../repository/patient-auth-repository";
import { nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";
import { endPatientSession } from "./patient-session-support";

export interface ChangePatientPasswordDeps extends PatientAuthDeps {
  hasher: PasswordHasher;
}
export interface ChangePatientPasswordInput {
  /** From the verified session, never from the request body. */
  patientId: string;
  /** The session the patient is using now: it stays signed in, every other session ends. */
  patientSessionId: string;
  currentPassword: unknown;
  password: unknown;
  confirmPassword: unknown;
  correlationId: string;
}
export type ChangePatientPasswordResult =
  | { ok: true; otherSessionsEnded: number }
  | { ok: false; code: "WRONG_CURRENT_PASSWORD" | "SAME_PASSWORD" | "ACCOUNT_LOCKED" | "NOT_AVAILABLE" }
  | { ok: false; code: "INVALID_PASSWORD"; field: string; message: string };

const MAX_PASSWORD_LENGTH = 1024;

/**
 * A signed-in patient changes their own password. They must give the CURRENT password (a stolen open session alone is not enough); wrong guesses count
 * towards the same lock as sign-in. The new password follows the same rules as registration and must differ from the old one. On success every OTHER
 * session of the patient ends (this one stays), and audit is written (patient id only, never a password).
 */
export async function changePatientPassword(deps: ChangePatientPasswordDeps, input: ChangePatientPasswordInput): Promise<ChangePatientPasswordResult> {
  const now = nowOf(deps);
  if (typeof input.currentPassword !== "string" || input.currentPassword.length === 0 || input.currentPassword.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, code: "WRONG_CURRENT_PASSWORD" };
  }
  const current = input.currentPassword;

  return deps.db.transaction(async (tx: SqlDb): Promise<ChangePatientPasswordResult> => {
    const ctx = patientContext(input.correlationId);
    const audit = (outcome: "SUCCESS" | "DENIED", reasonCode?: string, changeSummary?: Record<string, unknown>) =>
      recordCommandEffects(tx, ctx, {
        audit: { scopeType: "PATIENT", actionCode: "patient.password.change", resourceType: "Patient", resourceId: input.patientId, outcome, ...(reasonCode ? { reasonCode } : {}), ...(changeSummary ? { changeSummary } : {}) },
      });

    const patient = await findPortalPatientById(tx, deps.keys, input.patientId);
    const credential = patient ? await lockCredentialByPatientId(tx, patient.patientId) : null;
    if (!patient || !credential || !canAuthenticate(patient.portalStatus, true)) {
      await audit("DENIED", "NOT_ELIGIBLE");
      return { ok: false, code: "NOT_AVAILABLE" };
    }
    if (isLocked({ failedAttemptCount: credential.failedAttemptCount, lockedUntil: credential.lockedUntil }, now)) {
      await audit("DENIED", "ACCOUNT_LOCKED");
      return { ok: false, code: "ACCOUNT_LOCKED" };
    }
    if (!(await deps.hasher.verify(credential.passwordHash, current))) {
      const next = afterFailure({ failedAttemptCount: credential.failedAttemptCount, lockedUntil: credential.lockedUntil }, now, deps.policy);
      await setLoginFailureState(tx, credential.credentialId, next.failedAttemptCount, next.lockedUntil);
      await audit("DENIED", "WRONG_CURRENT_PASSWORD");
      return { ok: false, code: "WRONG_CURRENT_PASSWORD" };
    }

    let password: string;
    try {
      password = validateNewPassword(input.password, input.confirmPassword, deps.policy, patient.cnic13);
    } catch (e) {
      if (e instanceof ValidationError) return { ok: false, code: "INVALID_PASSWORD", field: String(e.details?.field ?? "password"), message: e.message };
      throw e;
    }
    if (password === current) return { ok: false, code: "SAME_PASSWORD" };

    const passwordHash = await deps.hasher.hash(password);
    await setPatientPasswordHash(tx, { credentialId: credential.credentialId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    const cleared = afterSuccess();
    await setLoginFailureState(tx, credential.credentialId, cleared.failedAttemptCount, cleared.lockedUntil);
    let ended = 0;
    for (const sessionId of await unrevokedSessionIds(tx, patient.patientId)) {
      if (sessionId === input.patientSessionId) continue;
      if (await endPatientSession(tx, ctx, { sessionId, patientId: patient.patientId, reason: "PASSWORD_CHANGED", now })) ended++;
    }
    await audit("SUCCESS", undefined, { otherSessionsEnded: ended });
    return { ok: true, otherSessionsEnded: ended };
  });
}
