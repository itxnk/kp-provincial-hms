// SQL for the patient login tables M01 owns: PatientOtpVerification, PatientAuthToken, PatientCredential. Every function takes the caller's transaction.
import type { SqlDb, SqlTx } from "@/shared/sql";
import type { AuthTokenPurpose } from "../domain/patient-token-rules";
import type { OtpPurpose } from "../domain/patient-otp-rules";

const buf = (v: unknown) => Buffer.from(v as Uint8Array);

/** createdAt of every OTP sent to this phone (any patient, any purpose) since `since`: the phone-level cooldown and hourly limit (report 3.4). */
export async function otpSendTimesForPhone(tx: SqlDb, phoneLookupHash: Buffer, since: Date): Promise<Date[]> {
  const rows = await tx.$queryRawUnsafe<Array<{ createdAt: string | Date }>>(
    `SELECT "createdAt" FROM "PatientOtpVerification" WHERE "phoneLookupHash" = $1::bytea AND "createdAt" > $2::timestamptz`,
    phoneLookupHash, since.toISOString(),
  );
  return rows.map((r) => new Date(r.createdAt));
}

/** "Invalidate previous OTPs when a replacement is issued": every still-open OTP of this patient and purpose is spent (isUsed, no verifiedAt). */
export async function invalidateOpenOtps(tx: SqlTx, patientId: string, purpose: OtpPurpose): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientOtpVerification" SET "isUsed" = true WHERE "patientId" = $1::uuid AND "purpose" = $2 AND "isUsed" = false`, patientId, purpose);
}

export interface NewOtp {
  otpId: string;
  patientId: string;
  phoneEncrypted: Buffer;
  phoneLookupHash: Buffer;
  otpHash: Buffer;
  purpose: OtpPurpose;
  createdAt: Date;
  expiresAt: Date;
}
export async function insertOtp(tx: SqlTx, o: NewOtp): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientOtpVerification"("patientOtpVerificationId","patientId","phoneEncrypted","phoneLookupHash","otpHash","purpose","attempts","expiresAt","isUsed","createdAt")
     VALUES ($1::uuid,$2::uuid,$3::bytea,$4::bytea,$5::bytea,$6,0,$7::timestamptz,false,$8::timestamptz)`,
    o.otpId, o.patientId, o.phoneEncrypted, o.phoneLookupHash, o.otpHash, o.purpose, o.expiresAt.toISOString(), o.createdAt.toISOString(),
  );
}

export interface OtpRecord {
  otpId: string;
  purpose: OtpPurpose;
  otpHash: Buffer;
  attempts: number;
  expiresAt: Date;
  isUsed: boolean;
}
/** The newest OTP of this patient and purpose, row-locked so two simultaneous guesses are counted one after the other. */
export async function lockNewestOtp(tx: SqlDb, patientId: string, purpose: OtpPurpose): Promise<OtpRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientOtpVerificationId" AS "otpId", "purpose", "otpHash", "attempts", "expiresAt", "isUsed"
       FROM "PatientOtpVerification" WHERE "patientId" = $1::uuid AND "purpose" = $2 ORDER BY "createdAt" DESC, "patientOtpVerificationId" LIMIT 1 FOR UPDATE`,
    patientId, purpose,
  );
  const r = rows[0];
  if (!r) return null;
  return { otpId: r.otpId as string, purpose: r.purpose as OtpPurpose, otpHash: buf(r.otpHash), attempts: Number(r.attempts), expiresAt: new Date(r.expiresAt as string | Date), isUsed: r.isUsed as boolean };
}
/** A wrong guess: count it, and spend the OTP when that was the last allowed try (report: "OTP invalidated"). */
export async function recordWrongOtp(tx: SqlTx, otpId: string, attempts: number, invalidate: boolean): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientOtpVerification" SET "attempts" = $2, "isUsed" = ("isUsed" OR $3::boolean) WHERE "patientOtpVerificationId" = $1::uuid`, otpId, attempts, invalidate);
}
export async function markOtpVerified(tx: SqlTx, otpId: string, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientOtpVerification" SET "isUsed" = true, "verifiedAt" = $2::timestamptz WHERE "patientOtpVerificationId" = $1::uuid`, otpId, at.toISOString());
}

/** A newer token replaces older unused ones of the same purpose (usedAt marks them spent so they can never work). */
export async function supersedeAuthTokens(tx: SqlTx, patientId: string, purpose: AuthTokenPurpose, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientAuthToken" SET "usedAt" = $3::timestamptz WHERE "patientId" = $1::uuid AND "purpose" = $2 AND "usedAt" IS NULL`, patientId, purpose, at.toISOString());
}
export async function insertAuthToken(
  tx: SqlTx,
  t: { tokenId: string; patientId: string; otpId: string; purpose: AuthTokenPurpose; tokenHash: Buffer; createdAt: Date; expiresAt: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientOtpVerificationId","purpose","tokenHash","expiresAt","createdAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::bytea,$6::timestamptz,$7::timestamptz)`,
    t.tokenId, t.patientId, t.otpId, t.purpose, t.tokenHash, t.expiresAt.toISOString(), t.createdAt.toISOString(),
  );
}
export interface AuthTokenRecord {
  tokenId: string;
  patientId: string;
  purpose: AuthTokenPurpose;
  expiresAt: Date;
  usedAt: Date | null;
}
/** Row-locked: two simultaneous uses of one token are decided one after the other, so the second always sees `usedAt`. */
export async function lockAuthTokenByHash(tx: SqlDb, tokenHash: Buffer): Promise<AuthTokenRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientAuthTokenId" AS "tokenId", "patientId", "purpose", "expiresAt", "usedAt" FROM "PatientAuthToken" WHERE "tokenHash" = $1::bytea FOR UPDATE`,
    tokenHash,
  );
  const r = rows[0];
  if (!r) return null;
  return { tokenId: r.tokenId as string, patientId: r.patientId as string, purpose: r.purpose as AuthTokenPurpose, expiresAt: new Date(r.expiresAt as string | Date), usedAt: r.usedAt ? new Date(r.usedAt as string | Date) : null };
}
export async function markAuthTokenUsed(tx: SqlTx, tokenId: string, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientAuthToken" SET "usedAt" = $2::timestamptz WHERE "patientAuthTokenId" = $1::uuid`, tokenId, at.toISOString());
}

export async function patientHasCredential(tx: SqlDb, patientId: string): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "PatientCredential" WHERE "patientId" = $1::uuid`, patientId);
  return rows.length > 0;
}
/** One credential per patient (UNIQUE patientId). ON CONFLICT DO NOTHING: returns false when one already exists. */
export async function insertPatientCredential(tx: SqlTx, c: { credentialId: string; patientId: string; passwordHash: string; hashAlgorithm: string; at: Date }): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `INSERT INTO "PatientCredential"("patientCredentialId","patientId","passwordHash","hashAlgorithm","passwordChangedAt","createdAt","updatedAt")
     VALUES ($1::uuid,$2::uuid,$3,$4,$5::timestamptz,$5::timestamptz,$5::timestamptz) ON CONFLICT ("patientId") DO NOTHING`,
    c.credentialId, c.patientId, c.passwordHash, c.hashAlgorithm, c.at.toISOString(),
  );
  return n === 1;
}

// ---- PA-4: login credential state, sessions and refresh tokens (D-51, D-52) ----------------------------------------------------------------
export interface CredentialRecord {
  credentialId: string;
  passwordHash: string;
  failedAttemptCount: number;
  lockedUntil: Date | null;
}
/** Row-locked: simultaneous wrong guesses on one account are counted one after the other, so none is lost and the lock cannot be skipped. */
export async function lockCredentialByPatientId(tx: SqlDb, patientId: string): Promise<CredentialRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientCredentialId" AS "credentialId", "passwordHash", "failedAttemptCount", "lockedUntil" FROM "PatientCredential" WHERE "patientId" = $1::uuid FOR UPDATE`,
    patientId,
  );
  const r = rows[0];
  return r ? { credentialId: r.credentialId as string, passwordHash: r.passwordHash as string, failedAttemptCount: Number(r.failedAttemptCount), lockedUntil: r.lockedUntil ? new Date(r.lockedUntil as string | Date) : null } : null;
}
export async function setLoginFailureState(tx: SqlTx, credentialId: string, failedAttemptCount: number, lockedUntil: Date | null): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "PatientCredential" SET "failedAttemptCount" = $2::int, "lockedUntil" = $3::timestamptz, "updatedAt" = now() WHERE "patientCredentialId" = $1::uuid`,
    credentialId, failedAttemptCount, lockedUntil ? lockedUntil.toISOString() : null,
  );
}
/** A completed sign-in: counter and lock cleared, lastLoginAt set. */
export async function setLoginSuccessState(tx: SqlTx, credentialId: string, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "PatientCredential" SET "failedAttemptCount" = 0, "lockedUntil" = NULL, "lastLoginAt" = $2::timestamptz, "updatedAt" = now() WHERE "patientCredentialId" = $1::uuid`,
    credentialId, at.toISOString(),
  );
}
/** Credential state without a lock, for the OTP login (which may clear a password lock, D-51). Locks the row so it cannot race a password attempt. */
export async function lockCredentialId(tx: SqlDb, patientId: string): Promise<string | null> {
  return (await lockCredentialByPatientId(tx, patientId))?.credentialId ?? null;
}

export async function insertPatientSession(tx: SqlTx, s: { sessionId: string; patientId: string; authMethod: "PASSWORD" | "OTP"; createdAt: Date; expiresAt: Date }): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientSession"("patientSessionId","patientId","authMethod","expiresAt","createdAt") VALUES ($1::uuid,$2::uuid,$3,$4::timestamptz,$5::timestamptz)`,
    s.sessionId, s.patientId, s.authMethod, s.expiresAt.toISOString(), s.createdAt.toISOString(),
  );
}
export async function insertRefreshToken(tx: SqlTx, t: { refreshTokenId: string; sessionId: string; tokenHash: Buffer; createdAt: Date; expiresAt: Date }): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientRefreshToken"("patientRefreshTokenId","patientSessionId","tokenHash","expiresAt","createdAt") VALUES ($1::uuid,$2::uuid,$3::bytea,$4::timestamptz,$5::timestamptz)`,
    t.refreshTokenId, t.sessionId, t.tokenHash, t.expiresAt.toISOString(), t.createdAt.toISOString(),
  );
}

export interface RefreshRecord {
  refreshTokenId: string;
  sessionId: string;
  patientId: string;
  tokenExpiresAt: Date;
  rotatedAt: Date | null;
  sessionExpiresAt: Date;
  revokedAt: Date | null;
}
/**
 * The refresh token (by the hash of what the client sent) with its session, both rows locked: two simultaneous refreshes with the same token are
 * decided one after the other, so exactly one can win; the second sees `rotatedAt` and is treated as a replay.
 */
export async function lockRefreshTokenByHash(tx: SqlDb, tokenHash: Buffer): Promise<RefreshRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT t."patientRefreshTokenId" AS "refreshTokenId", t."patientSessionId" AS "sessionId", s."patientId", t."expiresAt" AS "tokenExpiresAt",
            t."rotatedAt", s."expiresAt" AS "sessionExpiresAt", s."revokedAt"
       FROM "PatientRefreshToken" t JOIN "PatientSession" s ON s."patientSessionId" = t."patientSessionId"
      WHERE t."tokenHash" = $1::bytea FOR UPDATE OF t, s`,
    tokenHash,
  );
  const r = rows[0];
  if (!r) return null;
  const d = (v: unknown) => new Date(v as string | Date);
  return {
    refreshTokenId: r.refreshTokenId as string, sessionId: r.sessionId as string, patientId: r.patientId as string, tokenExpiresAt: d(r.tokenExpiresAt),
    rotatedAt: r.rotatedAt ? d(r.rotatedAt) : null, sessionExpiresAt: d(r.sessionExpiresAt), revokedAt: r.revokedAt ? d(r.revokedAt) : null,
  };
}
/** True only for the request that actually rotated it (the WHERE makes a second rotation of the same token impossible). */
export async function markRefreshRotated(tx: SqlTx, refreshTokenId: string, at: Date): Promise<boolean> {
  return (await tx.$executeRawUnsafe(`UPDATE "PatientRefreshToken" SET "rotatedAt" = $2::timestamptz WHERE "patientRefreshTokenId" = $1::uuid AND "rotatedAt" IS NULL`, refreshTokenId, at.toISOString())) === 1;
}
/** True when this call ended a live session (already-revoked sessions keep their first reason). */
export async function revokePatientSession(tx: SqlTx, sessionId: string, reason: string, at: Date): Promise<boolean> {
  return (await tx.$executeRawUnsafe(`UPDATE "PatientSession" SET "revokedAt" = $2::timestamptz, "revokeReason" = $3 WHERE "patientSessionId" = $1::uuid AND "revokedAt" IS NULL`, sessionId, at.toISOString(), reason)) === 1;
}
export interface SessionRecord {
  sessionId: string;
  patientId: string;
  authMethod: "PASSWORD" | "OTP";
  expiresAt: Date;
  revokedAt: Date | null;
}
export async function findPatientSession(tx: SqlDb, sessionId: string): Promise<SessionRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientSessionId" AS "sessionId", "patientId", "authMethod", "expiresAt", "revokedAt" FROM "PatientSession" WHERE "patientSessionId" = $1::uuid`,
    sessionId,
  );
  const r = rows[0];
  if (!r) return null;
  return { sessionId: r.sessionId as string, patientId: r.patientId as string, authMethod: r.authMethod as "PASSWORD" | "OTP", expiresAt: new Date(r.expiresAt as string | Date), revokedAt: r.revokedAt ? new Date(r.revokedAt as string | Date) : null };
}

// ---- PA-5: recovery (report 3.8, D-58) -----------------------------------------------------------------------------------------------------
/** A password reset: new hash, new `passwordChangedAt`, counter and lock cleared. `lastLoginAt` is NOT touched (a reset is not a sign-in). */
export async function setPatientPasswordHash(tx: SqlTx, c: { credentialId: string; passwordHash: string; hashAlgorithm: string; at: Date }): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "PatientCredential" SET "passwordHash" = $2, "hashAlgorithm" = $3, "passwordChangedAt" = $4::timestamptz,
            "failedAttemptCount" = 0, "lockedUntil" = NULL, "updatedAt" = now()
      WHERE "patientCredentialId" = $1::uuid`,
    c.credentialId, c.passwordHash, c.hashAlgorithm, c.at.toISOString(),
  );
}
/** Every session of the patient that has not been revoked (expired ones included: they are closed too, so none can ever be revived). */
export async function unrevokedSessionIds(tx: SqlDb, patientId: string): Promise<string[]> {
  const rows = await tx.$queryRawUnsafe<Array<{ sessionId: string }>>(
    `SELECT "patientSessionId" AS "sessionId" FROM "PatientSession" WHERE "patientId" = $1::uuid AND "revokedAt" IS NULL ORDER BY "createdAt" FOR UPDATE`,
    patientId,
  );
  return rows.map((r) => r.sessionId);
}


/** Of these patients, the ones with NO credential and NO session: only those can be abandoned registrations (a login credential means the setup finished). */
export async function patientsWithoutCredentialOrSession(tx: SqlDb, patientIds: string[]): Promise<string[]> {
  if (patientIds.length === 0) return [];
  const rows = await tx.$queryRawUnsafe<Array<{ patientId: string }>>(
    `SELECT p AS "patientId" FROM unnest($1::uuid[]) AS p
      WHERE NOT EXISTS (SELECT 1 FROM "PatientCredential" c WHERE c."patientId" = p)
        AND NOT EXISTS (SELECT 1 FROM "PatientSession" s WHERE s."patientId" = p)`,
    patientIds,
  );
  return rows.map((r) => r.patientId);
}

/** Deletes the setup/reset tokens and then the OTP rows of these patients (tokens reference OTP rows). Returns the number of OTP rows removed. */
export async function deleteOtpArtifacts(tx: SqlTx, patientIds: string[]): Promise<number> {
  if (patientIds.length === 0) return 0;
  await tx.$executeRawUnsafe(`DELETE FROM "PatientAuthToken" WHERE "patientId" = ANY($1::uuid[])`, patientIds);
  return tx.$executeRawUnsafe(`DELETE FROM "PatientOtpVerification" WHERE "patientId" = ANY($1::uuid[])`, patientIds);
}

// ---- C-5: phone change (D-78) --------------------------------------------------------------------------------------------------------------
/** The destination stored on an OTP row (for a PHONE_CHANGE row: the NEW number), still encrypted. */
export async function readOtpPhoneEncrypted(tx: SqlDb, otpId: string): Promise<Buffer | null> {
  const rows = await tx.$queryRawUnsafe<Array<{ phoneEncrypted: unknown }>>(`SELECT "phoneEncrypted" FROM "PatientOtpVerification" WHERE "patientOtpVerificationId" = $1::uuid`, otpId);
  return rows[0] ? buf(rows[0].phoneEncrypted) : null;
}
