// PA-9: POST /api/v1/patients/claim/verify. The code check of a claim is the registration code check (same purpose, same limits); this route is its alias.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("otpVerify");
export const OPTIONS = patientRoute("options");
