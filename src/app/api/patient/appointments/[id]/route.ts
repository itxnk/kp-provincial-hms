// PD-4: GET (API-06) /api/patient/appointments/:id. Thin wrapper; the rules live in the M06 module. Cancelling is PATCH .../cancel (PD-5).
import { appointmentRoute, appointmentsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = appointmentRoute("get");
export const OPTIONS = appointmentsRoute("optionsOne");
