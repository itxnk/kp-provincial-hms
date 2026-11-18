# M18 Integrations, Outbox and Notifications

Spec: `docs/modules/M18-*.md`. Status and next task: `docs/PROGRESS.md`.
Layout: domain/ commands/ queries/ repository/ events.ts permissions.ts module.ts index.ts (see docs/ARCHITECTURE.md).

Built so far (PD-3, D-62, D-70): `Notification` (channel IN_APP) with `readAt`; `listOwnNotifications`, `markNotificationRead`, `markAllNotificationsRead` (the patient's own, scoped by the session patient id);
`createInAppNotification(tx, ctx, input)`, the internal call for other modules (runs in the CALLER'S transaction, idempotent on `idempotencyKey`, audit + outbox `notification.in_app.created`).
Title and body are NOT stored: a template code and a minimal payload are. The template catalogue (`domain/notification-templates.ts`) holds one synthetic template with wording TBD (G-5).
Not built: provider adapters, the outbox worker, SMS / e-mail / push delivery, `OutboxEvent` ownership (still used through the shared helpers).
