// Step 5 (D-86): serves the file behind a signed link made by `getOwnRecord`. DEMO version: the signer is the dev signer, the store is a local folder.
//
// The link is the credential (like an object store's signed URL), so this query has no session. It finds the RELEASED record by id, then checks the link
// against the row's OWN patient id, record id and storage key (so a link made for another record or patient never matches), then its 15-minute expiry,
// and only then reads the file. A missing id, a malformed id, an unreleased record, a bad or forged link and a missing file all give the same `not_found`;
// only a genuine link that has run out answers `expired`.
import type { SqlDb } from "@/shared/sql";
import type { DevFileUrlSigner } from "../domain/file-url-signer";
import type { FileStore } from "../domain/dev-file-store";
import { findReleasedRecordFile } from "../repository/record-repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DownloadOutcome = { kind: "ok"; contentType: string; bytes: Buffer } | { kind: "expired" } | { kind: "not_found" };

export async function downloadRecordFile(
  tx: SqlDb,
  deps: { signer: DevFileUrlSigner; store: FileStore; now?: () => Date },
  recordId: string,
  url: string,
): Promise<DownloadOutcome> {
  if (!UUID.test(recordId)) return { kind: "not_found" };
  const row = await findReleasedRecordFile(tx, recordId.toLowerCase());
  if (!row) return { kind: "not_found" };
  const verdict = deps.signer.verify(url, { patientId: row.patientId, recordId: row.patientRecordFileId, storageKey: row.storageKey, now: (deps.now ?? (() => new Date()))() });
  if (verdict === "invalid") return { kind: "not_found" };
  if (verdict === "expired") return { kind: "expired" };
  const bytes = await deps.store.read(row.storageKey);
  return bytes ? { kind: "ok", contentType: row.contentType, bytes } : { kind: "not_found" };
}
