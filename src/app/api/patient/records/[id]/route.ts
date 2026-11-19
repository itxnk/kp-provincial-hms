// PD-6: GET /api/patient/records/:id. Thin wrapper; the rules live in the owning module.
import { recordOneRoute, recordsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = recordOneRoute("records");
export const OPTIONS = recordsRoute("options");
