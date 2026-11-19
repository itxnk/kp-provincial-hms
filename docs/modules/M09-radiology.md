<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M09 — Radiology and Imaging

**Accountable owner: **Radiology / Imaging Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Route imaging orders, allocate appropriate modality resources, track studies and reports, and link PACS images without storing image binaries in HMS. |
| In scope | Modality/procedure catalogue; order authorization; preparation and safety checks; x-ray worklist; scheduled modality appointments; machine availability/maintenance hold; accession and study UID; PACS reference/status; radiologist report/sign/release; critical finding alert and amendments. |
| Out of scope / boundaries | PACS image storage; clinical diagnosis outside radiologist report; generic queue/token engine (M07); asset repair lifecycle (M14). |
| Actors | Ordering clinician; radiology technician/technologist; radiologist or authorized reporter; patient for released report; Radiology Lead; Hospital Admin resource configuration. |
| Screens / user surfaces | Imaging catalogue; order/worklist; x-ray modality worklist; CT/MRI/US appointment calendar; patient prep/safety checklist; machine board; study/PACS linkage; report editor; critical findings; patient report view. |
| Canonical data ownership | ImagingResource, ImagingProcedureCatalog, ImagingOrder, ImagingAppointment, ImagingAvailability, ImagingStudy, RadiologyReport, ReportAmendment, CriticalImagingAlert; Asset, QueueTicket, Encounter. |
| Primary workflow | Clinician creates imaging order (or approved direct-access route) -> choose modality and priority -> validate preparation/safety -> x-ray may enter worklist; other modalities use scheduled appointment/resource availability per local configuration -> study performed -> accession/PACS Study UID linked -> radiologist reports and signs -> critical finding escalated -> report released to care team/patient -> amendments preserve prior report version. |
| Business rules / validations | Only enabled modalities/procedures can be selected. Direct access is disabled unless specifically approved. X-ray workflow can use a same-day worklist; scheduled modalities use resource calendar as configured. Maintenance hold blocks machine booking. PACS stores image files; HMS stores identifiers, links/status and reports. Signed report changes use amendments. |
| Permissions / authorization | diagnostic.order.create; radiology.worklist.read_assigned; imaging.study.perform; radiology.report.sign/release (qualification gated); radiology.resource.manage for delegated config; patient.report.read_released. |
| Commands / queries [PROPOSED] | [PROPOSED] createImagingOrder; scheduleImaging; validatePreparation; assignImagingResource; recordStudyPerformed; attachPacsReference; signRadiologyReport; releaseRadiologyReport; amendRadiologyReport; acknowledgeCriticalFinding. |
| Events [PROPOSED] | [PROPOSED] imaging.order.created; imaging.appointment.booked; imaging.study.completed; imaging.pacs.reference.updated; radiology.report.signed/released; imaging.critical.alerted. |
| Failure / degraded behaviour | PACS/RIS outage preserves the HMS order and status; use approved manual process and reconciliation. Resource conflict returns alternatives. Machine maintenance hold prevents allocation. No phantom “study complete” if PACS/reference confirmation or technologist completion is missing. |
| Acceptance / verification | [SOURCE] RAD-001..011; INT-001..010; AUD-002. Verify modality availability, direct-access block, prep/safety, worklist vs appointment behaviour, maintenance block, PACS reference only, report signature/amendment and patient release. |
| Open decisions / owner | [TBD] Modality procedure catalogue and prep protocols; contrast/safety form content; PACS/RIS/DICOM profile; radiologist credential mapping; exact report release policy and critical finding protocol. |
| SRS traceability | RAD-001..011; INT-001..010; MNT-001..007; REP-001..002; AUD-002 |
