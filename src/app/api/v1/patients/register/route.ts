// PA-6 (D-59): POST /api/v1/patients/register. Thin wrapper; the rules live in the M01 command.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("register");
export const OPTIONS = patientRoute("options");
