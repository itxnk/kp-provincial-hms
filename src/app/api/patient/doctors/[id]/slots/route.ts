// C-6 (D-79): GET /api/patient/doctors/:id/slots?from=&to=. Thin wrapper; the rules live in the M06 module.
import { doctorSlotsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = doctorSlotsRoute("slots");
export const OPTIONS = doctorSlotsRoute("options");
