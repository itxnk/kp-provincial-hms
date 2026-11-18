<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M04 — Patient Care, Encounters and Longitudinal Record

**Accountable owner: **Clinical Informatics / Encounter Domain Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Represent each hospital episode and provide authorized clinicians with the relevant longitudinal patient history across facilities. |
| In scope | Encounter creation and status; care team assignment; clinical notes; diagnosis; observations/vitals; allergy record; referrals; clinician orders; discharge summary; approved amendments; longitudinal summary projection. |
| Out of scope / boundaries | Patient identity ownership (M03); queue token state (M07); laboratory/radiology result authoring (M08/M09); billing ledger (M16); cross-hospital modification of source encounters. |
| Actors | Consultant/Specialist; Medical Officer/TMO within authority; Nurse for nursing documentation; Paramedic emergency context; authorized diagnostic/pharmacy roles for relevant order context; patient for own released outputs. |
| Screens / user surfaces | Encounter workspace; patient history/clinical summary; consultation note; diagnosis/problem list; vitals/observations; allergy view; referral; care-team roster; discharge summary review/signature; amendment history. |
| Canonical data ownership | Encounter, EncounterCareTeamMember, ClinicalNote, Diagnosis, VitalObservation, PatientAllergy, Referral, DischargeSummary, ClinicalAmendment, PatientClinicalSummary; links to Patient and hospital-specific workflows. |
| Primary workflow | Create encounter at one hospital -> link patientId -> determine ER/OPD/IPD context -> authorize care team -> document notes/observations/diagnoses -> place diagnostic/medication/admission/referral commands through owning modules -> sign/finalize notes and discharge summary -> update longitudinal projection after commit. |
| Business rules / validations | Patient can have multiple encounters across hospitals; each encounter has exactly one hospitalId. Preserve original OPD/ER encounter when admitted. Cross-hospital history read is purpose- and relationship-limited; another hospital cannot amend source encounter. Signed notes are not silently overwritten; correction uses ClinicalAmendment. Patient sees only released permitted output. |
| Permissions / authorization | encounter.read_assigned; clinical.note.create/sign; diagnosis.create_update; clinical.order.create; clinical.amendment.manage; patient.history.read_care_context. Need active deployment, role, qualification and care relationship. |
| Commands / queries [PROPOSED] | [PROPOSED] openEncounter; assignCareTeam; createClinicalNote; signClinicalNote; recordDiagnosis; recordVital; createReferral; createDischargeSummary; amendClinicalRecord; getEncounterForCare; getPatientClinicalSummaryForCare. |
| Events [PROPOSED] | [PROPOSED] encounter.opened; care_team.assigned; clinical.note.signed; diagnosis.recorded; referral.created; discharge.summary.signed; patient.summary.refreshed. |
| Failure / degraded behaviour | If longitudinal projection is stale, show its source watermark/stale status; provide authorized source history lookup as appropriate. Failed clinical write must not appear committed. Downstream provider outage does not block unrelated clinical notes or core care. |
| Acceptance / verification | [SOURCE] ENC-001..005; PAT-012..018; REP-001..002; AUD-002; BR-003..004. Verify per-hospital ownership, cross-hospital read-only context, note signing/amendment, patient released-record restriction and OPD-to-IPD link. |
| Open decisions / owner | [TBD] Approved clinical terminology/coding set; specialty note templates; exact role limits for TMO; patient-visible document release rules; legal retention and medico-legal note restrictions. |
| SRS traceability | ENC-001..005; PAT-012..018; REP-001..002; CMP-005; AUD-002; BR-003..004 |
