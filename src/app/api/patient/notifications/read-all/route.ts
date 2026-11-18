// PD-3: PATCH (API-14) /api/patient/notifications/read-all. Idempotent. Thin wrapper; the rules live in the M18 module.
import { notificationsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const PATCH = notificationsRoute("markAllRead");
export const OPTIONS = notificationsRoute("optionsWrite");
