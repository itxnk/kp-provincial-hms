// Production wiring of the cron endpoint (C-2). Server-only; imported by the route file under src/app/api/internal/cron only.
import { randomUUID } from "node:crypto";
import { loadPatientAuthPolicy, runAbandonedRegistrationCleanup } from "@/modules/identity-access";
import { getTxRunner } from "@/shared/db";
import { createCleanupHandler } from "./cleanup-handler";

/** Batches per call (200 patients each). If more are still due the answer says `more: true` and the next scheduled run continues. */
export const CLEANUP_MAX_ROUNDS = 10;

// Built per request, so a bad setting gives a 500 for that call instead of breaking `next build`.
export const cleanupPost = (req: Request): Promise<Response> =>
  createCleanupHandler({
    secret: process.env.CRON_SECRET,
    run: () =>
      runAbandonedRegistrationCleanup(
        { db: getTxRunner() },
        { retentionSeconds: loadPatientAuthPolicy().pendingRetentionSeconds, maxRounds: CLEANUP_MAX_ROUNDS, newCorrelationId: randomUUID },
      ),
  }).post(req);

export const cleanupOther = (req: Request): Promise<Response> => createCleanupHandler({ secret: undefined, run: async () => ({ removed: 0, rounds: 0, more: false }) }).other(req);
