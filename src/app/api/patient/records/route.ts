// PD-6: GET /api/patient/records (list). Thin wrapper; the rules live in the owning module.
import { recordsRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = recordsRoute("list");
export const OPTIONS = recordsRoute("options");
