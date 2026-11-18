/**
 * PUBLIC API of M04 Patient Care and Clinical Documentation.
 * Only this file may be imported from outside the module. Export commands, queries and types here.
 * Built so far (PD-6, D-73): minimal Encounter and PatientRecordFile tables, the patient's own released records (list, one with a signed file link),
 * and the `FileUrlSigner` port with its dev adapter. Clinical notes, discharge summaries and staff-side commands are NOT built.
 */
export { manifest } from "./module";
export { listOwnRecords, getOwnRecord } from "./queries/own-records";
export type { OwnRecord, OwnRecordFile, OwnRecordsQuery } from "./queries/own-records";
export type { RecordSortField } from "./repository/record-repository";
export { FILE_URL_TTL_SECONDS, createDevFileUrlSigner, loadDevFileUrlSigner } from "./domain/file-url-signer";
export type { DevFileUrlSigner, FileUrlSigner, SignInput, SignedFileUrl, VerifyOutcome } from "./domain/file-url-signer";
