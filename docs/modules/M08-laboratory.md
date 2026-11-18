<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M08 — Laboratory and Pathology

**Accountable owner: **Pathology / Laboratory Medicine Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Route digital laboratory orders from clinical care to specimen collection, worklists, verified results and authorized release without paper slips. |
| In scope | Test catalogue; order authorization; direct-access allowlist if approved; specimen barcode and lifecycle; collection/receipt/rejection/recollection; worklists; result/analyte/unit/reference range; verification/release; critical result alert and acknowledgement; result amendments. |
| Out of scope / boundaries | Clinical diagnosis and ordering authority (M04); radiology imaging workflow (M09); generic queue primitive (M07); storage of third-party LIS outside approved interface. |
| Actors | Consultant/MO ordering clinicians; Laboratory Technician/authorized diagnostic professional; qualified verifier; phlebotomy/collection staff; patient for released result; Lab Director/authorized lead for catalogue. |
| Screens / user surfaces | Test catalogue; order entry; lab worklist; specimen barcode label/scan; collection/receipt/reject/recollect; processing panel; result entry; verification queue; critical result alert/acknowledgement; patient released report. |
| Canonical data ownership | LaboratoryTest, LaboratoryOrder, Specimen, LabWorklistItem, LabResult, ResultVerification, CriticalResultAlert; Encounter, Patient, QueueTicket, FeeLine as needed. |
| Primary workflow | Clinician places order or approved direct-access request -> order enters correct lab queue/worklist -> specimen is collected and barcoded -> lab receives/accepts or rejects with reason -> worklist assigned and processed -> result entered with units/reference metadata -> qualified verification -> release to authorized care team/patient portal -> critical result acknowledged/escalated -> correction via amendment, never silent overwrite. |
| Business rules / validations | Clinician order is default. Direct access only for tests explicitly enabled by clinical governance and an active approval reference. Preserve order/collection/receipt/processing/result timestamps and actor. Specimen rejection requires reason and recollection link. Result verification/release requires required qualification. Critical values alert responsible clinical team. Patient sees only released results. |
| Permissions / authorization | diagnostic.order.create (authorized clinician); lab.worklist.read_assigned; lab.specimen.collect/process; lab.result.enter; lab.result.verify/release (qualification gated); patient.result.read_released. |
| Commands / queries [PROPOSED] | [PROPOSED] createLaboratoryOrder; collectSpecimen; receiveSpecimen; rejectSpecimen; requestRecollection; assignLabWorklist; enterLabResult; verifyLabResult; releaseLabResult; acknowledgeCriticalResult. |
| Events [PROPOSED] | [PROPOSED] lab.order.created; lab.specimen.collected/received/rejected; lab.result.entered; lab.result.verified; lab.result.released; lab.critical.alerted. |
| Failure / degraded behaviour | If LIS/device integration is unavailable, approved manual HMS worklist remains available. A malformed instrument result is quarantined for review, not attached automatically. Notification outage does not reverse verified result. Unreleased result remains inaccessible through patient portal. |
| Acceptance / verification | [SOURCE] LAB-001..015; INT-001..010; CMP-005; AUD-002. Verify order default/direct-access gate, barcode, specimen state, units/ranges, verifier role, critical alert, amendment audit and patient release. |
| Open decisions / owner | [TBD] Test/analyte catalogue, reference ranges and critical thresholds; units/terminology; specimen chain-of-custody detail; exact lab accreditation/verification role; LIS/device inventory and payloads. |
| SRS traceability | LAB-001..015; INT-001..010; CMP-005; REP-001..002; AUD-002 |
