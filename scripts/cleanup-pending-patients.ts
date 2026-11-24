// Removes abandoned patient registrations (PENDING longer than the retention period; report 3.6). Run it from a scheduler (cron, a Kubernetes CronJob):
//   npm run pa:cleanup
// Environment: DATABASE_URL (as the app) and PATIENT_PENDING_RETENTION_SECONDS (policy value, default 86400 = 24 h; a DEV value until the retention policy is
// approved, D-61). Prints counts only. Never prints a CNIC, phone or patient id.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { loadPatientAuthPolicy, runAbandonedRegistrationCleanup } from "@/modules/identity-access";
import { getTxRunner } from "@/shared/db";

async function main() {
  const { pendingRetentionSeconds } = loadPatientAuthPolicy();
  const r = await runAbandonedRegistrationCleanup(
    { db: getTxRunner() },
    { retentionSeconds: pendingRetentionSeconds, maxRounds: 1000, newCorrelationId: randomUUID },
  );
  console.log(`Removed ${r.removed} abandoned registration(s) older than ${pendingRetentionSeconds} second(s).${r.more ? " More remain: run again." : ""}`);
}

main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : "cleanup failed"); process.exit(1); });
