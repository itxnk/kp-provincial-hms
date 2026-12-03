// D-93 (PROPOSED): one-time, audited backfill for privileged staff accounts that existed before C-8 role assignment enforcement.
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { TxRunner } from "@/shared/sql";
import { compareCodeUnits } from "@/shared/compare";
import { DEFAULT_ASSIGNMENT_POLICY } from "../domain/assignment-rules";
import type { AssignmentPolicy } from "../domain/assignment-rules";
import { bumpSessionVersion, lockUser, requireMfaForUser } from "../repository/assignment-repository";
import { systemContext } from "@/shared/request-context";

export interface EnforcePrivilegedMfaPolicyDeps {
  db: TxRunner;
  policy?: AssignmentPolicy;
  now?: () => Date;
}

export interface EnforcePrivilegedMfaPolicyResult {
  /** Eligible account rows visited across all batches. */
  scanned: number;
  /** Accounts newly marked mfaRequired; each is audited and has its sessions ended. */
  enabled: number;
}

/**
 * Reconciles existing assignments with IAM-002 / the approved privileged-role policy.
 * Future-dated assignments are included so the account is secured before the role becomes effective.
 * MFA is sticky: this command only turns it on and never clears it after role removal.
 * Each batch is its own transaction; rerunning after interruption is safe.
 */
export async function enforcePrivilegedMfaPolicy(
  deps: EnforcePrivilegedMfaPolicyDeps,
): Promise<EnforcePrivilegedMfaPolicyResult> {
  const now = (deps.now ?? (() => new Date()))();
  const policy = deps.policy ?? DEFAULT_ASSIGNMENT_POLICY;
  const roleCodes = [...policy.privilegedRoleCodes].sort(compareCodeUnits);
  if (roleCodes.length === 0) return { scanned: 0, enabled: 0 };

  let scanned = 0;
  let enabled = 0;
  for (;;) {
    const batch = await deps.db.transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<{ userId: string; roleCodes: string[] }[]>(
        `SELECT u."userId", array_agg(DISTINCT r."roleCode" ORDER BY r."roleCode") AS "roleCodes"
           FROM "GlobalUser" u
           JOIN "UserRoleAssignment" a ON a."userId"=u."userId"
           JOIN "Role" r ON r."roleId"=a."roleId"
          WHERE u."mfaRequired"=false
            AND r."isActive"=true
            AND r."roleCode"=ANY($1::text[])
            AND a."status"='ACTIVE'
            AND (a."validTo" IS NULL OR a."validTo">$2::timestamptz)
          GROUP BY u."userId"
          ORDER BY u."userId"
          LIMIT 500`,
        roleCodes,
        now.toISOString(),
      );

      let changed = 0;
      const ctx = systemContext(randomUUID());
      for (const row of rows) {
        // Serialize against assignRole/revokeRoleAssignment on the same account.
        if (!(await lockUser(tx, row.userId))) throw new Error("MFA policy target disappeared");
        if (!(await requireMfaForUser(tx, row.userId))) continue;
        await bumpSessionVersion(tx, row.userId);
        await recordCommandEffects(tx, ctx, {
          audit: {
            scopeType: "SYSTEM",
            actionCode: "iam.mfa.policy_enforced",
            resourceType: "GlobalUser",
            resourceId: row.userId,
            outcome: "SUCCESS",
            reasonCode: "PRIVILEGED_ROLE",
            changeSummary: { roleCodes: row.roleCodes, sessionsEnded: true, policy: "IAM-002" },
          },
        });
        changed++;
      }
      return { scanned: rows.length, enabled: changed };
    });

    scanned += batch.scanned;
    enabled += batch.enabled;
    if (batch.scanned === 0) break;
  }
  return { scanned, enabled };
}
