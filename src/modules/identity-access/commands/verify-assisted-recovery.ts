import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { SqlDb } from "@/shared/sql";
import { findPortalPatientByCnic, normalizePatientCnic, patientIdentityLookupHash } from "@/modules/patient-identity";
import { evaluateRecoveryAttempt, hashRecoveryCode, isRecoveryCodeShape } from "../domain/assisted-recovery-rules";
import { canAuthenticate } from "../domain/patient-password-rules";
import { generateOpaqueToken } from "../domain/patient-token-rules";
import { insertAssistedResetToken, lockNewestRecovery, markRecoveryUsed, recordWrongRecovery } from "../repository/assisted-recovery-repository";
import { patientHasCredential, supersedeAuthTokens } from "../repository/patient-auth-repository";
import { allowByKeys, limitsOf, nowOf, patientContext } from "./patient-auth-support";
import type { PatientAuthDeps } from "./patient-auth-support";

export type VerifyAssistedRecoveryDeps = PatientAuthDeps;
export interface VerifyAssistedRecoveryInput {
  cnic: unknown;
  code: unknown;
  clientKey?: string;
  correlationId: string;
}
/** One answer for every failure after the shape checks; the real reason is only in the audit reasonCode. */
export type VerifyAssistedRecoveryResult =
  | { ok: true; resetToken: string; expiresAt: Date }
  | { ok: false; code: "INVALID_INPUT" | "RATE_LIMITED" | "VERIFICATION_FAILED" };

const FAILED = { ok: false, code: "VERIFICATION_FAILED" } as const;

/**
 * The patient enters CNIC + the code the staff member gave them. Must be the NEWEST code of an ACTIVE account with a password, unused, unexpired,
 * not closed, within its attempt budget (the third wrong try closes it). Success spends the code and issues the same single-use RESET_PASSWORD token the
 * phone flow issues (older unused reset tokens are spent), so `resetPatientPassword` finishes the job. Nothing else changes here.
 * Limits are shared with the phone recovery check (same keys' numbers, separate counters).
 */
export async function verifyAssistedRecovery(deps: VerifyAssistedRecoveryDeps, input: VerifyAssistedRecoveryInput): Promise<VerifyAssistedRecoveryResult> {
  const cnic = normalizePatientCnic(input.cnic);
  if (!cnic || !isRecoveryCodeShape(input.code)) return { ok: false, code: "INVALID_INPUT" };
  const code = input.code;
  const now = nowOf(deps);
  const l = limitsOf(deps);
  const hashHex = patientIdentityLookupHash(deps.keys, "CNIC", cnic).toString("hex");

  const allowed = await allowByKeys(deps.limiter, [
    ...(input.clientKey ? ([[`pa:assistedv:client:${input.clientKey}`, l.forgotVerifyPerClient, l.windowSeconds]] as Array<[string, number, number]>) : []),
    [`pa:assistedv:cnic:${hashHex}`, l.forgotVerifyPerCnic, l.windowSeconds],
  ]);
  if (!allowed) {
    await deps.db.transaction((tx: SqlDb) =>
      recordCommandEffects(tx, patientContext(input.correlationId), {
        audit: { scopeType: "SYSTEM", actionCode: "patient.recovery.assisted.verify", resourceType: "Patient", outcome: "DENIED", reasonCode: "RATE_LIMITED" },
      }),
    );
    return { ok: false, code: "RATE_LIMITED" };
  }

  return deps.db.transaction(async (tx: SqlDb): Promise<VerifyAssistedRecoveryResult> => {
    const ctx = patientContext(input.correlationId);
    const deny = async (reasonCode: string, patientId: string | null) => {
      await recordCommandEffects(tx, ctx, {
        audit: { scopeType: patientId ? "PATIENT" : "SYSTEM", actionCode: "patient.recovery.assisted.verify", resourceType: "Patient", resourceId: patientId, outcome: "DENIED", reasonCode },
      });
      return FAILED;
    };
    const patient = await findPortalPatientByCnic(tx, deps.keys, cnic);
    if (!patient) return deny("UNKNOWN_IDENTIFIER", null);
    if (!canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) return deny(`PORTAL_${patient.portalStatus ?? "NONE"}`, patient.patientId);

    const row = await lockNewestRecovery(tx, patient.patientId);
    if (!row) return deny("NO_CODE", patient.patientId);
    const outcome = evaluateRecoveryAttempt(row, hashRecoveryCode(deps.keys, row.recoveryId, code), now, deps.policy);
    if (outcome.result === "WRONG") {
      await recordWrongRecovery(tx, row.recoveryId, outcome.attempts, outcome.invalidate, now);
      return deny(outcome.invalidate ? "CODE_INVALIDATED" : "BAD_CODE", patient.patientId);
    }
    if (outcome.result !== "OK") return deny(outcome.result, patient.patientId);

    await markRecoveryUsed(tx, row.recoveryId, now);
    await supersedeAuthTokens(tx, patient.patientId, "RESET_PASSWORD", now);
    const { token, hash } = generateOpaqueToken();
    const expiresAt = new Date(now.getTime() + deps.policy.resetTokenValidSeconds * 1000);
    await insertAssistedResetToken(tx, { tokenId: randomUUID(), patientId: patient.patientId, recoveryId: row.recoveryId, tokenHash: hash, createdAt: now, expiresAt });
    await recordCommandEffects(tx, ctx, {
      audit: { scopeType: "PATIENT", actionCode: "patient.recovery.assisted.verify", resourceType: "Patient", resourceId: patient.patientId, outcome: "SUCCESS", changeSummary: { recoveryId: row.recoveryId, next: "RESET_PASSWORD" } },
    });
    return { ok: true, resetToken: token, expiresAt };
  });
}
