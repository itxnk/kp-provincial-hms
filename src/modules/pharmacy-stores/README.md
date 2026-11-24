# M12 Pharmacy and Stores

Spec: `docs/modules/M12-pharmacy-stores.md`. Status and next task: `docs/PROGRESS.md`.
Layout: queries/ repository/ module.ts index.ts (see docs/ARCHITECTURE.md).

Built (PD-6, D-73): `Medicine`, `MedicationOrder` (+ additive `releasedToPatientAt`, G-7) and `MedicationOrderLine`, minimal; the patient's own released prescriptions
(`listOwnPrescriptions`, `getOwnPrescription`), with `medicines` assembled from the lines at read time (G-4). A prescription is shown only when it is signed and released.
Not built: dispensing, stock, formulary, `instructionsEncrypted`, the staff-side commands and the rule that decides release (clinical policy).
