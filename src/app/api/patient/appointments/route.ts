// PD-4/PD-5: GET (API-05) and POST (API-06, book) /api/patient/appointments. Thin wrapper; the rules live in the M06 module.
import { appointmentsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = appointmentsRoute("list");
export const POST = appointmentsRoute("book");
export const OPTIONS = appointmentsRoute("options");
