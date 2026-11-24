// C-2: POST /api/internal/cron/pa-cleanup. Called by a scheduler with the CRON_SECRET header; removes abandoned patient registrations (report 3.6).
// Not part of the patient API: no CORS headers, no session. See docs/ROADMAP-M01-COMPLETION.md (C-2) for how to schedule it.
import { cleanupOther, cleanupPost } from "@/lib/cron/server";

export const dynamic = "force-dynamic";
export const POST = cleanupPost;
export const GET = cleanupOther;
export const PUT = cleanupOther;
export const PATCH = cleanupOther;
export const DELETE = cleanupOther;
