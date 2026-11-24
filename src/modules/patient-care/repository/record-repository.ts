// SQL for PatientRecordFile reads (PD-6, D-73). Every function takes the CALLER'S transaction. The patient id AND the release gate (G-7) are always in the
// WHERE clause: a row of another patient, or one that is not released yet, can never be returned. Bound parameters only; the only text put into a
// statement is chosen from the fixed maps below.
import type { SqlDb } from "@/shared/sql";

export interface RecordRow {
  patientRecordFileId: string;
  hospitalId: string;
  authorUserId: string | null;
  recordType: string;
  recordDate: string;
  contentType: string;
  createdAt: string;
}
/** The stored file's key. Only the module and the signer ever see it. */
export interface RecordFileRow extends RecordRow {
  patientId: string;
  storageKey: string;
}
export interface RecordFilter {
  /** Upper-case record type code. */
  recordType?: string;
  authorUserId?: string;
  /** recordDate >= recordFrom */
  recordFrom?: Date;
  /** recordDate < recordBefore (exclusive) */
  recordBefore?: Date;
}
export type RecordSortField = "record_date" | "created_at";

const COLUMNS = `"patientRecordFileId","hospitalId","authorUserId","recordType","recordDate","contentType","createdAt"`;
const iso = (v: unknown): string => (v instanceof Date ? v : new Date(v as string)).toISOString();
const toRow = (r: Record<string, unknown>): RecordRow => ({
  patientRecordFileId: r.patientRecordFileId as string,
  hospitalId: r.hospitalId as string,
  authorUserId: (r.authorUserId as string | null) ?? null,
  recordType: r.recordType as string,
  recordDate: iso(r.recordDate),
  contentType: r.contentType as string,
  createdAt: iso(r.createdAt),
});
const ORDER: Record<RecordSortField, (dir: "ASC" | "DESC") => string> = {
  record_date: (d) => `"recordDate" ${d}, "patientRecordFileId" ${d}`,
  created_at: (d) => `"createdAt" ${d}, "patientRecordFileId" ${d}`,
};
/** The release gate (G-7): nothing is shown until a row is marked released, and a release time in the future is not released yet. */
const RELEASED = `"releasedToPatientAt" IS NOT NULL AND "releasedToPatientAt" <= now()`;

function where(patientId: string, f: RecordFilter): { sql: string; params: unknown[] } {
  const params: unknown[] = [patientId];
  let sql = `"patientId" = $1::uuid AND ${RELEASED}`;
  if (f.recordType !== undefined) {
    params.push(f.recordType);
    sql += ` AND "recordType" = $${params.length}::text`;
  }
  if (f.authorUserId !== undefined) {
    params.push(f.authorUserId);
    sql += ` AND "authorUserId" = $${params.length}::uuid`;
  }
  if (f.recordFrom) {
    params.push(f.recordFrom.toISOString());
    sql += ` AND "recordDate" >= $${params.length}::timestamptz`;
  }
  if (f.recordBefore) {
    params.push(f.recordBefore.toISOString());
    sql += ` AND "recordDate" < $${params.length}::timestamptz`;
  }
  return { sql, params };
}

export async function listPatientRecords(
  tx: SqlDb,
  patientId: string,
  f: RecordFilter,
  sort: { field: RecordSortField; direction: "asc" | "desc" },
  page: { limit: number; offset: number },
): Promise<{ rows: RecordRow[]; total: number }> {
  const w = where(patientId, f);
  const totalRows = await tx.$queryRawUnsafe<Array<{ total: number | bigint | string }>>(`SELECT count(*)::int AS total FROM "PatientRecordFile" WHERE ${w.sql}`, ...w.params);
  const n = w.params.length;
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "PatientRecordFile" WHERE ${w.sql} ORDER BY ${ORDER[sort.field](sort.direction === "asc" ? "ASC" : "DESC")} LIMIT $${n + 1}::int OFFSET $${n + 2}::int`,
    ...w.params,
    page.limit,
    page.offset,
  );
  return { rows: rows.map(toRow), total: Number(totalRows[0]?.total ?? 0) };
}

/** One released record of THIS patient. No row means missing, someone else's OR not released: the caller cannot tell (V1.2 s.10). */
export async function findPatientRecord(tx: SqlDb, patientId: string, patientRecordFileId: string): Promise<RecordFileRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS},"patientId","storageKey" FROM "PatientRecordFile" WHERE "patientRecordFileId" = $1::uuid AND "patientId" = $2::uuid AND ${RELEASED}`,
    patientRecordFileId,
    patientId,
  );
  const r = rows[0];
  return r ? { ...toRow(r), patientId: r.patientId as string, storageKey: r.storageKey as string } : null;
}

/**
 * Step 5 (D-86): one released record by id ALONE, for the signed-link download. There is no session here, so the patient id is not in the WHERE; the caller
 * must check the link against the patient id this returns before it reads anything. The release gate (G-7) still applies. Never use this for the patient's
 * own reads: those go through `findPatientRecord`, which always scopes by the session's patient.
 */
export async function findReleasedRecordFile(tx: SqlDb, patientRecordFileId: string): Promise<RecordFileRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS},"patientId","storageKey" FROM "PatientRecordFile" WHERE "patientRecordFileId" = $1::uuid AND ${RELEASED}`,
    patientRecordFileId,
  );
  const r = rows[0];
  return r ? { ...toRow(r), patientId: r.patientId as string, storageKey: r.storageKey as string } : null;
}
