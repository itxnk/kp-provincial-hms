// C-4 (D-77): POST /api/v1/auth/assisted-recovery/verify. Thin wrapper; the rules live in the M01 command.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("assistedVerify");
export const OPTIONS = patientRoute("options");
