// C-8 (D-85): the ONLY place that touches StaffMfaFactor and StaffMfaBackupCode (owned by M01).
import type { SqlDb } from "@/shared/sql";

export interface MfaUserRow {
  userId: string;
  fullName: string;
  email: string | null;
  accountStatus: string;
  sessionVersion: bigint | number | string;
  mfaRequired: boolean;
  userCredentialId: string;
  failedAttemptCount: number;
  lockedUntil: Date | string | null;
}
/** The person and their password credential, row-locked so attempts are counted one at a time. */
export async function lockMfaUser(tx: SqlDb, userId: string): Promise<MfaUserRow | undefined> {
  const rows = await tx.$queryRawUnsafe<MfaUserRow[]>(
    `SELECT u."userId", u."fullName", u."email", u."accountStatus", u."sessionVersion", u."mfaRequired",
            c."userCredentialId", c."failedAttemptCount", c."lockedUntil"
       FROM "GlobalUser" u
       JOIN "UserCredential" c ON c."userId" = u."userId" AND c."credentialType" = 'PASSWORD'
      WHERE u."userId" = $1::uuid
      ORDER BY c."createdAt" DESC
      LIMIT 1
      FOR UPDATE OF c`,
    userId,
  );
  return rows[0];
}

export interface MfaFactorRow { staffMfaFactorId: string; status: string; secretEncrypted: Buffer; lastUsedStep: bigint | null }
export async function findMfaFactor(tx: SqlDb, userId: string): Promise<MfaFactorRow | undefined> {
  const rows = await tx.$queryRawUnsafe<{ staffMfaFactorId: string; status: string; secretEncrypted: Uint8Array; lastUsedStep: bigint | number | string | null }[]>(
    `SELECT "staffMfaFactorId","status","secretEncrypted","lastUsedStep" FROM "StaffMfaFactor" WHERE "userId"=$1::uuid`,
    userId,
  );
  const r = rows[0];
  return r ? { staffMfaFactorId: r.staffMfaFactorId, status: r.status, secretEncrypted: Buffer.from(r.secretEncrypted), lastUsedStep: r.lastUsedStep === null ? null : BigInt(r.lastUsedStep) } : undefined;
}

/** Starts (or restarts) enrolment. Never touches an ACTIVE factor: returns false then. */
export async function upsertPendingFactor(tx: SqlDb, o: { id: string; userId: string; secretEncrypted: Buffer }): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `INSERT INTO "StaffMfaFactor"("staffMfaFactorId","userId","secretEncrypted","status","updatedAt")
     VALUES ($1::uuid,$2::uuid,decode($3::text,'hex'),'PENDING',now())
     ON CONFLICT ("userId") DO UPDATE SET "secretEncrypted"=EXCLUDED."secretEncrypted","status"='PENDING',"lastUsedStep"=NULL,"confirmedAt"=NULL,"updatedAt"=now()
     WHERE "StaffMfaFactor"."status"='PENDING'`,
    o.id, o.userId, o.secretEncrypted.toString("hex"),
  );
  return Number(n) === 1;
}
export async function activateFactor(tx: SqlDb, userId: string, step: number, at: Date): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `UPDATE "StaffMfaFactor" SET "status"='ACTIVE',"lastUsedStep"=$2::bigint,"confirmedAt"=$3::timestamptz,"updatedAt"=now() WHERE "userId"=$1::uuid AND "status"='PENDING'`,
    userId, step, at.toISOString(),
  );
  return Number(n) === 1;
}
/** Moves the replay guard forward. false when a code from this step or a later one was already accepted. */
export async function advanceLastUsedStep(tx: SqlDb, userId: string, step: number): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `UPDATE "StaffMfaFactor" SET "lastUsedStep"=$2::bigint,"updatedAt"=now() WHERE "userId"=$1::uuid AND "status"='ACTIVE' AND ("lastUsedStep" IS NULL OR "lastUsedStep" < $2::bigint)`,
    userId, step,
  );
  return Number(n) === 1;
}

export async function replaceBackupCodes(tx: SqlDb, userId: string, hashes: Buffer[]): Promise<void> {
  await tx.$executeRawUnsafe(`DELETE FROM "StaffMfaBackupCode" WHERE "userId"=$1::uuid`, userId);
  for (const h of hashes) {
    await tx.$executeRawUnsafe(
      `INSERT INTO "StaffMfaBackupCode"("staffMfaBackupCodeId","userId","codeHash") VALUES (gen_random_uuid(),$1::uuid,decode($2::text,'hex'))`,
      userId, h.toString("hex"),
    );
  }
}
/** One-time use: true only for the first caller. */
export async function consumeBackupCode(tx: SqlDb, userId: string, hash: Buffer): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `UPDATE "StaffMfaBackupCode" SET "usedAt"=now() WHERE "userId"=$1::uuid AND "codeHash"=decode($2::text,'hex') AND "usedAt" IS NULL`,
    userId, hash.toString("hex"),
  );
  return Number(n) === 1;
}
export async function countUnusedBackupCodes(tx: SqlDb, userId: string): Promise<number> {
  const rows = await tx.$queryRawUnsafe<{ n: bigint | number | string }[]>(`SELECT count(*) AS n FROM "StaffMfaBackupCode" WHERE "userId"=$1::uuid AND "usedAt" IS NULL`, userId);
  return Number(rows[0]?.n ?? 0);
}
/** Removes the factor and every backup code (admin reset). */
export async function deleteMfa(tx: SqlDb, userId: string): Promise<{ hadFactor: boolean }> {
  await tx.$executeRawUnsafe(`DELETE FROM "StaffMfaBackupCode" WHERE "userId"=$1::uuid`, userId);
  const n = await tx.$executeRawUnsafe(`DELETE FROM "StaffMfaFactor" WHERE "userId"=$1::uuid`, userId);
  return { hadFactor: Number(n) > 0 };
}
