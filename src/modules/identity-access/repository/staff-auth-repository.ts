import type { SqlDb } from "@/shared/sql";

export interface StaffCredentialRow {
  userId: string;
  accountStatus: string;
  sessionVersion: bigint | number | string;
  mfaRequired: boolean;
  userCredentialId: string;
  passwordHash: string | null;
  credentialStatus: string;
  failedAttemptCount: number;
  lockedUntil: Date | string | null;
  passwordChangedAt: Date | string | null;
  /** When the credential was created: the start of the temporary-password window for a new account (D-44). */
  issuedAt: Date | string;
}

/** Newest PASSWORD credential for the person holding this CNIC (keyed lookup hash, D-44), row-locked so concurrent attempts update the counter one at a time. */
export async function findStaffCredentialByIdentityHash(tx: SqlDb, lookupHash: Buffer): Promise<StaffCredentialRow | undefined> {
  const rows = await tx.$queryRawUnsafe<StaffCredentialRow[]>(
    `SELECT u."userId", u."accountStatus", u."sessionVersion", u."mfaRequired",
            c."userCredentialId", c."passwordHash", c."credentialStatus", c."failedAttemptCount", c."lockedUntil",
            c."passwordChangedAt", c."createdAt" AS "issuedAt"
       FROM "GlobalUser" u
       JOIN "UserCredential" c ON c."userId" = u."userId" AND c."credentialType" = 'PASSWORD'
      WHERE u."staffIdentityLookupHash" = decode($1::text,'hex')
      ORDER BY c."createdAt" DESC
      LIMIT 1
      FOR UPDATE OF c`,
    lookupHash.toString("hex"),
  );
  return rows[0];
}

export async function setAttemptState(tx: SqlDb, credentialId: string, failedAttemptCount: number, lockedUntil: Date | null) {
  await tx.$executeRawUnsafe(
    `UPDATE "UserCredential" SET "failedAttemptCount"=$2::int, "lockedUntil"=$3::timestamptz, "updatedAt"=now() WHERE "userCredentialId"=$1::uuid`,
    credentialId,
    failedAttemptCount,
    lockedUntil ? lockedUntil.toISOString() : null,
  );
}

export async function markLoggedIn(tx: SqlDb, userId: string, at: Date) {
  await tx.$executeRawUnsafe(
    `UPDATE "GlobalUser" SET "lastLoginAt"=$2::timestamptz, "updatedAt"=now() WHERE "userId"=$1::uuid`,
    userId,
    at.toISOString(),
  );
}

export interface SessionUserRow {
  userId: string;
  fullName: string;
  accountStatus: string;
  sessionVersion: bigint | number | string;
}

export async function findUserForSession(tx: SqlDb, userId: string): Promise<SessionUserRow | undefined> {
  const rows = await tx.$queryRawUnsafe<SessionUserRow[]>(
    `SELECT "userId","fullName","accountStatus","sessionVersion" FROM "GlobalUser" WHERE "userId"=$1::uuid`,
    userId,
  );
  return rows[0];
}
