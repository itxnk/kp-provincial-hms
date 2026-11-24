# M03 Patient Identity, Registration and Guardian Access

Spec: `docs/modules/M03-*.md`. Status and next task: `docs/PROGRESS.md`.
Layout: domain/ commands/ queries/ repository/ events.ts permissions.ts module.ts index.ts (see docs/ARCHITECTURE.md).

Built so far (PA, D-47): CNIC/phone protection, `validateRegistration`, `createPendingPatient(tx, ...)`, `findPortalPatientByCnic/ById`, `activatePortalPatient`.
These take the CALLER'S transaction (M01 patient registration commits them together with the OTP, audit and outbox). M03 never imports M01.

PD-2 (D-62, D-69): `getPatientProfile` (CNIC masked) and `updatePatientContact` (phone and address only; audit + outbox `patient.contact.updated`), rules in `domain/profile-rules.ts`.
