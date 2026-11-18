import { recordCommandEffects } from "@/shared/audit-outbox";
import { systemContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { findAbandonedPendingPatients, removePendingPatients } from "@/modules/patient-identity";
import { deleteOtpArtifacts, patientsWithoutCredentialOrSession } from "../repository/patient-auth-repository";

export interface RemoveAbandonedRegistrationsDeps {
  db: TxRunner;
  now?: () => Date;
}
export interface RemoveAbandonedRegistrationsInput {
  /** `PatientAuthPolicy.pendingRetentionSeconds` (env PATIENT_PENDING_RETENTION_SECONDS). Report 3.6: 24 hours, "subject to the approved retention policy". At least 1 hour. */
  retentionSeconds: number;
  /** Patients handled per call; call again while `more` is true. */
  batchSize?: number;
  correlationId: string;
}
export type RemoveAbandonedRegistrationsResult = { ok: true; removed: number; more: boolean } | { ok: false; code: "INVALID_INPUT" };

export const MIN_PENDING_RETENTION_SECONDS = 3600;
export const MAX_CLEANUP_BATCH = 1000;

/**
 * Removes self-registered patients that never finished (portalStatus PENDING for longer than the retention period): their OTP rows, setup tokens, CNIC
 * identity row and patient row, in ONE transaction with one SYSTEM audit event that carries only counts. Never touches an ACTIVE or DISABLED patient, a
 * hospital-created patient (portalStatus NULL), or any patient that has a credential or a session. Safe to run often and in parallel (rows are locked
 * with SKIP LOCKED). A removed CNIC can register again; that is the point (the abandoned row would otherwise block the real owner).
 */
export async function removeAbandonedRegistrations(
  deps: RemoveAbandonedRegistrationsDeps,
  input: RemoveAbandonedRegistrationsInput,
): Promise<RemoveAbandonedRegistrationsResult> {
  const seconds = input.retentionSeconds;
  const batch = input.batchSize ?? 200;
  if (!Number.isFinite(seconds) || seconds < MIN_PENDING_RETENTION_SECONDS) return { ok: false, code: "INVALID_INPUT" }; // never "delete everything now" by a typo
  if (!Number.isInteger(batch) || batch < 1 || batch > MAX_CLEANUP_BATCH) return { ok: false, code: "INVALID_INPUT" };
  const now = (deps.now ?? (() => new Date()))();
  const cutoff = new Date(now.getTime() - seconds * 1000);

  return deps.db.transaction(async (tx: SqlDb) => {
    const locked = await findAbandonedPendingPatients(tx, cutoff, batch);
    const safe = await patientsWithoutCredentialOrSession(tx, locked);
    await deleteOtpArtifacts(tx, safe);
    const removed = await removePendingPatients(tx, safe);
    if (removed > 0) {
      await recordCommandEffects(tx, systemContext(input.correlationId), {
        audit: {
          scopeType: "SYSTEM",
          actionCode: "patient.registration.cleanup",
          resourceType: "Patient",
          outcome: "SUCCESS",
          // Counts only: no patient id, CNIC, phone or name (report 4E).
          changeSummary: { removed, retentionSeconds: seconds },
        },
      });
    }
    return { ok: true as const, removed, more: locked.length === batch };
  });
}

export interface CleanupRunResult {
  removed: number;
  rounds: number;
  /** true when the round limit was reached while more rows were still due: call again. */
  more: boolean;
}
/**
 * Calls `removeAbandonedRegistrations` repeatedly (one batch per round) until nothing is left or `maxRounds` is reached. Shared by the `pa:cleanup`
 * script and the protected cron endpoint so both behave the same. Returns counts only. Throws on an invalid retention value (a configuration fault).
 */
export async function runAbandonedRegistrationCleanup(
  deps: RemoveAbandonedRegistrationsDeps,
  input: { retentionSeconds: number; maxRounds: number; batchSize?: number; newCorrelationId: () => string },
): Promise<CleanupRunResult> {
  let removed = 0;
  let rounds = 0;
  let more = false;
  while (rounds < input.maxRounds) {
    const r = await removeAbandonedRegistrations(deps, { retentionSeconds: input.retentionSeconds, batchSize: input.batchSize, correlationId: input.newCorrelationId() });
    if (!r.ok) throw new Error(`PATIENT_PENDING_RETENTION_SECONDS must be at least ${MIN_PENDING_RETENTION_SECONDS} (one hour)`);
    rounds++;
    removed += r.removed;
    more = r.more;
    if (!r.more) break;
  }
  return { removed, rounds, more };
}
