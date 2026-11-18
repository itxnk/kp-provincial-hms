// PD-6: GET /api/patient/prescriptions/:id. Thin wrapper; the rules live in the owning module.
import { recordOneRoute, prescriptionsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = recordOneRoute("prescriptions");
export const OPTIONS = prescriptionsRoute("options");
