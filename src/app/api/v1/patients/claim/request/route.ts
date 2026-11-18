// PA-9: POST /api/v1/patients/claim/request. A hospital-created patient asks for a code (CNIC + date of birth); the code goes only to the phone on file.
import { patientRoute } from "@/lib/patient-api/server";

export const dynamic = "force-dynamic";
export const POST = patientRoute("claimRequest");
export const OPTIONS = patientRoute("options");
