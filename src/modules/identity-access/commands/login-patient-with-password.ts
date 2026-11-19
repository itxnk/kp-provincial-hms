import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import type { PasswordHasher } from "../domain/password-hasher";
import { afterFailure, afterSuccess, canAuthenticate, isLocked } from "../domain/patient-password-rules";
import { lockCredentialByPatientId, setLoginFailureState, setLoginSuccessState } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import { startPatientSession } from "./patient-session-support";
import type { PatientSessionDeps, StartedPatientSession } from "./patient-session-support";

export interface LoginPatientWithPasswordDeps extends PatientSessionDeps {
  hasher: PasswordHasher;
}
export interface LoginPatientWithPasswordInput {
  cnic: unknown;
  password: unknown;
  clientKey?: string;
  /** The caller's User-Agent for the audit trail (PD-1, V1.2 s.9). Never used for a decision. */
  userAgent?: string;
  correlationId: string;
}
/**
 * Report 3.7: ONE failure answer, `AUTHENTICATION_FAILED`, for an unknown CNIC, a PENDING, DISABLED or never-registered record, a wrong password and a
 * locked account. The real reason is only in the audit event's reasonCode. INVALID_INPUT is a shape error (public). RATE_LIMITED depends only on the
 * request (client address, CNIC hash), never on whether an account exists.
 */
export type LoginPatientWithPasswordResult =
  | ({ ok: true } & StartedPatientSession)
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "AUTHENTICATION_FAILED" };

const FAILED = { ok: false, code: "AUTHENTICATION_FAILED" } as const;
/** Technical guard against huge inputs being hashed. Not a password policy. */
const MAX_PASSWORD_LENGTH = 1024;

// Spend the same hashing time when there is nothing to verify, so response time does not reveal which CNICs exist or are active.
const decoys = new WeakMap<PasswordHasher, Promise<string>>();
async function decoyVerify(h: PasswordHasher, password: string): Promise<void> {
  let hashed = decoys.get(h);
  if (!hashed) decoys.set(h, (hashed = h.hash(randomUUID())));
  await h.verify(await hashed, password);
}

/**
 * Patient sign-in by CNIC and password (report 3.7 option 1, D-51). Order: shape checks, request throttles (BEFORE any counter, so one client cannot
 * lock many accounts or one account cheaply), then ONE transaction: find the patient, lock the credential row (simultaneous guesses are counted one
 * after the other), refuse unless ACTIVE with a credential, refuse while locked, verify the Argon2id hash, then either count the failure (5 in a row
 * lock for 15 minutes, policy-driven) or clear the counter, set lastLoginAt and create the session + refresh token. Never creates a session on failure.
 */
export async function loginPatientWithPassword(deps: LoginPatientWithPasswordDeps, input: LoginPatientWithPasswordInput): Promise<LoginPatientWithPasswordResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic || typeof input.password !== "string" || input.password.length === 0 || input.password.length > MAX_PASSWORD_LENGTH) return { ok: false, code: "INVALID_INPUT" };
  const password = input.password;
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:login:client:${input.clientKey}`, l.loginPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:login:cnic:${hashHex}`, l.loginPerCnic, l.windowSeconds],
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.login", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<LoginPatientWithPasswordResult> => {
    const ctx = patientContext(input.correlationId, { ipAddress: input.clientKey, userAgent: input.userAgent });
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.login", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) {
      await decoyVerify(deps.hasher, password);
      return deny("UNKNOWN_IDENTIFIER", null);
    }
    const cred = await lockCredentialByPatientId(tx, patient.patientId);
    if (!canAuthenticate(patient.portalStatus, !!cred)) {
      await decoyVerify(deps.hasher, password);
      return deny(patient.portalStatus === "ACTIVE" ? "NO_CREDENTIAL" : `PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);
    }
    const credential = cred!;
    if (isLocked({ failedAttemptCount: credential.failedAttemptCount, lockedUntil: credential.lockedUntil }, now)) {
      // Spend the real verification time, ignore the result, and change nothing: a locked account is neither extended nor counted.
      await deps.hasher.verify(credential.passwordHash, password);
      return deny("ACCOUNT_LOCKED", patient.patientId);
    }
    if (!(await deps.hasher.verify(credential.passwordHash, password))) {
      const next = afterFailure({ failedAttemptCount: credential.failedAttemptCount, lockedUntil: credential.lockedUntil }, now, deps.policy);
      await setLoginFailureState(tx, credential.credentialId, next.failedAttemptCount, next.lockedUntil);
      if (next.lockedUntil && next.lockedUntil.getTime() > now.getTime()) {
        await recordCommandEffects(tx, ctx, {
          audit: { scopeType: "PATIENT", actionCode: "patient.account.lock", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { lockedUntil: next.lockedUntil.toISOString() } },
        });
      }
      return deny("WRONG_PASSWORD", patient.patientId);
    }

    const cleared = afterSuccess();
    await setLoginSuccessState(tx, credential.credentialId, now);
    const session = await startPatientSession(tx, deps, { patientId: patient.patientId, method: "PASSWORD", now });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "PATIENT", actionCode: "patient.login", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", actorPatientId: patient.patientId,
        changeSummary: { method: "PASSWORD", patientSessionId: session.patientSessionId, failedAttemptCount: cleared.failedAttemptCount },
      },
    });
    return { ok: true, ...session };
  });
}
