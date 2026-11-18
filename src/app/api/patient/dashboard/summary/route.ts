// PD-7: GET /api/patient/dashboard/summary (API-01). Thin wrapper; the composition lives in src/lib/patient-portal/summary-handlers.ts.
import { summaryRoute } from "@/lib/patient-portal/server";

export const dynamic = "force-dynamic";
export const GET = summaryRoute("get");
export const OPTIONS = summaryRoute("options");
