/**
 * PUBLIC API of M18 Integrations, Outbox and Notifications.
 * Only this file may be imported from outside the module. Export commands, queries and types here.
 * Built so far (PD-3, D-62, D-70): the Notification table (IN_APP channel) and the patient's own notification commands. The provider adapters, the outbox
 * worker and SMS/e-mail/push delivery are NOT built.
 */
export { manifest } from "./module";
export { NOTIFICATION_IN_APP_CREATED } from "./events";

// Internal API for other modules (runs in the caller's transaction).
export { createInAppNotification } from "./commands/create-in-app-notification";
export type { CreateInAppNotificationInput, CreateInAppNotificationResult } from "./commands/create-in-app-notification";

// The patient's own notifications (used by src/lib/patient-portal/notifications-handlers.ts).
export { listOwnNotifications } from "./queries/list-own-notifications";
export type { OwnNotification, OwnNotificationsQuery } from "./queries/list-own-notifications";
export { markNotificationRead } from "./commands/mark-notification-read";
export type { MarkNotificationReadResult, MarkReadDeps } from "./commands/mark-notification-read";
export { markAllNotificationsRead } from "./commands/mark-all-notifications-read";
export type { MarkAllNotificationsReadResult, MarkAllReadDeps } from "./commands/mark-all-notifications-read";

export { NOTIFICATION_TEMPLATES, renderNotification } from "./domain/notification-templates";
export type { NotificationTemplate, NotificationCatalogue } from "./domain/notification-templates";
export { validateInAppNotification, isUuid, PAYLOAD_LIMITS } from "./domain/notification-rules";
export type { NotificationPayload, NotificationFieldError, NotificationValidation } from "./domain/notification-rules";
