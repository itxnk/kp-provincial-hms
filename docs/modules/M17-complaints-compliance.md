<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M17 — Complaints, Patient Support, Record Corrections and Compliance

**Accountable owner: **Patient Relations / Medical Records Governance Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Give patients and staff a traceable way to report problems and route each correction to the authority that owns the affected record. |
| In scope | Patient/staff complaints; categories; unique number; assignment/reassignment/escalation; status/event history; patient communication; identity/demographic correction routing; clinical/diagnostic/financial correction routing; compliance investigations. |
| Out of scope / boundaries | Doing the underlying clinical/diagnostic/finance amendment without the owning professional/module; unrestricted chart access by Patient Support; permanent blanket audit access. |
| Actors | Patient; authorized staff reporter; Patient Support Officer; Registration Officer; Medical Records Officer; clinician; diagnostic professional; Billing Officer; Finance Supervisor; Compliance Officer; department manager. |
| Screens / user surfaces | Patient complaint submission/status; staff complaint intake; complaint triage/assignment; category worklists; communication timeline; correction request; identity duplicate review link; finance dispute; clinical amendment routing; assigned compliance investigation. |
| Canonical data ownership | PatientComplaint, ComplaintAssignment, ComplaintEvent, RecordCorrectionRequest, RecordAmendment; ClinicalAmendment; report/ref links to billing, identity, laboratory/radiology and AuditEvent. |
| Primary workflow | Patient/staff submits complaint -> category and minimum reference captured -> support officer triages and assigns -> responsible domain owner investigates -> requested correction enters its owning workflow -> authorized professional approves/applies amendment or financial adjustment -> event history records each action -> patient receives permitted status/response -> resolve/close/reopen with reason. |
| Business rules / validations | Support officer sees only the information needed to route and communicate. Registration errors go to Registration/Medical Records. Clinical amendments only by authorized clinicians. Diagnostic amendments by authorized diagnostic professionals. Billing disputes by Billing Officer; financial adjustment/refund by Finance Supervisor using maker-checker. Compliance detailed audit access is assigned and time-limited. |
| Permissions / authorization | complaint.create; complaint.case.manage_assigned; complaint.assign/escalate; record.correction.request; patient.identity.correct.review; clinical.amendment.approve/apply; diagnostic.result.amend; finance.adjustment.approve; compliance.investigation.read_assigned. |
| Commands / queries [PROPOSED] | [PROPOSED] submitComplaint; triageComplaint; assignComplaint; recordComplaintEvent; resolveComplaint; reopenComplaint; requestRecordCorrection; approveRecordCorrection; routeCorrectionToOwner; applyRecordAmendment; assignComplianceInvestigation. |
| Events [PROPOSED] | [PROPOSED] complaint.submitted/assigned/escalated/resolved/reopened; record.correction.requested/approved/applied/rejected; compliance.investigation.opened/expired. |
| Failure / degraded behaviour | If owning module is unavailable, complaint remains open/assigned-pending and is not falsely marked resolved. Patient communication retries asynchronously. Unauthorized request to edit clinical/diagnostic/financial data is rejected and routed to owner. |
| Acceptance / verification | [SOURCE] CMP-001..008; AUD-001..008. Test unique complaint, assign/history/reopen, minimum data access, correct owner routing, immutable amendment history, maker-checker financial decision and expiring compliance scope. |
| Open decisions / owner | [TBD] Complaint SLA and escalation hierarchy; anonymous complaints policy; complaint categories by province; legal evidence and retention; investigation maximum duration/reviewer SLA; appeals process. |
| SRS traceability | CMP-001..008; PAT-001..018; FIN-001..015; LAB-001..015; RAD-001..011; AUD-001..008 |
