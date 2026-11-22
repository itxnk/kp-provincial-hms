// BREAK-GLASS (C-8, D-85): removes one staff member's authenticator and backup codes from the server, for the case no administrator can do it in the
// portal (for example the only province administrator lost the phone). Run it ON THE SERVER by the system owner:
//   npm run staff:reset-mfa -- <CNIC>
// The person signs in with the password and sets up a new authenticator; their open sessions end. The change is audited as a SYSTEM action.
// Prints the outcome only, never a secret or code. Environment: DATABASE_URL and the staff identity keys (as the app).
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { loadStaffIdentityKeys } from "@/modules/identity-access";
import { normalizeCnic, staffIdentityLookupHash } from "@/modules/identity-access/domain/staff-identity";
import { deleteMfa } from "@/modules/identity-access/repository/mfa-repository";
import { recordCommandEffects } from "@/shared/audit-outbox";
import { getTxRunner } from "@/shared/db";
import { systemContext } from "@/shared/request-context";

async function main() {
  const cnic = normalizeCnic(process.argv[2]);
  if (!cnic) throw new Error("Usage: npm run staff:reset-mfa -- <13-digit CNIC>");
  const hash = staffIdentityLookupHash(loadStaffIdentityKeys(), cnic);
  const db = getTxRunner();
  const outcome = await db.transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<{ userId: string }[]>(`SELECT "userId" FROM "GlobalUser" WHERE "staffIdentityLookupHash" = decode($1::text,'hex') FOR UPDATE`, hash.toString("hex"));
    const userId = rows[0]?.userId;
    if (!userId) return "NOT_FOUND" as const;
    const { hadFactor } = await deleteMfa(tx, userId);
    await tx.$executeRawUnsafe(`UPDATE "GlobalUser" SET "sessionVersion" = "sessionVersion" + 1, "updatedAt" = now() WHERE "userId" = $1::uuid`, userId);
    await recordCommandEffects(tx, systemContext(randomUUID()), {
      audit: { scopeType: "SYSTEM", actionCode: "iam.mfa.reset", resourceType: "GlobalUser", resourceId: userId, outcome: "SUCCESS", reasonCode: "BREAK_GLASS", changeSummary: { hadFactor, sessionsEnded: true, via: "script" } },
    });
    return hadFactor ? ("RESET" as const) : ("NOTHING_TO_RESET" as const);
  });
  console.log(outcome === "NOT_FOUND" ? "No staff account with that CNIC." : outcome === "RESET" ? "Done: authenticator removed, sessions ended. They set up a new one at next sign-in." : "That person had no authenticator set up. Sessions were ended.");
}
main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : "reset failed"); process.exit(1); });
