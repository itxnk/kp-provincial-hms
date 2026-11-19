<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M03 — Patient Identity, Registration and Guardian Access

**Accountable owner: **Patient Administration / Identity Governance Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Create one province-wide patient identity, allow repeat visits across hospitals and support assisted and emergency registration without losing clinical continuity. |
| In scope | Patient registry; CNIC/B-Form capture, protected lookup and verification state; demographic/contact data; duplicate resolution and merge workflow; guardian link; patient profile; assisted/self registration; patient portal login reference; emergency identity reconciliation handoff. |
| Out of scope / boundaries | Clinical encounter management (M04); emergency treatment/triage itself (M05); authentication based on CNIC alone; receptionist access to full clinical charts. |
| Actors | Patient; verified guardian; Registration Officer/receptionist; Medical Records Officer; clinician confirming identity for care; authorized records approver; identity provider adapter. |
| Screens / user surfaces | Patient portal registration/profile; registration desk search/create; CNIC/B-Form capture; identity match result; duplicate review queue; correction request; guardian link/evidence; provisional emergency identity reconciliation. |
| Canonical data ownership | Patient, PatientIdentity, PatientGuardianLink, PatientMergeEvent, RecordCorrectionRequest, RecordAmendment; EmergencyCase integration fields. |
| Primary workflow | Capture required normal identity -> normalize according to approved rules -> search province-wide unique lookup hash -> if existing, resolve same patientId -> if new, create patientId and protected identity row -> set verification state separately -> link guardian for child where authorized -> create encounter in the care module. Emergency exception creates provisional reference and later reconciliation. |
| Business rules / validations | Normal registration requires CNIC or B-Form. Patient.patientId UUID is permanent PK. CNIC/B-Form encrypted and protected with unique keyed lookup hash; never log raw identity. Duplicate match is reviewed, not silently duplicated or merged on name only. Corrections preserve history, requester, reason, old/new value, approver and timestamp. Guardian access is evidence-backed, valid-dated and limited. |
| Permissions / authorization | patient.identity.register; patient.identity.read_match; patient.identity.correct.request; patient.identity.merge.review/approve; patient.record.read_own only for released patient portal subset. Registration Officer no clinical chart; Medical Records Officer identity/merge scope only. |
| Commands / queries [PROPOSED] | [PROPOSED] registerPatient; findPatientMatch; resolvePatientIdentity; requestPatientCorrection; reviewDuplicatePatient; mergePatient; linkGuardian; getPatientIdentityStatus; getGuardianContext. |
| Events [PROPOSED] | [PROPOSED] patient.registered; patient.identity.verification.requested; patient.identity.verification.updated; patient.correction.requested; patient.merge.completed; patient.guardian.linked/revoked. |
| Failure / degraded behaviour | If identity provider is unavailable, retain pending/unavailable verification state and use approved manual/emergency paths; do not claim official verification. Duplicate identity conflict routes to review. Emergency care does not wait for this module. |
| Acceptance / verification | [SOURCE] PAT-001..018, BR-001..004. Registration must fail without CNIC/B-Form in normal path; existing patient resolves to same patientId at another hospital; CNIC cannot log in; child guardian link restricted; identity outage does not block emergency treatment; merge preserves encounter history. |
| Open decisions / owner | [TBD] Identity normalization algorithm and official verification API; identity dispute and multiple active identity replacement policy; exact guardian evidence and allowed child actions; demographic fields mandated by law; patient self-service profile fields. |
| SRS traceability | PAT-001..018; IAM-003; CMP-004, CMP-007; BR-001..004; AUD-001 |
