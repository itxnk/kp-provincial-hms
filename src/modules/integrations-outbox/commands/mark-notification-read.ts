// PD-3 (API-13): a patient marks ONE of their notifications read. Missing and someone else's are the same answer (NOT_FOUND, V1.2 s.10): ownership is
// part of the UPDATE's WHERE, so a foreign row is never even read. Idempotent: a second call keeps the first read time and still succeeds.
// No audit and no outbox event: V1.2 s.9 lists the audited actions and this is not one of them (D-70).
import type { SqlDb, TxRunner } from "@/shared/sql";
import { isUuid } from "../domain/notification-rules";
import { markInAppRead } from "../repository/notification-repository";
import { toOwnNotification, type OwnNotification } from "../queries/list-own-notifications";

export interface MarkReadDeps {
  db: TxRunner;
  now?: () => Date;
}
export type MarkNotificationReadResult =
  /** `patientId` is the owner of the returned row, so the HTTP layer can re-check it (defence in depth). It is not part of the API answer. */
  | { ok: true; patientId: string; notification: OwnNotification }
  | { ok: false; code: "NOT_FOUND" };

export async function markNotificationRead(deps: MarkReadDeps, input: { patientId: string; notificationId: string }): Promise<MarkNotificationReadResult> {
  if (!isUuid(input.notificationId) || !isUuid(input.patientId)) return { ok: false, code: "NOT_FOUND" };
  const now = (deps.now ?? (() => new Date()))();
  return deps.db.transaction(async (tx: SqlDb): Promise<MarkNotificationReadResult> => {
    const row = await markInAppRead(tx, input.patientId, input.notificationId, now);
    return row ? { ok: true, patientId: row.patientId, notification: toOwnNotification(row) } : { ok: false, code: "NOT_FOUND" };
  });
}
