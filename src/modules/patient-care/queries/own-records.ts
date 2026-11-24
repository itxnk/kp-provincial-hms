// PD-6 (API-08, API-09, D-73): the patient's own RELEASED records across every hospital, scoped by the session's patient id only (D-65).
// The list carries no file link: V1.2 s.5 asks for a fresh link whenever the patient views or downloads, so the link comes with the one record (API-09).
import type { SqlDb } from "@/shared/sql";
import type { FileUrlSigner } from "../domain/file-url-signer";
import { findPatientRecord, listPatientRecords, type RecordRow, type RecordSortField } from "../repository/record-repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One record as the module returns it: no patient id and no storage key. `authorUserId` lets the caller look up the doctor's name. */
export interface OwnRecord {
  recordId: string;
  /** Record type code, upper case (the list of types is clinical policy and stays open, G-3). */
  type: string;
  recordDate: string;
  contentType: string;
  createdAt: string;
  hospitalId: string;
  authorUserId: string | null;
}
export interface OwnRecordFile {
  /** Short-lived signed link, 15 minutes, new on every call. */
  url: string;
  expiresAt: string;
  contentType: string;
}
const toOwnRecord = (r: RecordRow): OwnRecord => ({
  recordId: r.patientRecordFileId,
  type: r.recordType,
  recordDate: r.recordDate,
  contentType: r.contentType,
  createdAt: r.createdAt,
  hospitalId: r.hospitalId,
  authorUserId: r.authorUserId,
});

export interface OwnRecordsQuery {
  /** Matched case-insensitively against the type code. */
  type?: string;
  /** The doctor's user id (the API's `doctor_id`). */
  doctorId?: string;
  recordFrom?: Date;
  recordBefore?: Date;
  sort: { field: RecordSortField; direction: "asc" | "desc" };
  limit: number;
  offset: number;
}

export async function listOwnRecords(tx: SqlDb, patientId: string, q: OwnRecordsQuery): Promise<{ items: OwnRecord[]; total: number }> {
  const { rows, total } = await listPatientRecords(
    tx,
    patientId,
    {
      ...(q.type !== undefined ? { recordType: q.type.toUpperCase() } : {}),
      ...(q.doctorId !== undefined ? { authorUserId: q.doctorId } : {}),
      ...(q.recordFrom ? { recordFrom: q.recordFrom } : {}),
      ...(q.recordBefore ? { recordBefore: q.recordBefore } : {}),
    },
    q.sort,
    { limit: q.limit, offset: q.offset },
  );
  return { items: rows.map(toOwnRecord), total };
}

/**
 * The patient's own released record with a freshly signed file link, or null when it is missing, malformed, someone else's or not released (the caller
 * answers all four with the same 404).
 */
export async function getOwnRecord(
  tx: SqlDb,
  deps: { signer: FileUrlSigner; now?: () => Date },
  patientId: string,
  recordId: string,
): Promise<{ record: OwnRecord; file: OwnRecordFile } | null> {
  if (!UUID.test(recordId)) return null;
  const row = await findPatientRecord(tx, patientId, recordId.toLowerCase());
  if (!row) return null;
  const signed = deps.signer.sign({ patientId, recordId: row.patientRecordFileId, storageKey: row.storageKey, now: (deps.now ?? (() => new Date()))() });
  return { record: toOwnRecord(row), file: { url: signed.url, expiresAt: signed.expiresAt, contentType: row.contentType } };
}
