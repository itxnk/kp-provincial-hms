import type { SqlDb } from "@/shared/sql";

export interface ResetUserRow {
  userId: string;
  fullName: string;
  email: string | null;
  accountStatus: string;
  hasActivePassword: boolean;
}

/** The account holding this CNIC (by keyed lookup hash), row-locked so concurrent requests for one person are handled one at a time. */
export async function findResetUserByIdentityHash(tx: SqlDb, lookupHash: Buffer): Promise<ResetUserRow | undefined> {
  const rows = await tx.$queryRawUnsafe<ResetUserRow[]>(
    `SELECT u."userId", u."fullName", u."email", u."accountStatus",
            EXISTS (SELECT 1 FROM "UserCredential" c WHERE c."userId" = u."userId" AND c."credentialType"='PASSWORD' AND c."credentialStatus"='ACTIVE' AND c."passwordHash" IS NOT NULL) AS "hasActivePassword"
       FROM "GlobalUser" u
      WHERE u."staffIdentityLookupHash" = decode($1::text,'hex')
      FOR UPDATE OF u`,
    lookupHash.toString("hex"),
  );
  return rows[0];
}

export interface ChallengeRow {
  oneTimeCodeChallengeId: string;
  codeHash: Buffer;
  expiresAt: Date | string;
  attemptCount: number;
}

/** Ends every open reset challenge of the person (a new request replaces the old one; a used one cannot be reused). */
export async function cancelPendingResets(tx: SqlDb, userId: string): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "OneTimeCodeChallenge" SET "status"='CANCELLED', "updatedAt"=now()
      WHERE "userId"=$1::uuid AND "purposeCode"='PASSWORD_RESET' AND "status"='PENDING'`,
    userId,
  );
}

export async function insertResetChallenge(
  tx: SqlDb,
  row: { challengeId: string; userId: string; destinationLookupHash: Buffer; codeHash: Buffer; expiresAt: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "OneTimeCodeChallenge"("oneTimeCodeChallengeId","userId","destinationLookupHash","codeHash","purposeCode","expiresAt","status","updatedAt")
     VALUES ($1::uuid,$2::uuid,decode($3::text,'hex'),decode($4::text,'hex'),'PASSWORD_RESET',$5::timestamptz,'PENDING',now())`,
    row.challengeId,
    row.userId,
    row.destinationLookupHash.toString("hex"),
    row.codeHash.toString("hex"),
    row.expiresAt.toISOString(),
  );
}

/** The newest open reset challenge of the person, row-locked. */
export async function findPendingReset(tx: SqlDb, userId: string): Promise<ChallengeRow | undefined> {
  const rows = await tx.$queryRawUnsafe<(Omit<ChallengeRow, "codeHash"> & { codeHashHex: string })[]>(
    `SELECT "oneTimeCodeChallengeId", encode("codeHash",'hex') AS "codeHashHex", "expiresAt", "attemptCount"::int AS "attemptCount"
       FROM "OneTimeCodeChallenge"
      WHERE "userId"=$1::uuid AND "purposeCode"='PASSWORD_RESET' AND "status"='PENDING'
      ORDER BY "createdAt" DESC
      LIMIT 1
      FOR UPDATE`,
    userId,
  );
  const r = rows[0];
  return r && { oneTimeCodeChallengeId: r.oneTimeCodeChallengeId, codeHash: Buffer.from(r.codeHashHex, "hex"), expiresAt: r.expiresAt, attemptCount: r.attemptCount };
}

export async function setChallengeState(tx: SqlDb, challengeId: string, status: "EXPIRED" | "LOCKED" | "VERIFIED" | "PENDING", attemptCount: number, usedAt: Date | null): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "OneTimeCodeChallenge" SET "status"=$2, "attemptCount"=$3::smallint, "usedAt"=$4::timestamptz, "updatedAt"=now() WHERE "oneTimeCodeChallengeId"=$1::uuid`,
    challengeId,
    status,
    attemptCount,
    usedAt ? usedAt.toISOString() : null,
  );
}

/** Sets the person's own new password on their newest PASSWORD credential, clears any lock, and ends all sessions (sessionVersion moves on). */
export async function applyPasswordReset(tx: SqlDb, row: { userId: string; passwordHash: string; hashAlgorithm: string; at: Date }): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "UserCredential" SET "passwordHash"=$2, "hashAlgorithm"=$3, "credentialStatus"='ACTIVE', "passwordChangedAt"=$4::timestamptz,
            "failedAttemptCount"=0, "lockedUntil"=NULL, "updatedAt"=now()
      WHERE "userCredentialId" = (SELECT "userCredentialId" FROM "UserCredential" WHERE "userId"=$1::uuid AND "credentialType"='PASSWORD' ORDER BY "createdAt" DESC LIMIT 1)`,
    row.userId,
    row.passwordHash,
    row.hashAlgorithm,
    row.at.toISOString(),
  );
  await tx.$executeRawUnsafe(`UPDATE "GlobalUser" SET "sessionVersion"="sessionVersion"+1, "updatedAt"=now() WHERE "userId"=$1::uuid`, row.userId);
}
