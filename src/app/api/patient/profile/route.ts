// PD-2: GET (API-02) and PATCH (API-03) /api/patient/profile. Thin wrapper; the rules live in the M03 module.
import { profileRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = profileRoute("get");
export const PATCH = profileRoute("patch");
export const OPTIONS = profileRoute("options");
