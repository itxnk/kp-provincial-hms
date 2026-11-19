// PD-5: PATCH (API-07) /api/patient/appointments/:id/cancel. Thin wrapper; the rules live in the M06 module.
import { appointmentRoute, appointmentsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const PATCH = appointmentRoute("cancel");
export const OPTIONS = appointmentsRoute("optionsCancel");
