// PD-1 (D-67): alias of POST /api/v1/auth/logout. Same handler, same command, same cookie rules (D-59).
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("logout");
export const OPTIONS = patientRoute("options");
