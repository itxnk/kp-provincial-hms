// POST /api/patient/profile/password: a signed-in patient changes their own password (current password required). Thin wrapper; the rules live in M01.
import { profilePasswordRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const POST = profilePasswordRoute("changePassword");
export const OPTIONS = profilePasswordRoute("optionsPassword");
