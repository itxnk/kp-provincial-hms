// C-6 (D-79): GET /api/patient/doctors. Thin wrapper; the rules live in the M06 module (schedules) and the handler composes the names.
import { doctorsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = doctorsRoute("list");
export const OPTIONS = doctorsRoute("options");
