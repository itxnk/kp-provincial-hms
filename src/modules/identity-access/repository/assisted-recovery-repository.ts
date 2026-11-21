// SQL for PatientAssistedRecovery (C-4, D-77). Every function takes the caller's transaction.
import type { SqlDb, SqlTx } from "@/shared/sql";
import type { RecoveryRow } from "../domain/assisted-recovery-rules";

/** Older open codes of this patient stop working the moment a new one is issued. Returns how many were closed. */
export async function invalidateOpenRecoveries(tx: SqlTx, patientId: string, at: Date): Promise<number> {
  return tx.$executeRawUnsafe(
    `UPDATE "PatientAssistedRecovery" SET "invalidatedAt" = $2::timestamptz WHERE "patientId" = $1::uuid AND "usedAt" IS NULL AND "invalidatedAt" IS NULL`,
    patientId,
    at.toISOString(),
  );
}
export async function insertRecovery(
  tx: SqlTx,
  r: { recoveryId: string; patientId: string; hospitalId: string; issuedByUserId: string; reasonCode: string; codeHash: Buffer; createdAt: Date; expiresAt: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientAssistedRecovery"("patientAssistedRecoveryId","patientId","hospitalId","issuedByUserId","reasonCode","codeHash","expiresAt","createdAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6::bytea,$7::timestamptz,$8::timestamptz)`,
    r.recoveryId, r.patientId, r.hospitalId, r.issuedByUserId, r.reasonCode, r.codeHash, r.expiresAt.toISOString(), r.createdAt.toISOString(),
  );
}
export interface RecoveryRecord extends RecoveryRow {
  recoveryId: string;
}
/** The patient's current code, row-locked, so two simultaneous attempts are decided one after the other. An open code wins over a closed one, so two codes created in the same instant can never make the closed one "current". */
export async function lockNewestRecovery(tx: SqlDb, patientId: string): Promise<RecoveryRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientAssistedRecoveryId" AS "recoveryId", "codeHash", "attempts", "expiresAt", "usedAt", "invalidatedAt"
       FROM "PatientAssistedRecovery" WHERE "patientId" = $1::uuid ORDER BY ("usedAt" IS NULL AND "invalidatedAt" IS NULL) DESC, "createdAt" DESC, "patientAssistedRecoveryId" DESC LIMIT 1 FOR UPDATE`,
    patientId,
  );
  const r = rows[0];
  if (!r) return null;
  const d = (v: unknown) => (v ? new Date(v as string | Date) : null);
  return { recoveryId: r.recoveryId as string, codeHash: r.codeHash as Buffer, attempts: Number(r.attempts), expiresAt: d(r.expiresAt)!, usedAt: d(r.usedAt), invalidatedAt: d(r.invalidatedAt) };
}
export async function recordWrongRecovery(tx: SqlTx, recoveryId: string, attempts: number, invalidate: boolean, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "PatientAssistedRecovery" SET "attempts" = $2, "invalidatedAt" = CASE WHEN $3::boolean THEN $4::timestamptz ELSE "invalidatedAt" END WHERE "patientAssistedRecoveryId" = $1::uuid`,
    recoveryId, attempts, invalidate, at.toISOString(),
  );
}
export async function markRecoveryUsed(tx: SqlTx, recoveryId: string, at: Date): Promise<void> {
  await tx.$executeRawUnsafe(`UPDATE "PatientAssistedRecovery" SET "usedAt" = $2::timestamptz WHERE "patientAssistedRecoveryId" = $1::uuid`, recoveryId, at.toISOString());
}
/** A RESET_PASSWORD token that came from a staff-issued code (no OTP row). */
export async function insertAssistedResetToken(
  tx: SqlTx,
  t: { tokenId: string; patientId: string; recoveryId: string; tokenHash: Buffer; createdAt: Date; expiresAt: Date },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientAuthToken"("patientAuthTokenId","patientId","patientAssistedRecoveryId","purpose","tokenHash","expiresAt","createdAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,'RESET_PASSWORD',$4::bytea,$5::timestamptz,$6::timestamptz)`,
    t.tokenId, t.patientId, t.recoveryId, t.tokenHash, t.expiresAt.toISOString(), t.createdAt.toISOString(),
  );
}
