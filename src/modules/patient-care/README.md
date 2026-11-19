# M04 Patient Care and Clinical Documentation

Spec: `docs/modules/M04-patient-care.md`. Status and next task: `docs/PROGRESS.md`.
Layout: domain/ queries/ repository/ module.ts index.ts (see docs/ARCHITECTURE.md).

Built (PD-6, D-73): `Encounter` (minimal) and `PatientRecordFile` (PROPOSED, G-3); the patient's own released records (`listOwnRecords`, `getOwnRecord`);
the `FileUrlSigner` port (15-minute, patient- and record-bound, a new link on every call) with a DEV adapter only. The storage provider is undecided.
A record is shown to the patient only when `releasedToPatientAt` is set (G-7; the release rule itself is clinical policy and is not built).
