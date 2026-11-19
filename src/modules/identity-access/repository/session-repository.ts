import type { SqlDb } from "@/shared/sql";

/** Role codes of the person's open (ACTIVE or PENDING, not ended) assignments, optionally only at one hospital. */
export async function findOpenRoleCodes(db: SqlDb, userId: string, now: Date, hospitalId?: string): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ roleCode: string }[]>(
    `SELECT DISTINCT r."roleCode"
       FROM "UserRoleAssignment" a JOIN "Role" r ON r."roleId" = a."roleId"
      WHERE a."userId"=$1::uuid AND a."status" IN ('ACTIVE','PENDING')
        AND (a."validTo" IS NULL OR a."validTo" > $2::timestamptz)
        AND ($3::uuid IS NULL OR (a."scopeType"='HOSPITAL' AND a."hospitalId"=$3::uuid))`,
    userId,
    now.toISOString(),
    hospitalId ?? null,
  );
  return rows.map((r) => r.roleCode);
}

export interface SecurityEventRow {
  auditEventId: string;
  occurredAt: Date;
  actionCode: string;
  outcome: string;
  reasonCode: string | null;
  scopeType: string;
  hospitalId: string | null;
  actorUserId: string | null;
  resourceType: string;
  resourceId: string | null;
}

/**
 * Identity events (`iam.*`) that concern one person: they were the actor, the resource, or named in the change summary.
 * `hospitalId` limits the result to one hospital's events; null means no limit (province authority).
 */
export async function findSecurityEvents(db: SqlDb, userId: string, hospitalId: string | null, limit: number): Promise<SecurityEventRow[]> {
  return db.$queryRawUnsafe<SecurityEventRow[]>(
    `SELECT "auditEventId","occurredAt","actionCode","outcome","reasonCode","scopeType","hospitalId","actorUserId","resourceType","resourceId"
       FROM "AuditEvent"
      WHERE "actionCode" LIKE 'iam.%'
        AND ("actorUserId"=$1::uuid OR ("resourceType"='GlobalUser' AND "resourceId"=$1::uuid) OR "changeSummary"->>'userId' = $1::text)
        AND ($2::uuid IS NULL OR "hospitalId"=$2::uuid)
      ORDER BY "occurredAt" DESC, "auditEventId"
      LIMIT $3::int`,
    userId,
    hospitalId,
    limit,
  );
}
