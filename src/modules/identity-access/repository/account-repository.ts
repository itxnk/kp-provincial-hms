import type { SqlDb } from "@/shared/sql";

/** True when any account already uses the email, in any letter case (login compares lower-cased emails). */
export async function emailTaken(tx: SqlDb, email: string): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "GlobalUser" WHERE lower("email") = $1 LIMIT 1`, email);
  return rows.length > 0;
}

/** True when an account already holds this CNIC (compared by the keyed lookup hash; the raw CNIC is never queried). */
export async function staffIdentityTaken(tx: SqlDb, lookupHash: Buffer): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "GlobalUser" WHERE "staffIdentityLookupHash" = decode($1::text,'hex') LIMIT 1`, lookupHash.toString("hex"));
  return rows.length > 0;
}

/**
 * Inserts the account in status INVITED unless the email or the CNIC is already used. One statement with no conflict target, so
 * two concurrent creates that clash on either unique value end with one row and one conflict, without a failed statement aborting
 * the transaction. Returns false when a unique value exists. The bytes travel as hex text so every driver handles them the same.
 */
export async function insertInvitedUser(
  tx: SqlDb,
  row: { userId: string; fullName: string; email: string; staffIdentityEncrypted: Buffer; staffIdentityLookupHash: Buffer },
): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<{ userId: string }[]>(
    `INSERT INTO "GlobalUser"("userId","fullName","email","staffIdentityEncrypted","staffIdentityLookupHash","accountStatus","updatedAt")
     VALUES ($1::uuid,$2,$3,decode($4::text,'hex'),decode($5::text,'hex'),'INVITED',now())
     ON CONFLICT DO NOTHING
     RETURNING "userId"`,
    row.userId,
    row.fullName,
    row.email,
    row.staffIdentityEncrypted.toString("hex"),
    row.staffIdentityLookupHash.toString("hex"),
  );
  return rows.length > 0;
}

/** The temporary password: a PASSWORD credential in RESET_REQUIRED whose hash is of the generated password. No raw password is stored. */
export async function insertInviteCredential(
  tx: SqlDb,
  row: { userCredentialId: string; userId: string; secretHash: string; hashAlgorithm: string; createdAt: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "UserCredential"("userCredentialId","userId","credentialType","passwordHash","hashAlgorithm","credentialStatus","createdAt","updatedAt")
     VALUES ($1::uuid,$2::uuid,'PASSWORD',$3,$4,'RESET_REQUIRED',$5::timestamptz,now())`,
    row.userCredentialId,
    row.userId,
    row.secretHash,
    row.hashAlgorithm,
    row.createdAt.toISOString(),
  );
}

export interface InviteRow {
  userId: string;
  accountStatus: string;
  userCredentialId: string;
  passwordHash: string | null;
  credentialStatus: string;
  passwordChangedAt: Date | string | null;
  failedAttemptCount: number;
  lockedUntil: Date | string | null;
  issuedAt: Date | string;
}

/** Newest PASSWORD credential for the person holding this CNIC (keyed lookup hash, D-44), row-locked so concurrent activations are handled one at a time. */
export async function findInviteByIdentityHash(tx: SqlDb, lookupHash: Buffer): Promise<InviteRow | undefined> {
  const rows = await tx.$queryRawUnsafe<InviteRow[]>(
    `SELECT u."userId", u."accountStatus", c."userCredentialId", c."passwordHash", c."credentialStatus", c."passwordChangedAt",
            c."failedAttemptCount", c."lockedUntil", c."createdAt" AS "issuedAt"
       FROM "GlobalUser" u
       JOIN "UserCredential" c ON c."userId" = u."userId" AND c."credentialType" = 'PASSWORD'
      WHERE u."staffIdentityLookupHash" = decode($1::text,'hex')
      ORDER BY c."createdAt" DESC
      LIMIT 1
      FOR UPDATE OF c, u`,
    lookupHash.toString("hex"),
  );
  return rows[0];
}

/** Sets the person's own password and activates the account; ends any open session (there is none, but the version moves on). */
export async function completeActivation(
  tx: SqlDb,
  row: { userId: string; userCredentialId: string; passwordHash: string; hashAlgorithm: string; at: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "UserCredential" SET "passwordHash"=$2, "hashAlgorithm"=$3, "credentialStatus"='ACTIVE', "passwordChangedAt"=$4::timestamptz,
            "failedAttemptCount"=0, "lockedUntil"=NULL, "updatedAt"=now()
      WHERE "userCredentialId"=$1::uuid`,
    row.userCredentialId,
    row.passwordHash,
    row.hashAlgorithm,
    row.at.toISOString(),
  );
  await tx.$executeRawUnsafe(
    `UPDATE "GlobalUser" SET "accountStatus"='ACTIVE', "sessionVersion"="sessionVersion"+1, "updatedAt"=now() WHERE "userId"=$1::uuid`,
    row.userId,
  );
}
