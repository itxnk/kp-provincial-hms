// PA-6 (D-59): POST /api/v1/auth/refresh. Thin wrapper; the rules live in the M01 command.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("refresh");
export const OPTIONS = patientRoute("options");
