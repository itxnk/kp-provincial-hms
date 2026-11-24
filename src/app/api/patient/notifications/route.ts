// PD-3: GET (API-12) /api/patient/notifications. Thin wrapper; the rules live in the M18 module.
import { notificationsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = notificationsRoute("list");
export const OPTIONS = notificationsRoute("optionsList");
