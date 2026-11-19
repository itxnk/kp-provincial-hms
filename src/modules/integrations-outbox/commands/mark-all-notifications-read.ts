// PD-3 (API-14): a patient marks ALL their unread notifications read. Idempotent (V1.2 s.8): nothing unread is still a success with `updated: 0`.
// No audit and no outbox event (V1.2 s.9 does not list it, D-70).
import type { SqlDb, TxRunner } from "@/shared/sql";
import { isUuid } from "../domain/notification-rules";
import { markAllInAppRead } from "../repository/notification-repository";

export interface MarkAllReadDeps {
  db: TxRunner;
  now?: () => Date;
}
export type MarkAllNotificationsReadResult = { ok: true; updated: number } | { ok: false; code: "NOT_FOUND" };

export async function markAllNotificationsRead(deps: MarkAllReadDeps, input: { patientId: string }): Promise<MarkAllNotificationsReadResult> {
  if (!isUuid(input.patientId)) return { ok: false, code: "NOT_FOUND" };
  const now = (deps.now ?? (() => new Date()))();
  return deps.db.transaction(async (tx: SqlDb) => ({ ok: true as const, updated: await markAllInAppRead(tx, input.patientId, now) }));
}
