// POST /api/patient/profile/phone/verify (C-5, D-78): change the mobile number with a code sent to the NEW number. Thin wrapper; the rules live in M01.
import { profilePhoneRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const POST = profilePhoneRoute("phoneVerify");
export const OPTIONS = profilePhoneRoute("optionsPhone");
