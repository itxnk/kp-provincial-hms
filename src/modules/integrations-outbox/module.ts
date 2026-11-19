import type { ModuleManifest } from "@/shared/module";
import { NOTIFICATION_IN_APP_CREATED } from "./events";

export const manifest: ModuleManifest = {
  id: "M18",
  slug: "integrations-outbox",
  name: "Integrations, Outbox and Notifications",
  status: "IN_PROGRESS",
  dependsOn: [], // M18 takes the caller's transaction and request context (shared types); it imports no other module
  ownedModels: ["Notification"], // PD-3. OutboxEvent and AuditEvent stay with M01's shared helpers until the M18 worker slice (not started)
  permissions: [], // integration.* codes arrive with the provider and worker slices; the patient's own notifications are scoped by the session patient id
  publishedEvents: [NOTIFICATION_IN_APP_CREATED],
};
