// PD-6: GET /api/patient/prescriptions (list). Thin wrapper; the rules live in the owning module.
import { prescriptionsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = prescriptionsRoute("list");
export const OPTIONS = prescriptionsRoute("options");
