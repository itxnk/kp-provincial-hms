import type { SqlDb, SqlTx } from "@/shared/sql";

export interface DeploymentView {
  staffDeploymentId: string;
  userId: string;
  fullName: string;
  email: string | null;
  jobTitleCode: string;
  employmentStatus: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export async function findDeploymentsForHospital(db: SqlDb, hospitalId: string, limit: number): Promise<DeploymentView[]> {
  return db.$queryRawUnsafe<DeploymentView[]>(
    `SELECT d."staffDeploymentId", d."userId", u."fullName", u."email", d."jobTitleCode", d."employmentStatus",
            to_char(d."effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom", to_char(d."effectiveTo",'YYYY-MM-DD') AS "effectiveTo"
       FROM "StaffDeployment" d JOIN "GlobalUser" u ON u."userId" = d."userId"
      WHERE d."hospitalId"=$1::uuid
      ORDER BY (d."employmentStatus"='ENDED'), u."fullName" ASC, d."effectiveFrom" DESC
      LIMIT $2`,
    hospitalId,
    limit,
  );
}

export async function userExists(db: SqlDb, userId: string): Promise<boolean> {
  return (await db.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "GlobalUser" WHERE "userId"=$1::uuid`, userId)).length > 0;
}

export async function hasOverlappingDeployment(db: SqlDb, hospitalId: string, userId: string, from: string, to: string | null): Promise<boolean> {
  const rows = await db.$queryRawUnsafe<unknown[]>(
    `SELECT 1 FROM "StaffDeployment"
      WHERE "hospitalId"=$1::uuid AND "userId"=$2::uuid AND "employmentStatus" <> 'ENDED'
        AND "effectiveFrom" <= COALESCE($4::date, 'infinity'::date) AND COALESCE("effectiveTo", 'infinity'::date) >= $3::date`,
    hospitalId, userId, from, to,
  );
  return rows.length > 0;
}

export async function insertDeployment(
  tx: SqlTx,
  r: { id: string; hospitalId: string; userId: string; jobTitleCode: string; from: string; to: string | null; actorId: string },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "StaffDeployment" ("staffDeploymentId","hospitalId","userId","jobTitleCode","employmentStatus","effectiveFrom","effectiveTo","createdByUserId","updatedByUserId","updatedAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4,'ACTIVE',$5::date,$6::date,$7::uuid,$7::uuid,now())`,
    r.id, r.hospitalId, r.userId, r.jobTitleCode, r.from, r.to, r.actorId,
  );
}

export async function lockDeployment(tx: SqlDb, hospitalId: string, id: string): Promise<{ employmentStatus: string; userId: string; effectiveFrom: string } | null> {
  const rows = await tx.$queryRawUnsafe<{ employmentStatus: string; userId: string; effectiveFrom: string }[]>(
    `SELECT "employmentStatus","userId", to_char("effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom" FROM "StaffDeployment"
      WHERE "hospitalId"=$1::uuid AND "staffDeploymentId"=$2::uuid FOR UPDATE`,
    hospitalId, id,
  );
  return rows[0] ?? null;
}

export async function setDeploymentStatus(tx: SqlTx, id: string, status: string, endDay: string | null, actorId: string): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "StaffDeployment" SET "employmentStatus"=$2, "effectiveTo"=COALESCE($3::date, "effectiveTo"), "updatedByUserId"=$4::uuid, "updatedAt"=now() WHERE "staffDeploymentId"=$1::uuid`,
    id, status, endDay, actorId,
  );
}

export interface HospitalStaffRow { userId: string; fullName: string; email: string | null; accountStatus: string }

/** People with an open role assignment at this hospital (the same test revokeSessions uses for "in scope"). */
export async function findHospitalStaff(db: SqlDb, hospitalId: string, limit: number): Promise<HospitalStaffRow[]> {
  return db.$queryRawUnsafe<HospitalStaffRow[]>(
    `SELECT DISTINCT u."userId", u."fullName", u."email", u."accountStatus"
       FROM "GlobalUser" u JOIN "UserRoleAssignment" a ON a."userId"=u."userId"
      WHERE a."scopeType"='HOSPITAL' AND a."hospitalId"=$1::uuid AND a."status" IN ('ACTIVE','PENDING')
        AND (a."validTo" IS NULL OR a."validTo" > now())
      ORDER BY u."fullName" ASC LIMIT $2`,
    hospitalId, limit,
  );
}
