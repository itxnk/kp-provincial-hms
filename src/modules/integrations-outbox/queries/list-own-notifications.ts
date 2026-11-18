// PD-3 (API-12): the patient's own IN_APP notifications. Scoped by the patient id only; the id comes from the verified session, never from the request.
import type { SqlDb } from "@/shared/sql";
import { renderNotification } from "../domain/notification-templates";
import { listInAppNotifications, type ListFilter, type NotificationRow, type SortField } from "../repository/notification-repository";

/** One notification as the API shows it. `title` and `body` are null until the template wording is approved (G-5). */
export interface OwnNotification {
  notificationId: string;
  templateCode: string;
  title: string | null;
  body: string | null;
  payload: NotificationRow["payload"];
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}
export interface OwnNotificationsQuery extends ListFilter {
  sort: { field: SortField; direction: "asc" | "desc" };
  limit: number;
  offset: number;
}

export const toOwnNotification = (r: NotificationRow): OwnNotification => ({
  notificationId: r.notificationId,
  templateCode: r.templateCode,
  ...renderNotification(r.templateCode, r.payload),
  payload: r.payload,
  isRead: r.readAt !== null,
  readAt: r.readAt,
  createdAt: r.createdAt,
});

export async function listOwnNotifications(tx: SqlDb, patientId: string, q: OwnNotificationsQuery): Promise<{ items: OwnNotification[]; total: number }> {
  const filter: ListFilter = {
    ...(q.isRead !== undefined ? { isRead: q.isRead } : {}),
    ...(q.createdFrom ? { createdFrom: q.createdFrom } : {}),
    ...(q.createdBefore ? { createdBefore: q.createdBefore } : {}),
  };
  const { rows, total } = await listInAppNotifications(tx, patientId, filter, q.sort, { limit: q.limit, offset: q.offset });
  return { items: rows.map(toOwnNotification), total };
}
