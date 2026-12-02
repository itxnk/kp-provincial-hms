// D-93 (PROPOSED): run after the approved IAM-002 role policy is adopted, to secure existing privileged staff accounts.
import "dotenv/config";
import { enforcePrivilegedMfaPolicy } from "@/modules/identity-access";
import { getTxRunner } from "@/shared/db";

async function main() {
  const result = await enforcePrivilegedMfaPolicy({ db: getTxRunner() });
  console.log(`MFA policy reconciliation complete: ${result.enabled} account(s) enabled; ${result.scanned} account(s) examined.`);
}

main().then(() => process.exit(0), (e) => {
  console.error(e instanceof Error ? e.message : "MFA policy reconciliation failed");
  process.exit(1);
});
