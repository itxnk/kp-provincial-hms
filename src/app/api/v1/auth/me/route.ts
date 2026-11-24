// PA-6 (D-59): GET /api/v1/auth/me. Thin wrapper; the rules live in the M01 command.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const GET = patientRoute("me");
export const OPTIONS = patientRoute("options");
