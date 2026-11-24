import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import { ValidationError } from "@/shared/errors";
import type { SqlDb } from "@/shared/sql";
import { activatePortalPatient, findPortalPatientById } from "@/modules/patient-identity";
import { PATIENT_PORTAL_ACTIVATED } from "../events";
import { PASSWORD_HASH_ALGORITHM } from "../domain/password-hasher";
import type { PasswordHasher } from "../domain/password-hasher";
import { validateNewPassword } from "../domain/patient-password-rules";
import { checkAuthToken, hashOpaqueToken, isOpaqueTokenShape } from "../domain/patient-token-rules";
import { deterministicUuid } from "../seed/seed-access-catalogue";
import { insertPatientCredential, lockAuthTokenByHash, markAuthTokenUsed, patientHasCredential } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export interface SetPatientPasswordDeps extends PatientAuthDeps {
  hasher: PasswordHasher;
}
export interface SetPatientPasswordInput {
  setupToken: unknown;
  password: unknown;
  confirmPassword: unknown;
  clientKey?: string;
  correlationId: string;
}
/**
 * INVALID_PASSWORD carries the policy message (public knowledge, never the password) and does NOT use up the token, so the patient can retry.
 * Every token problem (missing, unknown, expired, used, wrong purpose, patient not pending) is one answer, `SETUP_FAILED`; the reason is audited.
 */
export type SetPatientPasswordResult =
  | { ok: true }
  | { ok: false; code: "INVALID_PASSWORD"; field: string; message: string }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "SETUP_FAILED" };

const FAILED = { ok: false, code: "SETUP_FAILED" } as const;

/**
 * Report 3.5 steps 11-14. Requires the setup token from `verifyRegistrationOtp`: an ordinary patient id or a front-end "verified" flag is never
 * accepted. In one transaction: lock the token row, check it is a SETUP_PASSWORD token, unused and unexpired, store the Argon2id hash (one
 * credential per patient, UNIQUE), spend the token, move the patient PENDING -> ACTIVE, write audit + outbox (`patient.portal.activated`, patient id only).
 * It does NOT sign the patient in: they are sent to the login screen.
 */
export async function setPatientPassword(deps: SetPatientPasswordDeps, input: SetPatientPasswordInput): Promise<SetPatientPasswordResult> {
  if (!isOpaqueTokenShape(input.setupToken)) return { ok: false, code: "INVALID_INPUT" };
  const token = input.setupToken;
  const now = nowOf(deps);
  const l = limitsOf(deps);

  if (!(await allowByKeys(deps.limiter, input.clientKey ? [[`pa:setpw:client:${input.clientKey}`, l.setPasswordPerClient, l.windowSeconds]] : []))) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.password.set", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<SetPatientPasswordResult> => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.password.set", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const row = await lockAuthTokenByHash(tx, hashOpaqueToken(token));
    if (!row) return deny("UNKNOWN_TOKEN", null);
    const check = checkAuthToken(row, "SETUP_PASSWORD", now);
    if (check !== "OK") return deny(`TOKEN_${check}`, row.patientId);
    const patient = await findPortalPatientById(tx, deps.keys, row.patientId);
    if (!patient || patient.portalStatus !== "PENDING" || (await patientHasCredential(tx, patient.patientId))) return deny("NOT_PENDING", row.patientId);

    let password: string;
    try {
      password = validateNewPassword(input.password, input.confirmPassword, deps.policy, patient.cnic13);
    } catch (e) {
      if (e instanceof ValidationError) return { ok: false, code: "INVALID_PASSWORD", field: String(e.details?.field ?? "password"), message: e.message };
      throw e;
    }

    const passwordHash = await deps.hasher.hash(password);
    await markAuthTokenUsed(tx, row.tokenId, now);
    const inserted = await insertPatientCredential(tx, { credentialId: randomUUID(), patientId: patient.patientId, passwordHash, hashAlgorithm: PASSWORD_HASH_ALGORITHM, at: now });
    if (!inserted || !(await activatePortalPatient(tx, patient.patientId, now))) throw new Error("Patient is no longer pending"); // rolls the whole step back
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.password.set", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { portalStatus: "ACTIVE" } },
      outbox: {
        scopeType: "PROVINCE",
        aggregateType: "Patient",
        aggregateId: patient.patientId,
        eventType: PATIENT_PORTAL_ACTIVATED,
        idempotencyKey: deterministicUuid(`${PATIENT_PORTAL_ACTIVATED}:${patient.patientId}`),
        payload: { patientId: patient.patientId },
      },
    });
    return { ok: true };
  });
}
