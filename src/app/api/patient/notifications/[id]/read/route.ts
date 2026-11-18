// PD-3: PATCH (API-13) /api/patient/notifications/:id/read. Thin wrapper; the rules live in the M18 module.
import { notificationReadRoute, notificationsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const PATCH = notificationReadRoute();
export const OPTIONS = notificationsRoute("optionsWrite");
