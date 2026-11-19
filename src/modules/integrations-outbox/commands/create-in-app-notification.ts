// PD-3: the INTERNAL way for other modules to put an IN_APP notification in a patient's inbox (appointment booked or cancelled in PD-5, and so on).
// It runs in the CALLER'S transaction, so the notification commits or rolls back together with the business change that caused it.
// validate -> insert -> audit -> outbox. Idempotent on `idempotencyKey` (pass a deterministic one from a retried command; a random one is made otherwise).
// Title and body are NOT stored: only the template code and a minimal payload (G-5, D-70). The audit and the outbox event hold ids and the template code,
// never the payload or any wording. The recipient must be a real patient: a missing one violates the foreign key and rolls the caller's transaction back.
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb } from "@/shared/sql";
import { NOTIFICATION_IN_APP_CREATED } from "../events";
import { isUuid, validateInAppNotification, type NotificationFieldError } from "../domain/notification-rules";
import type { NotificationCatalogue } from "../domain/notification-templates";
import { findByIdempotencyKey, insertInAppNotification } from "../repository/notification-repository";

export interface CreateInAppNotificationInput {
  patientId: string;
  templateCode: string;
  payload?: Record<string, unknown>;
  idempotencyKey?: string;
}
export type CreateInAppNotificationResult =
  | { ok: true; notificationId: string; created: boolean }
  | { ok: false; code: "VALIDATION"; errors: NotificationFieldError[] }
  /** The key was already used for a different notification (another patient, template or channel). */
  | { ok: false; code: "IDEMPOTENCY_CONFLICT" };

export async function createInAppNotification(
  tx: SqlDb,
  ctx: RequestContext,
  input: CreateInAppNotificationInput,
  options: { now?: () => Date; catalogue?: NotificationCatalogue } = {},
): Promise<CreateInAppNotificationResult> {
  const errors: NotificationFieldError[] = [];
  if (!isUuid(input.patientId)) errors.push({ field: "patientId", message: "This value is not valid." });
  if (input.idempotencyKey !== undefined && !isUuid(input.idempotencyKey)) errors.push({ field: "idempotencyKey", message: "This value is not valid." });
  const v = validateInAppNotification({ templateCode: input.templateCode, payload: input.payload }, options.catalogue);
  if (!v.ok) errors.push(...v.errors);
  if (errors.length > 0 || !v.ok) return { ok: false, code: "VALIDATION", errors };

  const now = (options.now ?? (() => new Date()))();
  const notificationId = randomUUID();
  const idempotencyKey = input.idempotencyKey ?? randomUUID();
  const inserted = await insertInAppNotification(tx, { notificationId, patientId: input.patientId, templateCode: input.templateCode, payload: v.payload, idempotencyKey, now });
  if (!inserted) {
    const existing = await findByIdempotencyKey(tx, idempotencyKey);
    if (existing && existing.patientId === input.patientId && existing.templateCode === input.templateCode && existing.channelCode === "IN_APP") {
      return { ok: true, notificationId: existing.notificationId, created: false };
    }
    return { ok: false, code: "IDEMPOTENCY_CONFLICT" };
  }

  await recordCommandEffects(tx, ctx, {
    audit: {
      scopeType: "PATIENT",
      actionCode: "notification.in_app.create",
      resourceType: "notification",
      resourceId: notificationId,
      outcome: "SUCCESS",
      changeSummary: { templateCode: input.templateCode, channelCode: "IN_APP", recipientPatientId: input.patientId },
    },
    outbox: {
      scopeType: "PROVINCE",
      aggregateType: "Notification",
      aggregateId: notificationId,
      eventType: NOTIFICATION_IN_APP_CREATED,
      payload: { notificationId, patientId: input.patientId, templateCode: input.templateCode },
    },
  });
  return { ok: true, notificationId, created: true };
}
