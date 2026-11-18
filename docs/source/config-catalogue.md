KP PROVINCIAL HMS  |  CONFIGURATION CATALOGUE

**CONFIGURATION**
**CATALOGUE**

**KP Provincial Hospital Management System**

Hospital settings • 41 service capabilities • doctor capacity and schedules • queue policies • diagnostic allowlists • fees • SLAs

**DOCUMENT STATUS  **Version 0.1 — E5 Configuration Catalogue draft. This document converts Architecture v1.5 Appendix E (E5) into a governed register. It identifies what may be configured, who owns/approves it, how it is validated and where the database contract currently represents it. It intentionally leaves unapproved numeric, clinical, legal, financial and site-specific values as TBD.

**Document ID: **KP-HMS-CFG-001

**Version / date: **v0.1 / 10 November 2026

**Architecture baseline: **KP Provincial HMS Final Architecture v1.5

**Requirements baseline: **KP Provincial HMS SRS v0.1

**Database baseline: **Master Database ERD & Data Dictionary v0.1

**Authorization baseline: **Roles & Permissions Matrix v0.1

**Module baseline: **Master Module Specifications v0.1

**Interface baseline: **API & Module Contracts v0.1

**System model: **One centralized modular monolith; one logical PostgreSQL schema; hospital configuration is data, not a code branch

**Primary use: **Configure each hospital independently before technical testing, end-user acceptance and go-live approval

# Document Control and Interpretation

| **Control** | **Definition** |
| --- | --- |
| Purpose | Define the configuration inventory, governance, value status, validation, approval, versioning and change impact needed to operate the same HMS software across different hospitals. [SOURCE: Architecture E5] |
| Configuration does not mean | A developer may invent a default, hard-code a local policy, activate a service without staff/equipment, or treat a sample value as an official government decision. [SOURCE: SRS v0.1] |
| Configuration scope | Province-wide policy/catalogue; hospital; department/service; staff deployment/doctor; queue/resource; fee schedule; integration provider. Each item uses the scope specified in its row. |
| Status labels | [SOURCE] explicitly described in source; [PROJECT DECISION] agreed in prior project discussion and carried into SRS; [PROPOSED] recommended governance detail for approval; [TBD] owner must supply the value or decision. |
| Database contract | Names and fields in Database ERD & Data Dictionary v0.1 remain authoritative. This catalogue does not silently add Prisma models or fields. |
| Entry gate | E5 is a design deliverable. Actual hospital-specific values are completed during pilot/site baseline and onboarding; mandatory values are not guessed. |

## Source hierarchy and conflict handling

Architecture v1.5 is the controlling architecture. Older v1.3/v1.4 values are not imported where v1.5 or SRS v0.1 supersedes them.

SRS v0.1 defines normative “shall” requirements and identifies site/government/clinical values that remain TBD.

Database ERD/Data Dictionary v0.1 controls canonical model/field names, tenancy classification, effective dates, version records and constraints.

Roles & Permissions Matrix v0.1 controls which role may view/manage/approve a configuration item and within which scope.

Master Module Specifications v0.1 and API & Module Contracts v0.1 define module ownership and proposed service operations; names marked [PROPOSED] are not a frozen executable API until approved.

If a config row conflicts with an approved clinical, financial, legal or provincial policy, the policy governs. A developer must raise a discrepancy rather than silently choose a value.

**IMPORTANT  **The E5 catalogue is not a list of official fee amounts, triage protocols, medical reference ranges, roster laws or contractual SLAs. Those values require the competent owner identified in each row.

# Contents

1. Configuration Principles and Scope

2. Configuration Hierarchy and Authority

3. Configuration Lifecycle and Version Control

4. Master Configuration Register

5. Hospital Profile and Facility Settings

6. Department and 41-Service Capability Registry

7. Workforce, Doctor Schedule and Capacity

8. Queue, Emergency and OPD Policies

9. Laboratory and Radiology Configuration

10. IPD, Beds, OT and Resource Configuration

11. Pharmacy, Stores and CSSD Configuration

12. Fee, Billing and Cashier Configuration

13. SLA and Operational Target Configuration

14. Integration, Notification and Module-Health Settings

15. Role and Permission Boundaries

16. Hospital Configuration Data Model Alignment

17. Hospital Onboarding and Go-Live Checklist

18. Configuration Validation and Acceptance Tests

19. TBD Register and Ownership

Appendix A. The 41 Department/Service Registry

Appendix B. Configuration Code Index

Appendix C. Source References

# 1. Configuration Principles and Scope

| **Principle** | **Required implementation behaviour** |
| --- | --- |
| Data, not code | A new hospital is added by creating registry/configuration rows. No fixed hospital count, separate deployment or per-hospital code branch. |
| Enable only what exists | A hospital may enable only departments, services, modalities and resources it actually operates and is authorized to provide. |
| Capability evidence | A service is not selectable merely because its template exists: qualified staff, equipment, rooms, support services, operating hours and required approvals must be configured. |
| Province policy bounds local settings | Hospital-level schedules, fees and queue settings remain within approved provincial policy. Local settings cannot override legal/clinical policy or exceed delegated finance authority. |
| No invented clinical values | Triage thresholds, direct-access eligibility, test ranges, critical limits, imaging preparation, surgery priority and professional qualifications are determined by qualified owners. |
| Version and audit | Configuration is versioned, permission-controlled, effective-dated where applicable and auditable. Record actor, reason, before/after, approval and effective time. |
| Safe change | A setting change must be validated against bookings, queues, resource reservations, invoices, staff schedules and already-published workflows; impact and affected users are identified before activation. |
| Graceful deactivation | Disabling a service/resource prevents new bookings/assignments but does not silently delete historical encounters, results, tickets, appointments or financial records. |
| Single authoritative owner | Each catalogue item has a named domain owner and an approval authority. Other modules consume its published configuration rather than keeping private copies. |
| No permissions by visibility | A configuration screen being visible does not authorize a write. Server-side permission, scope and delegated authority are required. |

## 1.1 E5 coverage

Architecture v1.5 Appendix E defines E5 to include hospital settings, department registry, doctor capacity, schedule patterns, fee authorities, direct-access diagnostics, queue policies and SLA configuration. This catalogue expands those areas and connects them to the approved SRS and database dictionary.

# 2. Configuration Hierarchy and Authority

| **Configuration scope** | **What belongs here** | **Typical record / owner** |
| --- | --- | --- |
| PROVINCE | Global catalogues, province-wide health/finance rules, fee schedules, shared service and policy codes, default policy boundaries. | DepartmentTemplate, Specialty, FeeSchedule (PROVINCE scope), provincial policy decisions. Government-designated Health/Finance Policy Authority. |
| HOSPITAL | Facility profile, enabled departments/services, resources, local service hours, schedules, capacities, queues, local fee exceptions when delegated, maintenance/support settings. | Hospital, HospitalDepartment, DoctorSchedule, DoctorCapacity, Queue, QueueInterruptionPolicy; Hospital Admin within delegation, Director/MS approvals. |
| DEPARTMENT / SERVICE | Local capability profile, catalogue, operating hours, modality, tests/procedures, staff eligibility and service-level targets. | HospitalDepartment.capabilityConfig/serviceHours; LaboratoryTest; ImagingProcedureCatalog; responsible department lead and clinical authority. |
| RESOURCE | A particular ward, bed, theatre, machine, pharmacy/store location, equipment or room, with operational and maintenance state. | Ward, Bed, OtTheatre, ImagingResource, Asset, PharmacyLocation; resource owner and Works/technical controls. |
| STAFF / DOCTOR | Dated StaffDeployment, department/specialty qualification, OPD/OT/on-call schedule and approved capacity. | StaffDeployment, StaffSpecialtyQualification, DoctorSchedule, DoctorCapacity; Hospital Admin configures within delegated policy; clinical/Director approver as required. |
| INTEGRATION / PLATFORM | Provider environment and contract version, secret reference, module health, approved notification channels and system-wide settings. | IntegrationProviderConfig, ModuleHealthStatus, Notification. Integration/Platform owner; official provider activation gated. |

**PRECEDENCE [PROPOSED GOVERNANCE RULE]  **Statutory/legal and approved provincial policy set the outer boundary; approved hospital configuration operates inside it; department/service/resource settings specialize it. A more specific setting cannot override a higher-level prohibition. The exact delegation for each category must be recorded in the register.

## 2.1 Configuration authority matrix

| **Role** | **Can configure / manage** | **Approval / boundary** |
| --- | --- | --- |
| Provincial Super Admin | Global hospital registry and technical/platform administration; creates/assigns hospital admins and monitors; manages delegated platform configuration. | Does not create clinical protocols or provincial fee policy merely by being Super Admin; no unrestricted patient chart access. |
| Provincial Health / Finance Policy Authority | Province-wide clinical/operational/scheduling policies or fee policies within formal government delegation. | Exact job titles, domain split and legal delegation are TBD; clinical decisions remain with qualified clinical governance. |
| Hospital Admin | Assigned hospital onboarding/configuration, enabled departments/services, staff/doctor deployment, queues, schedules/capacity, operational settings and local fee changes when delegated. | Hospital scope only; provincial policy takes precedence; no automatic clinical chart access. Some settings require Director/MS or specialist approval. |
| Hospital Director / Medical Superintendent | Reviews/approves local schedules, rosters and designated operational decisions within delegation. | Cannot substitute for qualified clinical authority on triage, diagnostics, treatment or clinical priorities. |
| Clinical / Department Lead | Approves clinical-service catalogue, direct-access tests/procedures, critical thresholds, readiness/preparation protocols and service-specific operational rules within credentials/delegation. | Values require clinical governance evidence and review date; not set by IT admin. |
| Finance Authority / Finance Supervisor | Provincial authority sets fee policy; Finance Supervisor approves delegated adjustments/refunds using maker-checker. | Hospital Admin local fee management only where formally delegated; the creator cannot approve own restricted transaction. |
| Hospital / Provincial Monitor | Views aggregate status/performance only. | Read-only; cannot add/edit/approve schedules, fees, queues, staff, services or operational settings; no identifiable patient data. |
| Deputy Commissioner (DC) | Province-wide aggregate operational/performance monitoring. | Read-only; cannot edit, configure, assign, approve or operate workflows; no identifiable patient records. |

# 3. Configuration Lifecycle and Version Control

## 3.1 Standard lifecycle

Draft: authorized configuration editor creates a change proposal and records reason, target scope, source authority and intended effective date.

Validation: system checks data shape, references, conflicts, tenant scope, resource/staff capability, policy boundaries and downstream impact.

Pending approval: route to the authority required for that configuration class. Clinical, finance and operational approvals are separate where required.

Approved: approver and approval evidence are stored. Approval alone does not necessarily make the value active before its effective date.

Active / published: the approved version is applied to new eligible work from the effective time. Cache/queue/availability views are refreshed after commit.

Superseded / withdrawn: prior versions remain queryable for audit, historical transactions and reconstruction. Do not overwrite or delete them.

| **Configuration state** | **Meaning / allowed transition** |
| --- | --- |
| DRAFT | Editable proposal; not used for live booking, billing or routing. |
| PENDING_APPROVAL | Submitted; no live effect until approval and effective time. |
| APPROVED | Authorized; awaits effective time/publication if future-dated. |
| ACTIVE / PUBLISHED | Current configuration for the stated scope/time window. |
| SUPERSEDED | Replaced by a later approved version; retained for audit/history. |
| SUSPENDED / RETIRED | Not available for new activity; historical references remain valid. |

## 3.2 Mandatory change record

| **Change attribute** | **Requirement** |
| --- | --- |
| Configuration code and scope | Stable catalogue code plus PROVINCE/HOSPITAL/DEPARTMENT/RESOURCE/STAFF scope and exact target ID. |
| Before / after | Persist changed value or version reference; do not rely only on a free-text note. |
| Reason and source | Reason for change, related policy/directive/ticket and supporting evidence reference. |
| Actor and approver | changedBy user, approvedBy user where required, role/scope and approval timestamp. |
| Effective time | effectiveFrom/effectiveTo or effective date range appropriate to the configuration. |
| Impact review | Affected appointments, queue tickets, staff shifts, resource reservations, fees, published orders or user-visible availability. |
| Audit and notification | Configuration change is audited and affected roles/users are notified where the change affects existing work. |

**DATABASE VERSION ANCHOR  **HospitalConfigurationVersion uses versionNumber, configurationPayload (JSONB with documented schema), changeReason, changedByUserId, approvedByUserId, effectiveFrom and status (DRAFT, PENDING_APPROVAL, APPROVED, ACTIVE, SUPERSEDED). Core relational objects remain typed; JSONB is not a shortcut for core relational data.

# 4. Master Configuration Register

The catalogue below is the shared inventory. Codes are catalogue identifiers for design/backlog use; they do not silently add database columns. “Data anchor” names the current model/field where the database dictionary already represents the setting. Any missing typed anchor is listed later as a schema gap.

## 4.1 Hospital registry and site profile

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-HOSP-001 Official facility identity | Province: Hospital.hospitalCode, hospitalId, slug, name | Provincial Super Admin; official registry authority confirms | [SOURCE] Unique hospitalId/slug; hospitalCode if issued. Official codes/authoritative source TBD. |
| CFG-HOSP-002 Facility type and jurisdiction | Province: Hospital.tier, districtId | Super Admin enters; authoritative health registry confirms | [SOURCE] TERTIARY, DHQ, THQ or approved future type. District/facility code list TBD. |
| CFG-HOSP-003 Operational status and effective dates | Province: Hospital.status, goLiveApprovedAt, goLiveApprovedByUserId | Super Admin / authorized go-live authority | [SOURCE] DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED. ACTIVE is gated by ONB-001. |
| CFG-HOSP-004 Facility address/contact and owner | Hospital.address JSONB; ORG-002 fields | Hospital onboarding owner; Super Admin scope | [TBD] Approved address shape, official authorized owner, contact fields and facility code mapping. |
| CFG-HOSP-005 Local operating calendar | HospitalDepartment.serviceHours and versioned hospital configuration | Hospital Admin proposes; hospital operations approves | [TBD] Holidays, closure days, service-day boundary and timezone/calendar convention; do not assume a universal schedule. |
| CFG-HOSP-006 Hospital configuration version | HospitalConfigurationVersion | Hospital Admin changes assigned facility; approval by designated authority | [SOURCE] Monotonic version, reason, actor, approver, effectiveFrom and lifecycle status required. |
| CFG-HOSP-007 New hospital onboarding checklist | HospitalGoLiveCheck | Super Admin / onboarding lead; independent testers; Director/MS and provincial approver | [SOURCE] CONFIGURATION, TECHNICAL_TEST, UAT, TRAINING, GO_LIVE, HYPERCARE phases; checklist evidence retained. |

**CONTROL  **A hospital registry row does not mean the facility is ready to deliver care. Status ACTIVE is allowed only after required configuration, technical tests, end-user acceptance, defect closure, training and authorized go-live approval.

## 4.2 Department registry and hospital service enablement

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-DEPT-001 Global department/service template | DepartmentTemplate.departmentCode, name, groupCode, description, isActive | Provincial catalogue owner; clinical/service governance | [SOURCE] Stable global templates. Exact canonical codes and template owner approval required. |
| CFG-DEPT-002 Hospital department activation | HospitalDepartment.departmentTemplateId, localName, status | Hospital Admin; department lead confirms capability | [SOURCE] PLANNED, ACTIVE, SUSPENDED, RETIRED; UNIQUE(hospitalId, departmentTemplateId) unless approved sub-unit. |
| CFG-DEPT-003 Service operating hours | HospitalDepartment.serviceHours | Hospital Admin proposes; department/service lead approves | [SOURCE] Hospital-local hours are configurable. Actual shifts, breaks, holidays and emergency coverage TBD per site. |
| CFG-DEPT-004 Department capability profile | HospitalDepartment.capabilityConfig (schema-versioned JSONB) | Hospital Admin with responsible department/clinical lead | [SOURCE] Capture actual services/equipment/support capability. The configuration schema must be documented and versioned. |
| CFG-DEPT-005 Equipment, room and resource enablement | Resource models: Ward, Bed, OtTheatre, ImagingResource, Asset, PharmacyLocation, etc. | Hospital Admin/resource owner; technical/clinical checks | [SOURCE] Only real, operationally available and approved resources are selectable; maintenance state/hold also applies. |
| CFG-DEPT-006 Specialty/qualification eligibility | StaffSpecialtyQualification + Specialty + StaffDeployment | HR/Hospital Admin proposes; clinical authority verifies qualification | [SOURCE] A doctor is eligible only with active deployment, matching service/specialty and approved qualification. |
| CFG-DEPT-007 Service unavailable/referral destination | Referral targetHospitalId/targetDepartmentTemplateId | Clinical/referral lead; Hospital Admin configures availability directory | [SOURCE] Cross-hospital referral used where suitable service is unavailable locally; capability/clinical suitability must be confirmed. |

**CONTROL  **A DepartmentTemplate is global catalogue data. HospitalDepartment is a tenant-scoped activation/configuration record. A template being active globally does not make the service active at every hospital.

## 4.3 Staff deployment, doctor schedule and capacity

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-STAFF-001 Staff deployment and department assignment | StaffDeployment.hospitalId, hospitalDepartmentId, jobTitleCode, specialtyId, employmentStatus, effectiveFrom/effectiveTo | Hospital Admin within assigned hospital; HR authority for transfers | [SOURCE] One GlobalUser identity; hospital-specific dated deployments. No duplicate accounts for transfer. |
| CFG-SCH-001 Doctor duty schedule | DoctorSchedule.staffDeploymentId, hospitalDepartmentId, scheduleType, dayOfWeek, startTime, endTime, effectiveFrom/effectiveTo, scheduleVersion | Hospital Admin manages; Director/MS or delegated approver approves | [SOURCE] OPD, OT, ON_CALL, OTHER; local clock times; versioned and effective-dated. No universal two-days-OPD/two-days-OT pattern. |
| CFG-SCH-002 Doctor capacity | DoctorCapacity.capacityType, capacityValue, effectiveFrom/effectiveTo, approvedByUserId | Authorized hospital management; approver per clinical/operational delegation | [SOURCE] PATIENTS_PER_SESSION, CONSULTATION_MINUTES, DAILY_LIMIT; capacityValue > 0. Actual values TBD by hospital policy. |
| CFG-SCH-003 Consultation duration model | Expected consultation duration used by OPD workload calculation | Clinical/OPD leadership; Hospital Admin configures only approved policy | [TBD] Duration by specialty/doctor/service, historical-learning window and manual override criteria. |
| CFG-SCH-004 Workload balancing policy | OPD workload/capacity policy; QueueAllocationDecision audit | Hospital clinical leadership; technical algorithm owner implements | [SOURCE] Use waiting patients, booked appointments, expected duration, remaining duty hours, approved capacity and clinical priority. Weights/normalization TBD. |
| CFG-SCH-005 Over-capacity and preferred-doctor choices | OPDAppointment selectionMode/status and doctor capacity/schedule | Hospital clinical operations; patient makes available choice | [SOURCE] Patient may wait for next available duty/appointment or choose another eligible doctor. Never silently substitute. |
| CFG-SCH-006 Schedule change and impact policy | ScheduleVersion/ScheduleChange; audit/notifications | Hospital Admin proposes; Director/MS approves within delegation | [SOURCE] Changes may be made by higher authority; each change needs reason, version, affected appointments/resources and notifications. |
| CFG-HR-001 Roster hard constraints and fairness | Roster, ShiftAssignment, CoverageDemand, FairnessLedger | HR/Hospital leadership; Director/MS approves roster | [TBD] Shift length, rest periods, coverage levels, skill match, fairness weights, night/weekend rules and legal constraints. |

**CONTROL  **SRS OPD-008 and OPD-010 require configurable daily capacity, consultation duration, schedules and patterns. Capacity and schedule changes must be versioned, approved according to delegation and audited (IAM-008).

## 4.4 Queue, emergency and OPD policy settings

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-QUE-001 Queue registry | Queue.queueCode, name, queueType, priorityPolicyCode, noShowPolicy, isActive | Hospital Admin manages local queues within provincial/clinical policy | [SOURCE] Queue types: ER, OPD, LAB, RADIOLOGY, PHARMACY, BLOOD_BANK, OTHER. Queue code unique per hospital. |
| CFG-QUE-002 Queue priority discipline | Queue.priorityPolicyCode | Clinical governance for clinical priorities; Hospital Admin for approved local setup | [SOURCE] ER: clinical acuity; diagnostics: STAT/urgent inheritance; OPD: appointment/token/capacity rules; pharmacy: clinical urgency and timestamp; blood bank: resource reservation rules. |
| CFG-QUE-003 No-show, skip, recall and re-entry | Queue.noShowPolicy JSONB; QueueEvent | Hospital Admin proposes; service owner approves local policy | [SOURCE] Call timeout, skip, recall and re-entry are configurable; original token/event history is retained. Exact intervals/limits TBD. |
| CFG-QUE-004 Queue hours and service-day boundary | HospitalDepartment.serviceHours + Queue configuration | Hospital Admin and service lead | [TBD] Per-queue hours, holiday closure, hospital timezone and serviceDate cutover; not specified as a universal value. |
| CFG-QUE-005 Display/privacy template | Architecture queue display template; current Queue model has no explicit displayTemplate field | Queue/product owner; privacy review | [TBD / schema gap] Define approved public display fields and avoid names, CNIC/B-Form and clinical details. |
| CFG-ER-001 Triage acuity catalogue | Encounter.triageAcuity / approved triage protocol reference | Clinical Safety / ER governance | [SOURCE] RED, ORANGE, YELLOW, GREEN; actual clinical criteria and escalation protocol require clinical approval. |
| CFG-ER-002 Emergency/OPD interruption policy | QueueInterruptionPolicy.triggerCode, reassessmentIntervalMinutes, affectedQueueTypes, notifyPatients, approvedByUserId, effectiveFrom/to | Qualified clinical authority approves; Hospital Admin configures approved local values | [SOURCE] Trigger codes include ER_EMERGENCY, CODE_BLUE, OTHER_APPROVED. Discussed 15–20 minutes is a configurable reassessment interval, not a maximum delay or automatic resumption. |
| CFG-QUE-006 Token service date and uniqueness | QueueCounter(queueId, serviceDate); QueueTicket tokenNumber/idempotencyKey | Platform/queue module; facility timezone convention owner TBD | [SOURCE] PostgreSQL is authoritative; unique hospital+queue+serviceDate+tokenNumber; retries return same ticket. |

**CONTROL  **DC and monitors cannot configure queues or operate queue workflows. Hospital Admin may manage local queue configuration only within approved policy. Clinical priority overrides require authorized role/reason and additional approval where policy requires.

## 4.5 Laboratory and direct-access diagnostic configuration

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-LAB-001 Laboratory test catalogue | LaboratoryTest.testCode, name, specimenTypeCode, isActive | Lab Director / Pathology governance; Hospital Admin handles assigned setup | [SOURCE] Per-hospital configurable catalogue; only enabled tests appear. Canonical test codes map to terminology. |
| CFG-LAB-002 Specimen/container/preparation | LaboratoryTest.specimenTypeCode and approved test catalogue | Laboratory/clinical leadership | [TBD] Container type, collection instructions, preparation, transfer/custody steps and local collection availability. |
| CFG-LAB-003 Method, units and reference ranges | Test catalogue/result model; unit/method/reference metadata | Lab Director / Pathology governance | [TBD] Test-specific method, units, normal/reference ranges, age/sex/clinical-context logic and validation rules. |
| CFG-LAB-004 Direct-access test allowlist | LaboratoryTest.requiresOrder=false and directAccessApprovalRef | Clinical governance and Laboratory Lead; Hospital Admin cannot self-approve clinical direct access | [SOURCE] Default requiresOrder=true. False only for a clinically approved direct-access test with approval reference, eligibility and routing. |
| CFG-LAB-005 Turnaround target | LaboratoryTest.turnaroundTargetMinutes | Laboratory Lead / Pathology governance | [SOURCE] Approved per-test operational target field exists; actual minutes TBD per test/site. |
| CFG-LAB-006 Critical thresholds and escalation | CriticalResultAlert + approved test reference/threshold catalogue | Qualified clinical/lab governance | [TBD] Critical thresholds, acknowledgement SLA, escalation chain and out-of-hours responsibility. |
| CFG-LAB-007 Laboratory section and worklist routing | HospitalDepartment/capabilityConfig; LabWorklistItem and queue configuration | Laboratory Lead; Hospital Admin for local enablement | [SOURCE] Tests route to the correct enabled section/queue; direct-access still uses normal safety/routing/verification rules. |

**CONTROL  **The DB contract does not define a single boolean named directAccessAllowed for laboratory tests. It represents the pathway with requiresOrder=false plus directAccessApprovalRef. Do not rename or invent an alternate field.

## 4.6 Radiology and imaging configuration

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-RAD-001 Modality availability | ImagingProcedureCatalog.modalityCode / ImagingResource | Radiology Lead; Hospital Admin configures real local equipment | [SOURCE] XRAY, ULTRASOUND, FLUOROSCOPY, CT, MRI. Each hospital enables only actual modalities/resources. |
| CFG-RAD-002 Procedure catalogue/order requirement | ImagingProcedureCatalog.procedureCode, name, requiresClinicianOrder, isActive | Radiology Lead / Clinical governance | [SOURCE] Clinician order required by default; each procedure is configured per hospital. |
| CFG-RAD-003 Direct-access imaging approval | ImagingProcedureCatalog.directAccessAllowed, directAccessApprovalRef | Clinical governance / Radiology Lead | [SOURCE] directAccessAllowed defaults false; only formally approved procedures with active approval reference can be requested directly. |
| CFG-RAD-004 Preparation/safety protocol | ImagingProcedureCatalog.preparationPolicyRef | Radiology / Clinical Safety authority | [TBD] MRI, contrast and preparation protocols; safety checklist and documented emergency override. |
| CFG-RAD-005 Worklist vs appointment mode | ImagingProcedureCatalog/service capability; imaging availability | Radiology Lead; Hospital Admin enables approved local method | [SOURCE] X-ray may use conventional worklist; ultrasound, fluoroscopy, CT and MRI may use appointment/resource scheduling as configured. |
| CFG-RAD-006 Machine/resource availability | ImagingResource, ImagingAvailability, Asset maintenance hold | Radiology + Works/Biomedical owner | [SOURCE] Equipment unavailability/maintenance blocks new appointments in affected period and creates rescheduling path. |
| CFG-RAD-007 PACS/RIS references | ImagingStudy / PACSStudyReference and IntegrationProviderConfig | Radiology + Integration Lead | [SOURCE] HMS stores study identifiers, status, report/link reference; PACS remains image archive. Official profiles/partner details TBD. |

**CONTROL  **Direct-access imaging uses the distinct data-dictionary representation `directAccessAllowed` and `directAccessApprovalRef`; keep it separate from the laboratory `requiresOrder` model.

## 4.7 IPD, bed and OT/resource configuration

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-IPD-001 Ward and bed classes | Ward, Bed; hospital-scoped resources | Hospital Admin + Nursing/Bed Management | [TBD] Ward names, bed classes, capacity, specialty/isolation capability and facility-specific fallback. |
| CFG-IPD-002 Bed inventory/status | Bed.status, linked Asset where applicable | Bed Management / Hospital Admin; Works controls maintenance hold | [SOURCE] AVAILABLE, OCCUPIED, LOCKED, CLEANING in architecture; current DB assignment history is authoritative. Never mark available while occupied/cleaning/held. |
| CFG-IPD-003 Admission/bed eligibility | Bed class, approved isolation/specialty/resource capability | Clinical governance + Bed Management | [TBD] ICU/NICU/CCU/HDU/isolation requirements, fallback and overflow approval. |
| CFG-IPD-004 Housekeeping turnover | HousekeepingTask; Ward/Bed state | Nursing/Housekeeping lead | [SOURCE] Cleaning/turnover is separate from technical maintenance. Exact cleaning checklist/verification remains site-specific. |
| CFG-OT-001 Theatre and OT session catalogue | OtTheatre, OtSession, DoctorSchedule(scheduleType=OT) | OT Coordinator; Hospital Admin setup; Director/MS approval | [SOURCE] Actual theatre/session hours and schedules are configurable; no universal pattern. |
| CFG-OT-002 Procedure duration estimation | OtProcedure.plannedMinutes / historical duration inputs | Surgery/OT/anaesthesia clinical leads | [TBD] Procedure estimates and local history window; duration suggestion is reviewable, never overrides clinical judgment. |
| CFG-OT-003 Required reservation bundle | ResourceReservation, OtTheatre, RecoverySlot and bed-class capacity | OT Governance / Anaesthesia / Nursing / Bed Management | [SOURCE] Must check surgeon, theatre, anaesthesia, staff, equipment, sterile sets, PACU/recovery and required bed class before booking. |
| CFG-OT-004 Surgical urgency/waiting rules | SurgicalRequest / SurgicalWaitingListEntry policy | Qualified clinical governance / OT authority | [TBD] Priority bands, waiting-time targets, readiness criteria, overdue thresholds and allowed overrides. |
| CFG-OT-005 Cancelled-slot reoffer and schedule change | ScheduleVersion, ScheduleChange and waiting list | OT Coordinator; authorized approver under policy | [SOURCE] Cancelled slot offered to next eligible patient; date changes require reason, impact, approval, notification and history. |

**CONTROL  **No OT or bed configuration is an authorization for an administrator to make clinical admission, discharge, triage or surgery-priority decisions.

## 4.8 Pharmacy, stores and CSSD configuration

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-PHR-001 Formulary and medicine catalogue | Medicine, FormularyItem | Pharmacy & Therapeutics Committee / Pharmacy Lead | [TBD] Approved medicine list, dose/unit representation, controlled-medicine policy and prescribing/dispensing rules. |
| CFG-PHR-002 Pharmacy locations | PharmacyLocation, PharmacyStockBatch | Hospital Admin + Pharmacy Lead | [SOURCE] Hospital may have central pharmacy and configured sub-pharmacies (ER, OPD, ward, etc.) as actually operated. |
| CFG-PHR-003 Stock handling rules | StockLedger, PharmacyStockBatch, StockTransfer | Pharmacy Lead / Stores | [SOURCE] Batch/expiry and stock movements are traceable; ledger is append-only; FEFO where applicable. Exact exception rules TBD. |
| CFG-STR-001 Supplier, indent and receipt catalogue | Supplier, StoreIndent, GoodsReceipt | Stores/Supply Chain Lead; Finance/procurement controls | [TBD] Supplier master, purchase/indent approvals, receipt evidence, valuation and reorder thresholds. |
| CFG-CSSD-001 Sterilization cycle and sterile pack profile | SterilizationLoad, SterilePack | CSSD Lead / Infection Control / OT Governance | [TBD] Instrument sets, cycle parameters, biological indicators, load release/quarantine and sterile-pack expiry/issue rules. |

**CONTROL  **Stock is tenant-owned per hospital. A service configuration must not expose another hospital’s stock or create a single provincial shared inventory balance.

## 4.9 Fees, exemptions, billing and cashier controls

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-FEE-001 Provincial service fee catalogue | FeeSchedule(scopeType=PROVINCE), FeeScheduleVersion, FeeLine | Provincial Finance Policy Authority | [SOURCE] Province-wide rates; versioned by effective date. Official fee values and exemptions remain TBD. |
| CFG-FEE-002 Hospital-specific fee exception | FeeSchedule(scopeType=HOSPITAL, hospitalId) | Provincial Finance Authority delegates; Hospital Admin manages only within written limits | [SOURCE] Hospital Admin may manage local prices only within formally delegated limits. Provincial policy takes precedence. |
| CFG-FEE-003 Fee version/effective date | FeeScheduleVersion.versionNumber, effectiveFrom/effectiveTo, status, approvedByUserId, changeReason | Finance Authority / approver defined by delegation | [SOURCE] Increases/decreases are prospective; version periods cannot overlap unless approved priority rule exists. |
| CFG-FEE-004 Free services, exemption and payer coverage | FeeLine.amount, exemptionCode, taxCode; payer policy reference | Provincial Finance / authorized payer-policy owner | [SOURCE] Approved free items, exemptions and payer-covered services are supported. Exemption catalogue and scope TBD. |
| CFG-FEE-005 Payment methods | PaymentTransaction channel/reference and provider configuration | Finance Authority / cashier operations | [TBD] Official payment channels, reference formats and settlement reconciliation rules. |
| CFG-FEE-006 Cashier variance tolerance | CashierShift / DailyReconciliation; exact threshold not represented in current field table | Finance Authority / Audit | [TBD/schema gap] Variance threshold, ticket creation and counter suspension policy. |
| CFG-FEE-007 Refund/adjustment authority | RefundRequest, FinancialAdjustment; maker-checker | Finance Authority / Finance Supervisor | [SOURCE] Reasons, authorization and maker-checker required; thresholds and delegated approval limits TBD. |

**CONTROL  **Historic invoice/ledger lines must retain their applied price, description and FeeScheduleVersion snapshot. New prices never rewrite previously posted charges or invoices.

## 4.10 Service targets and SLA configuration

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-SLA-001 Maintenance P1 critical response target | MaintenanceTicket.priorityCode; SLA configuration anchor not fully modeled | Works / Biomedical / Facilities Authority; Hospital Operations approves local schedule | [SOURCE: target direction] 15-minute response target with 24/7 escalation for examples such as ICU/oxygen/OT-critical faults. Hospital-specific SLA may be configured; not a guaranteed resolution time. |
| CFG-SLA-002 Maintenance P2 major response target | MaintenanceTicket.priorityCode; SLA configuration anchor not fully modeled | Works / Facilities Authority | [SOURCE: target direction] Two working-hour response target, subject to approved local SLA. |
| CFG-SLA-003 Maintenance P3 routine response target | MaintenanceTicket.priorityCode; SLA configuration anchor not fully modeled | Works / Facilities Authority | [SOURCE: target direction] 24 working-hour response target, subject to approved local SLA. |
| CFG-SLA-004 IT support priority and service targets | ITSupportTicket.categoryCode/priorityCode/assignedTeamCode; SLA policy anchor gap | Provincial IT / Programme Operations | [TBD] Support SLAs, severity thresholds, staffed hours and out-of-hours support (SRS TBD-17). IT priority codes P1-P4 are represented; targets are not set. |
| CFG-SLA-005 Lab test turnaround target | LaboratoryTest.turnaroundTargetMinutes | Lab Director / Pathology governance | [SOURCE] Approved target per test can be stored; values TBD per test/site. |
| CFG-SLA-006 Critical diagnostic acknowledgement | CriticalResultAlert / CriticalImagingAlert | Clinical Safety / Lab / Radiology leadership | [TBD] Acknowledgement and escalation target, on-call chain and after-hours coverage. |
| CFG-SLA-007 Complaint response and resolution target | PatientComplaint / ComplaintAssignment; SLA policy anchor gap | Patient Support / Programme Operations | [TBD] Category-specific response/resolution windows and escalation/appeal rules. |
| CFG-SLA-008 Maintenance work calendar | Hospital/department operating calendar; SLA clock rules | Works / Hospital Operations | [TBD] Working hours vs 24/7 coverage, weekends, holidays, pauses awaiting parts and escalation clock policy. |

**CONTROL  **Architecture P1/P2/P3 statements are response-target directions, not resolution-time guarantees. Do not convert them into an unapproved contractual SLA. The current ERD does not define a dedicated normalized SlaPolicy entity; see schema-gap register.

## 4.11 Integration, notification and platform settings

| **Code / configuration item** | **Scope / data anchor** | **Owner / approval** | **Value status and control** |
| --- | --- | --- | --- |
| CFG-INT-001 Provider family and environment | IntegrationProviderConfig.providerCode, providerFamily, environment | Integration Lead / platform operations | [SOURCE] Families include IDENTITY, PAYER, NOTIFICATION, PACS, LIS, RIS, OTHER; environment SIMULATED, SANDBOX, OFFICIAL_PRODUCTION. |
| CFG-INT-002 Development simulation activation | IntegrationProviderConfig.environment=SIMULATED; enabled status | Integration Lead; Development/Test environment owner | [PROJECT DECISION] Realistic simulated providers for development; internally marked SIMULATED; never claim official NADRA verification or payer adjudication. |
| CFG-INT-003 Official provider activation | endpointBaseUrl, secretReference, contractVersion, enabled, approvedByUserId, effective dates | Government/provider counterpart + Integration Lead + legal/security approval | [SOURCE] Disabled until official specification, credentials, approval, partner test and conformance evidence are supplied. |
| CFG-INT-004 Retry/timeout/circuit-breaker values | Provider adapter configuration; exact numeric fields not fully modeled | Integration / Platform Operations | [TBD] Timeouts, retry count/backoff, rate limits, callback acknowledgement and reconciliation thresholds by provider. |
| CFG-NOT-001 Notification channel/template | Notification/provider config and shared templates; exact template model needs contract review | Notification owner / Product owner / privacy authority | [TBD] SMS/push/email channels, approved wording, language and template identifiers. |
| CFG-NOT-002 Patient messaging timing/content | Notification policy and message template | Clinical/privacy/product owners | [SOURCE] Minimum necessary content; ordinary SMS must not contain diagnosis or sensitive clinical details. Quiet hours, localization and delivery policy TBD. |
| CFG-HEALTH-001 Module health/maintenance state | ModuleHealthStatus.healthState, maintenanceMessageCode, dependencyState, lastCheckedAt, effectiveFrom/to | Provincial Platform Operations; Hospital Admin scoped view | [SOURCE] HEALTHY, DEGRADED, MAINTENANCE, UNAVAILABLE. Module-specific static maintenance page; healthy modules continue where dependencies allow. |
| CFG-REPORT-001 Dashboard metric definitions | Reporting projections; not fully represented as a metric catalogue entity | Provincial reporting / clinical / finance owners | [TBD] Definitions, denominators, date windows, refresh/watermark, aggregation and de-identification for each KPI. |
| CFG-DATA-001 Retention and archival policy | Retention configuration/data governance; legal retention schedule not specified | Government records/data authority | [TBD] Separate retention schedules for clinical, audit, financial, identity, emergency and medico-legal records; earlier 10-year example is not confirmed. |

**CONTROL  **Official provider configuration is not made live by a technical administrator alone. Partner contract, credentials, legal/data-sharing approval and conformance testing must all pass. Secrets are referenced through a vault reference, never stored as plaintext configuration.

# 5. Hospital Settings and Readiness Baseline

For every new facility, the onboarding owner completes one hospital profile and one configuration version. The following checklist is the minimum configuration evidence set; each “not applicable” choice requires a reason and reviewer rather than an implicit blank.

| **Configuration domain** | **Minimum hospital baseline evidence** |
| --- | --- |
| Facility identity | Official name, official code if issued, slug, district, tier/type, address/authorized owner, operational status. |
| Department/service capability | Select only actual services from the 41-service registry; record responsible department owner, evidence of capability and enabled/suspended status. |
| Physical resources | Wards, bed classes, theatres, PACU/recovery, lab sections, imaging modalities/machines, pharmacy/store locations, CSSD, assets and maintenance divisions as applicable. |
| Qualified staff | Hospital Admin/Monitor assignments, staff deployments, departments, specialties, credentials/qualifications, supervisors and coverage. |
| Operating schedule | Hospital calendar, service hours, OPD/OT/on-call patterns, duty schedules, doctor capacity and support hours. |
| Queue configuration | ER/OPD/lab/radiology/pharmacy/blood-bank and other queues; priority policies; no-show/re-entry rules; token/date boundary; display privacy. |
| Diagnostic catalogues | Lab tests, specimen types, methods, units, reference ranges, turnaround targets, direct-access approval list; imaging modality/procedure, preparation and direct-access approvals. |
| Finance | Province fee schedule assigned, any authorized local exception, effective date, exemptions, payment methods, cashier controls, reconciliation. |
| Operational policy | Maintenance divisions, priority/SLA config, IT/helpdesk, complaint escalation, notification channels and module maintenance contacts. |
| Integrations | Simulated/sandbox provider profile for testing; official provider profile disabled until all partner activation gates pass. |
| Test and approval | Technical testing; security/tenant isolation; capacity/concurrency; module end-user testing; defects; training; Director/MS and provincial go-live approvals. |

# 6. Department and 41-Service Capability Registry

Architecture v1.5 Appendix F retains 41 service entries in four groups. This registry is a global template catalogue. A facility activates only its actual approved capabilities, with corresponding staff, hours, resources and support. Local names may be displayed, but stable canonical template codes remain global and unique.

| **Service family** | **Global template entries** |
| --- | --- |
| Medical and allied (11) | Cardiology; Pulmonology; Gastroenterology / Hepatology; Nephrology; Neurology; Paediatrics / Neonatology; General Medicine; Endocrinology / Diabetology; Dermatology; Psychiatry; Medical Oncology. |
| Surgical and allied (12) | General Surgery; Orthopaedics; Obstetrics / Gynaecology; Neurosurgery; Urology; ENT; Ophthalmology; Anaesthesia & Critical Care; Cardiac Surgery; Plastic & Reconstructive Surgery; Paediatric Surgery; Dental & Maxillofacial. |
| Diagnostic and therapeutic support (7) | Pathology & Laboratory Medicine; Radiology & Imaging; Blood Bank & Transfusion; Dialysis Unit; Endoscopy Suite; Physiotherapy & Rehabilitation; Central Sterile Services Department (CSSD). |
| Non-clinical support operations (11) | Stores & Supply Chain; Dietary & Clinical Nutrition; Quality Assurance & Infection Control; Mortuary; Ambulance & Patient Transport; Laundry & Housekeeping; Security & Access Control; EPI / Immunisation; Medical Records & Medico-Legal; HIMS / IT Support; Finance & Accounts. |

## 6.1 Enablement checks by service type

| **Service category** | **Required capability evidence before activation** |
| --- | --- |
| Clinical specialty | Qualified doctor/consultant deployments; approved specialty mapping; clinic hours; OPD schedule/capacity; referral route; room/equipment if needed. |
| Surgical specialty | Surgeon/anaesthesia/nursing availability; theatre and recovery resources; specialty equipment; procedure catalogue; required post-operative bed class. |
| Laboratory | Test catalogue, specimen collection capability, trained staff, equipment/method, reference values, critical result handling, queue/worklist. |
| Radiology | Modality and operational machine, qualified staff/radiologist, preparation/safety checklist, PACS reference integration or approved manual route, maintenance availability. |
| Blood bank/transfusion | Qualified staff, component inventory/storage, compatibility/crossmatch protocol and emergency issue controls. |
| Dialysis/endoscopy/physiotherapy | Real machines/rooms, staffing schedules, service capacity and required clinical orders/safety workflows. |
| CSSD | Soiled/clean processing path, sterilization equipment, qualified operators, cycle/indicator criteria, quarantine and pack traceability. |
| Non-clinical support | Assigned staff/team, operating hours, resources, incident/transaction workflow and relevant finance/audit controls. |

**ENABLEMENT RULE  **A tertiary-only capability or modality must not appear at a hospital that lacks qualified staff, equipment, support services or approved capability. Where appropriate, cross-hospital referral is used instead of making a service selectable.

# 7. Schedule and Capacity Configuration Rules

Each doctor schedule is linked to an active StaffDeployment and HospitalDepartment. A doctor is not selectable unless deployment, specialty/qualification, duty availability and approved capacity all permit the booking.

DoctorSchedule uses scheduleType OPD, OT, ON_CALL or OTHER; dayOfWeek; local startTime/endTime; effectiveFrom/effectiveTo; and scheduleVersion. Schedule patterns are data, not hard-coded logic.

DoctorCapacity types are PATIENTS_PER_SESSION, CONSULTATION_MINUTES and DAILY_LIMIT. Capacity value must be positive and approved; numeric values are supplied by hospital clinical/operational leadership, not software defaults.

Workload recommendation considers existing waiting patients, booked appointments, expected consultation duration, remaining duty hours, approved capacity and clinical priority. Weights and same-day thresholds are TBD.

A queue already being non-empty does not automatically mark a doctor unavailable. At configured capacity, patient receives valid options: next available duty/appointment or another eligible doctor; no silent substitution.

Hospital Admin may manage local schedules/capacity within policy. Hospital Director/MS or delegated authority approves local changes. Any affected booking, OT reservation, staff shift or patient notification must be identified before publishing a change.

# 8. Queue and Emergency Policy Catalogue

| **Queue family** | **Priority discipline from source** | **Configuration responsibility** |
| --- | --- | --- |
| ER / emergency | Qualified clinical triage acuity: RED, ORANGE, YELLOW, GREEN; Code Blue/resuscitation overrides ordinary queues. | Clinical Safety/ER governance defines acuity criteria and escalation. Hospital configures eligible queue/resource routing. |
| OPD | Appointment/arrival/token/capacity rules; doctor recommendation considers workload but cannot override clinical priority or specialty eligibility. | Hospital Admin manages local queue definition and schedule/capacity within policy; clinical owner approves priorities. |
| Laboratory / radiology | STAT/urgent diagnostic priority inherits from clinical urgency/order context, subject to clinical policy. | Lab/Radiology Lead configures local worklists and allowed priorities; clinical governance approves definitions. |
| Pharmacy | Clinical urgency and queue timestamp under approved pharmacy policy; queue lifecycle is distinct from dispense status. | Pharmacy Lead configures local queue flow; Hospital Admin operational setup within policy. |
| Blood bank / scarce resources | Clinical urgency and resource-reservation rules approved by responsible specialty. | Transfusion Medicine / responsible specialty approves priority and resource rules. |
| Other configured services | Service-specific priority discipline explicitly approved and versioned. | Service owner and Hospital Admin within delegated operational policy. |

## 8.1 Queue technical configuration

Queue model stores queueCode, name, queueType, priorityPolicyCode, noShowPolicy and isActive. Queue types include ER, OPD, LAB, RADIOLOGY, PHARMACY, BLOOD_BANK and OTHER.

No-show policy may configure call timeout, skip, recall and re-entry. Exact values are TBD by the hospital/service owner; recall retains original token/event history.

Queue service hours and service-date boundary are hospital/service-specific. Hospital timezone/calendar and day cutover need pilot confirmation.

PostgreSQL QueueCounter and QueueTicket remain authoritative; Redis is rebuildable cache/pub-sub. Token is unique per hospital + queue + serviceDate; idempotency prevents duplicate token creation.

Queue position/priority overrides require an authorized role, reason and additional approval where the policy requires it. No silent position or priority changes.

# 9. Direct-Access Diagnostic Configuration

## 9.1 Laboratory direct access

Clinician order is the default. Only a clinically approved test may be configured for direct access with eligibility and routing rules.

The data dictionary represents laboratory direct access with `LaboratoryTest.requiresOrder = false` and `directAccessApprovalRef`; do not invent a separate `directAccessAllowed` field for lab.

The catalogue also includes specimenTypeCode, turnaroundTargetMinutes and active status. Specimen, container, preparation, method, units, reference ranges and critical thresholds require approved catalogue content.

Lab Lead/clinical governance approves the test and evidence; Hospital Admin may configure the approved local service but may not self-authorize a clinical exception.

## 9.2 Imaging direct access

Clinician authorization is the default. An imaging procedure is direct-access eligible only when `ImagingProcedureCatalog.directAccessAllowed = true` and `directAccessApprovalRef` is present/active.

ImagingProcedureCatalog also holds procedureCode, name, modalityCode, requiresClinicianOrder, preparationPolicyRef and isActive.

Modality codes include XRAY, ULTRASOUND, FLUOROSCOPY, CT and MRI. X-ray may use a conventional worklist; ultrasound/fluoroscopy/CT/MRI may use appointment/resource scheduling per local configuration.

Radiology/Clinical Safety approves preparation, contrast and MRI safety protocols and report/critical finding rules. PACS remains image authority; HMS stores references and reports.

**NO OPEN ACCESS BY DEFAULT  **A diagnostic test or imaging procedure is not direct-access merely because the patient asks for it or an admin toggles a setting. A valid clinical approval reference, approved eligibility and correct routing are required.

# 10. Fee Authority and Version Configuration

Province-wide fees are defined in FeeSchedule with scopeType=PROVINCE. Hospital-specific exception schedules use scopeType=HOSPITAL and an explicit hospitalId.

The Provincial Finance Authority sets province rates. Hospital Admin may manage local prices only within formally delegated limits. The exact job titles, thresholds and exception process are TBD.

FeeScheduleVersion is monotonic and effective-dated; fee lines store serviceCode, serviceName snapshot, amount, exemptionCode and taxCode only if legally applicable.

A rate increase or decrease applies prospectively at its approved effective time. Existing invoices/ledger rows retain the fee version, price and description used when posted.

Free services, exemptions and payer-covered items must record the approved rule/source. Refunds/adjustments use reason, authorization and maker-checker; no posted ledger edit/delete.

Payment methods, cashier variance tolerance, refund thresholds and settlement detail remain TBD until finance authority approval.

# 11. SLA and Operational Target Configuration

| **Priority / target** | **Architecture direction** | **Catalogue status / required owner decision** |
| --- | --- | --- |
| Maintenance P1 Critical | 15-minute response target; 24/7 escalation. Examples: ICU bed/device, OT air-conditioning during outage, oxygen-line fault, generator failure. | [SOURCE: target direction] Hospital-specific SLA may be configured. This is response, not guaranteed resolution. Confirm site coverage and clock. |
| Maintenance P2 Major | Two working-hour response target. Examples: ward monitor, one lift, water pressure loss in a block. | [SOURCE: target direction] Subject to approved local SLA; define working calendar and pause/holiday treatment. |
| Maintenance P3 Routine | 24 working-hour response target. Examples: furniture, minor leak, bulb or door repair. | [SOURCE: target direction] Subject to approved local SLA; not a universal guarantee without local approval. |
| IT helpdesk P1-P4 | Priority codes exist; tickets support assignment and escalation to Provincial IT. | [TBD] Actual response/resolution SLAs, staffed hours and after-hours support (SRS TBD-17). |
| Laboratory turnaround | `LaboratoryTest.turnaroundTargetMinutes` exists for approved per-test target. | [TBD] Per-test/per-site values, clock start/end and exception policy. |
| Critical diagnostic acknowledgement | Critical result/finding alerts require acknowledgement and escalation. | [TBD] acknowledgement target, escalation tiers and out-of-hours responsibility. |
| Complaint resolution | Complaint tracking, routing, status and communication are required. | [TBD] response/resolution windows, escalation and appeal policy. |
| Finance/cashier variance | Exceeding a configured tolerance can generate a ticket and may suspend counter settlement. | [TBD] monetary/percentage threshold, approval and reopening conditions. |

**MODEL GAP  **The database dictionary currently has no fully specified normalized SlaPolicy entity or complete response/resolution clock model. Do not store a new private SLA schema in a module. Agree the schema gap and shared contract before implementation.

# 12. Integration, Notification and Module Health Settings

| **Setting area** | **Contract / current representation** | **Approval / activation rule** |
| --- | --- | --- |
| Provider family/environment | IntegrationProviderConfig: providerCode, providerFamily, environment, contractVersion, endpointBaseUrl, secretReference, enabled, approvedByUserId, effectiveFrom/to. | Development uses SIMULATED; sandbox or official production enabled only after partner specification, credential, legal/data-sharing and conformance gates. |
| Secret and endpoint | endpointBaseUrl is non-secret; secretReference points to a vault reference. | No raw provider credential in database configuration, code, logs or seed data. |
| Retry and timeout | Internal adapter configuration; exact timeout/backoff/provider rate limits not fully represented. | Per-provider settings TBD; bounded retry, idempotency and reconciliation apply. |
| Notifications | Provider/channel/template and Notification delivery status. | Minimum necessary payload; no diagnosis or sensitive clinical narrative in ordinary SMS. Language and quiet hours TBD. |
| Module health | ModuleHealthStatus: moduleCode, optional hospitalId, healthState, maintenanceMessageCode, dependencyState, lastCheckedAt, changedByUserId, effectiveFrom/to. | States HEALTHY, DEGRADED, MAINTENANCE, UNAVAILABLE. Module-specific page; healthy modules continue where dependencies allow. |
| Reporting metrics | Aggregated dashboards and reports from operational data/events. | Metric definitions, denominators, freshness and de-identification rules require reporting owner approval. |

# 13. Role and Permission Boundaries

| **Role** | **Configuration rights relevant to E5** | **Prohibited / approval limit** |
| --- | --- | --- |
| Provincial Super Admin | Registers hospitals; manages Hospital Admin/Monitor assignments; platform and delegated configuration. | Does not set clinical protocol, provincial fee policy or unapproved site SLA; no unrestricted clinical chart. |
| Provincial Health / Finance Policy Authority | Approves provincial clinical/operational/scheduling or fee policy within statutory delegation. | Exact titles/delegations are TBD; finance and clinical policy domains must not be conflated. |
| Hospital Admin | Manages assigned hospital departments, staff/doctor assignments, queues, schedules, operations and local fee settings where delegated. | Cannot affect another hospital; no override of province policy; not a clinical authority by admin role alone. |
| Hospital Director / MS | Approves local schedules/rosters and designated operational decisions within delegation. | Clinical decisions remain with qualified clinicians; must not use management role to edit patient chart. |
| Clinical / Service Lead | Approves direct-access diagnostic lists, clinical queue priority, triage/service rules, critical thresholds and preparation protocols. | Only within professional qualification and delegated clinical governance. |
| Finance Supervisor | Approves delegated refund/adjustment and maker-checker financial workflow. | Cannot set province-wide fee policy unless separately designated; cannot approve own restricted transaction. |
| DC / Provincial Monitor / Hospital Monitor | Aggregate operational report and performance visibility only. | Read-only. Cannot create/edit/approve configuration, schedules, fees, users or workflow; no identifiable patient data. |

**CARDINALITY  **Initial role counts are configuration starting appointments, not database limits: one active Super Admin initially, two Provincial Monitors initially, one primary Hospital Admin and one Hospital Monitor per hospital initially. Additional Hospital Admins, Hospital Monitors and Provincial Monitors may be appointed as needed; no hard-coded cap.

# 14. Hospital Configuration Data Model Alignment

| **Configuration domain** | **Current canonical data anchor** | **What it supports / caution** |
| --- | --- | --- |
| Hospital registry | Hospital, District (GLOBAL) | Hospital is global; hospitalCode, slug, name, tier, districtId, address and status. Official codes/address shape may remain TBD. |
| Department catalogue | DepartmentTemplate (GLOBAL) | Global template, departmentCode, groupCode, name, description, isActive. |
| Hospital department | HospitalDepartment (TENANT) | departmentTemplateId, localName, status, serviceHours, capabilityConfig; one per hospital/template unless approved sub-unit model. |
| Doctor schedule | DoctorSchedule (TENANT) | StaffDeployment + HospitalDepartment + scheduleType/dayOfWeek/start/end/effective range/version. |
| Doctor capacity | DoctorCapacity (TENANT) | StaffDeployment + HospitalDepartment + capacityType/value/effective range/approvedByUserId. |
| Queue | Queue (TENANT) | queueCode/name/queueType/priorityPolicyCode/noShowPolicy/isActive. Display template and full operating-hour schema not yet explicit. |
| Emergency interruption | QueueInterruptionPolicy (TENANT) | triggerCode/reassessmentIntervalMinutes/affectedQueueTypes/notifyPatients/approvedByUserId/effective range. |
| Laboratory direct access | LaboratoryTest (TENANT) | requiresOrder defaults true; false only with directAccessApprovalRef; turnaroundTargetMinutes may be NULL until approved. |
| Imaging direct access | ImagingProcedureCatalog (TENANT) | directAccessAllowed defaults false; directAccessApprovalRef and preparationPolicyRef required for enabled exceptions. |
| Fees | FeeSchedule / FeeScheduleVersion / FeeLine (GLOBAL scope with PROVINCE or HOSPITAL) | Hospital-specific schedule uses explicit hospitalId; versions/effective dates and approvedBy; invoice snapshot remains immutable. |
| SLA targets | MaintenanceTicket / LaboratoryTest / ITSupportTicket plus config policy | Some target fields exist, but a full normalized SLA policy/clock model is not yet specified. |
| Onboarding and config version | HospitalGoLiveCheck / HospitalConfigurationVersion (TENANT) | Checklist phase/status/evidence/tester/approver; versionNumber/payload/reason/actor/approval/effectiveFrom/status. |
| Provider environment | IntegrationProviderConfig (GLOBAL) | Provider family/environment/contract version/endpoint/secret reference/enabled/approval/effective dates. |

## 14.1 Schema gaps to resolve, not work around

| **Gap ID** | **Area** | **Required resolution** |
| --- | --- | --- |
| CFG-GAP-01 | SLA policy and working calendar | No full normalized model is defined for priority-to-response/resolution clock, working calendar, pause reason, escalation tiers and actuals. Decide SlaPolicy/SlaTarget representation before SLA feature freeze. |
| CFG-GAP-02 | Queue display template and hours | Architecture states display templates and operating hours are configurable, but Queue table currently lists queueCode/name/type/priorityPolicyCode/noShowPolicy/isActive. Define typed/shared config schema and privacy-safe display contract. |
| CFG-GAP-03 | Clinical policy approval references | Some configs store approvalRef strings. Define authoritative approval record/document reference, validity/expiry, reviewer and supersession rules; do not accept free-text reference as sufficient without governance. |
| CFG-GAP-04 | Service calendar/timezone | HospitalDepartment.serviceHours exists, but full holiday/exception calendar, timezone and service-day boundary model is not fully specified. |
| CFG-GAP-05 | ConfigurationPayload contract | HospitalConfigurationVersion.configurationPayload is JSONB. Each supported shape requires an explicit schemaVersion, validation rules and owning module; core relational entities remain typed. |
| CFG-GAP-06 | Department capability configuration schema | HospitalDepartment.capabilityConfig is versioned JSONB but exact per-service schema and validation catalogue needs to be defined from pilot service profiles. |
| CFG-GAP-07 | Fee delegation model | FeeSchedule has scope/approvedBy, but detailed delegation limits, approver matrix, local exception caps and authority evidence need formal rule representation. |

**SCHEMA FREEZE RULE  **If a required setting has no approved typed field or versioned schema, create a coordinated database/API change request. Do not add an arbitrary JSON key or a module-private config table in a feature branch.

# 15. Hospital Onboarding and Go-Live Configuration Process

| **Step** | **Required configuration and evidence** |
| --- | --- |
| 1. Registry creation | Create Hospital and District linkage; verify official name/code/slug/tier/owner and initial status CONFIGURING. |
| 2. Capability selection | Select only actual services from 41 templates; record excluded/not-operated capabilities and referral destination where appropriate. |
| 3. Resource and people setup | Create departments, wards, beds, theatres/PACU, labs, modalities/machines, pharmacies/stores/CSSD, assets, qualified staff deployments and department assignments. |
| 4. Service and schedule setup | Configure service hours, doctor OPD/OT/on-call schedules, approved capacity, queue policies, emergency interruption, direct-access diagnostic catalogues and local operational calendars. |
| 5. Fee and support setup | Assign active provincial fee schedule, approved local exceptions, payment methods, cashier controls, maintenance/IT support SLAs and complaint escalation. |
| 6. Integrations and notifications | Configure realistic simulated providers in development/testing; verify official activation remains disabled pending provider and legal approval; configure approved message templates/channels. |
| 7. Publish configuration version | Validate references, authority, effective dates, conflicts and impact; approve and publish versioned configuration. |
| 8. Technical and security testing | Test role/scope isolation, module configuration, resource constraints, concurrency, backups/recovery, module degradation, provider failures and audit. |
| 9. End-user testing and training | Doctor, nurse, receptionist, diagnostic, pharmacy, finance, HR, works and IT users test each enabled service from their real role perspective; close critical/high defects; train staff. |
| 10. Approval and activation | Record HospitalGoLiveCheck evidence by phase; obtain authorized Director/MS and provincial/government approval; only then move Hospital.status to ACTIVE. |

**GO-LIVE GATE  **HospitalGoLiveCheck phases are CONFIGURATION, TECHNICAL_TEST, UAT, TRAINING, GO_LIVE and HYPERCARE. Statuses include NOT_STARTED, IN_PROGRESS, PASSED, FAILED and WAIVED_WITH_APPROVAL. A waiver requires explicit competent approval and evidence; developers cannot self-waive a failed gate.

# 16. Configuration Validation and Acceptance Tests

| **Test ID** | **Scenario** | **Passing evidence** | **Traceability** |
| --- | --- | --- | --- |
| CFG-T01 | Add hospital without code change | Create a new registry record with unique hospitalId/slug and no new deployment/schema per tenant; existing hospitals continue unaffected. | ORG-001..003 |
| CFG-T02 | Enable only real capabilities | Enable one service at one hospital; verify it is absent from another hospital and disabled service cannot be booked. | ORG-004; CFG-001 |
| CFG-T03 | Department lifecycle | PLANNED -> ACTIVE only with required people/resources/capability; SUSPENDED prevents new booking; historical data remains. | ORG-004..005; CFG-002 |
| CFG-T04 | Doctor eligibility/capacity | Only active deployment, specialty/qualification, duty and capacity doctors appear; non-empty queue alone does not make unavailable. | OPD-002..008 |
| CFG-T05 | Schedule versioning/change | Schedule pattern effective date changes; affected appointments/resources identified and approval/audit recorded. | OPD-008..010; IAM-008 |
| CFG-T06 | Emergency interruption | Approved reassessment interval applies only to affected shared resource; unrelated OPD continues; no automatic resumption after interval. | BR-008; ER/OPD |
| CFG-T07 | Queue policy/uniqueness | Queue configuration controls priority/no-show; token uniqueness and idempotency hold after retries/Redis restart. | QUE-001..012; BR-009 |
| CFG-T08 | Lab direct access | Default requiresOrder=true; non-allowlisted direct request is blocked; approval reference and routing are required. | LAB-001..003 |
| CFG-T09 | Imaging direct access | directAccessAllowed defaults false; missing/expired approval reference blocks direct access; modality/resource unavailable cannot be booked. | RAD-001..005; IMG-001 |
| CFG-T10 | Fee authority / effective dates | Unauthorized local rate rejected; authorized fee increase/decrease applies prospectively; previous invoice unchanged. | FIN-001..005; BR-014 |
| CFG-T11 | Maintenance SLA | P1/P2/P3 targets loaded only with approved local values; response clock and escalation evidence match the approved calendar. | MNT-001..007; SRS TBD-17 |
| CFG-T12 | Role/config isolation | Hospital Admin for Hospital A cannot change Hospital B; DC/monitor cannot edit or approve any setting. | IAM-005..010; BR-005..006 |
| CFG-T13 | Version/audit | Each published config has version, actor, reason, approver, effective time, before/after and audit event; prior version remains available. | NFR-MNT-002; IAM-012; AUD |
| CFG-T14 | Go-live gate | Hospital cannot become ACTIVE until required configuration, technical, UAT, training and approval checks pass. | ORG-005..008; ONB-001 |
| CFG-T15 | Module deactivation/degradation | Suspending a module/service prevents new allocations but does not delete history; unrelated healthy modules continue where dependencies allow. | BR-018..019; IT/NFR-AVL |

# 17. TBD Register and Decision Owners

| **ID** | **Decision/value required** | **Decision owner** | **Required by** |
| --- | --- | --- | --- |
| CFG-TBD-01 | Official hospital/district registry codes, facility tiers, authorized owner and pilot hospital. | Provincial Health Department / Programme Sponsor | Before pilot baseline/backlog freeze. |
| CFG-TBD-02 | Hospital-specific departments/services, equipment, rooms, staff, hours and capabilities. | Each Hospital Management / Department Champions | During each hospital onboarding. |
| CFG-TBD-03 | Timezone, service-day cutover, public holidays and local calendar. | Pilot Hospital Operations / Technical Lead | Before OPD/queue and schedule acceptance. |
| CFG-TBD-04 | Doctor specialty eligibility, workload weights, daily capacity and consultation duration. | Hospital Clinical Leadership | Before OPD pilot acceptance. |
| CFG-TBD-05 | Doctor duty/OPD/OT/on-call schedule patterns and approval hierarchy. | Hospital Admin / Director-MS / Clinical Operations | Before schedule publishing. |
| CFG-TBD-06 | Queue priority functions, call timeouts, no-show windows, recall limits and public display fields. | Queue Service Owner / Clinical Leads / Privacy Owner | Before queue pilot acceptance. |
| CFG-TBD-07 | 15-20 minute emergency/OPD reassessment setting by hospital and clinical escalation rules. | ER Clinical Governance / Hospital Clinical Leadership | Before emergency/OPD acceptance. |
| CFG-TBD-08 | Lab test catalogue, specimen types/containers, preparation, methods, units, reference ranges, critical thresholds and direct-access list. | Lab Director / Pathology Governance | Before laboratory clinical validation. |
| CFG-TBD-09 | Radiology procedure catalogue, prep/contrast/MRI safety, direct-access list and PACS/RIS mapping. | Radiology Lead / Clinical Safety | Before radiology validation. |
| CFG-TBD-10 | OT priority, clinical waiting targets, theatre hours, procedure duration, staff/equipment/PACU/bed requirements. | Surgical / Anaesthesia / OT Governance | Before OT go-live. |
| CFG-TBD-11 | Ward classes, isolation constraints, bed fallback and overflow rules. | Hospital Clinical Leadership / Bed Management | During pilot onboarding. |
| CFG-TBD-12 | Medicine formulary, dose/unit, controlled medicine and inventory UOM/valuation policy. | Pharmacy & Therapeutics Committee / Stores | Before pharmacy live use. |
| CFG-TBD-13 | Official province-wide rates, exemptions, payer coverage and hospital-specific local fee delegation. | Provincial Finance Authority | Before financial live use. |
| CFG-TBD-14 | Payment methods, cashier variance tolerance, refund thresholds and maker-checker authority. | Finance Authority / Internal Audit | Before cashier/finance acceptance. |
| CFG-TBD-15 | P1/P2/P3 local maintenance SLA, IT support SLA, working calendar and out-of-hours staffing. | Provincial IT / Works / Hospital Operations | Before pilot go-live. |
| CFG-TBD-16 | Complaint category response/resolution targets and escalation route. | Patient Support / Programme Operations | Before complaints acceptance. |
| CFG-TBD-17 | Notification language, template, channel, quiet-hours and patient communication policy. | Product Owner / Privacy / Government Authority | Before patient-facing UAT. |
| CFG-TBD-18 | Provider official contracts, credentials, retry/timeouts, callback rules and legal/data-sharing approvals. | Government/External Provider Owners / Integration Lead | Before official provider activation. |
| CFG-TBD-19 | Retention/archival schedule and lawful record disclosure. | Government Records / Legal / Data Controller | Before production data. |
| CFG-TBD-20 | Metric definitions, dashboard refresh, target bands and export rules. | Provincial Reporting / Clinical / Finance Leads | Before dashboard sign-off. |
| CFG-TBD-21 | Normalized SLA policy schema, queue display/service calendar schema and capabilityConfig versioned shapes. | Data Architect / Backend Lead / Module Owners | Before Prisma/API contract freeze. |

# 18. Ownership, Approval and Change Review Checklist

| **Approval item** | **Approver / owner** | **Status** |
| --- | --- | --- |
| Hospital registry and service capability inventory approved | Programme Owner / Hospital Admin / Department Champions | Pending |
| Schedules, doctor capacity and OPD workload policy approved | Hospital Clinical Leadership / Director-MS | Pending |
| Queue priorities, no-show and emergency interruption approved | Clinical Safety / Queue Service Owner | Pending |
| Laboratory catalogue/direct-access and turnaround thresholds approved | Lab Director / Clinical Governance | Pending |
| Radiology catalogue/direct-access and preparation policy approved | Radiology Lead / Clinical Safety | Pending |
| OT, bed, PACU and resource capability/priority policy approved | OT Governance / Surgery / Anaesthesia / Bed Management | Pending |
| Fee authority and rates/exemptions/delegations approved | Provincial Finance Authority / Audit | Pending |
| Maintenance and IT service targets approved | Works / Provincial IT / Hospital Operations | Pending |
| Configuration schema/versioning and data model gaps resolved | Data Architect / Backend Lead | Pending |
| Hospital test, UAT, training and activation gates approved | QA Lead / Hospital Director-MS / Provincial Go-Live Authority | Pending |

**SIGN-OFF STATUS  **This catalogue is v0.1 and is not an authorization to use unapproved clinical, financial or operational settings. Each row must have an owner, a verified value or a documented TBD, a scope and a change/approval history before activation.

# Appendix A. Complete 41 Department / Service Registry

| **Service group** | **Global DepartmentTemplate display name** |
| --- | --- |
| Medical and allied | Cardiology |
| Medical and allied | Pulmonology |
| Medical and allied | Gastroenterology / Hepatology |
| Medical and allied | Nephrology |
| Medical and allied | Neurology |
| Medical and allied | Paediatrics / Neonatology |
| Medical and allied | General Medicine |
| Medical and allied | Endocrinology / Diabetology |
| Medical and allied | Dermatology |
| Medical and allied | Psychiatry |
| Medical and allied | Medical Oncology |
| Surgical and allied | General Surgery |
| Surgical and allied | Orthopaedics |
| Surgical and allied | Obstetrics / Gynaecology |
| Surgical and allied | Neurosurgery |
| Surgical and allied | Urology |
| Surgical and allied | ENT |
| Surgical and allied | Ophthalmology |
| Surgical and allied | Anaesthesia & Critical Care |
| Surgical and allied | Cardiac Surgery |
| Surgical and allied | Plastic & Reconstructive Surgery |
| Surgical and allied | Paediatric Surgery |
| Surgical and allied | Dental & Maxillofacial |
| Diagnostic and therapeutic support | Pathology & Laboratory Medicine |
| Diagnostic and therapeutic support | Radiology & Imaging |
| Diagnostic and therapeutic support | Blood Bank & Transfusion |
| Diagnostic and therapeutic support | Dialysis Unit |
| Diagnostic and therapeutic support | Endoscopy Suite |
| Diagnostic and therapeutic support | Physiotherapy & Rehabilitation |
| Diagnostic and therapeutic support | Central Sterile Services Department (CSSD) |
| Non-clinical support | Stores & Supply Chain |
| Non-clinical support | Dietary & Clinical Nutrition |
| Non-clinical support | Quality Assurance & Infection Control |
| Non-clinical support | Mortuary |
| Non-clinical support | Ambulance & Patient Transport |
| Non-clinical support | Laundry & Housekeeping |
| Non-clinical support | Security & Access Control |
| Non-clinical support | EPI / Immunisation |
| Non-clinical support | Medical Records & Medico-Legal |
| Non-clinical support | HIMS / IT Support |
| Non-clinical support | Finance & Accounts |

# Appendix B. Configuration Code Index

| **#** | **Catalogue code** | **#** | **Catalogue code** |
| --- | --- | --- | --- |
| 1 | CFG-HOSP-001 | 42 | CFG-RAD-005 |
| 2 | CFG-HOSP-002 | 43 | CFG-RAD-006 |
| 3 | CFG-HOSP-003 | 44 | CFG-RAD-007 |
| 4 | CFG-HOSP-004 | 45 | CFG-IPD-001 |
| 5 | CFG-HOSP-005 | 46 | CFG-IPD-002 |
| 6 | CFG-HOSP-006 | 47 | CFG-IPD-003 |
| 7 | CFG-HOSP-007 | 48 | CFG-IPD-004 |
| 8 | CFG-DEPT-001 | 49 | CFG-OT-001 |
| 9 | CFG-DEPT-002 | 50 | CFG-OT-002 |
| 10 | CFG-DEPT-003 | 51 | CFG-OT-003 |
| 11 | CFG-DEPT-004 | 52 | CFG-OT-004 |
| 12 | CFG-DEPT-005 | 53 | CFG-OT-005 |
| 13 | CFG-DEPT-006 | 54 | CFG-PHR-001 |
| 14 | CFG-DEPT-007 | 55 | CFG-PHR-002 |
| 15 | CFG-STAFF-001 | 56 | CFG-PHR-003 |
| 16 | CFG-SCH-001 | 57 | CFG-STR-001 |
| 17 | CFG-SCH-002 | 58 | CFG-CSSD-001 |
| 18 | CFG-SCH-003 | 59 | CFG-FEE-001 |
| 19 | CFG-SCH-004 | 60 | CFG-FEE-002 |
| 20 | CFG-SCH-005 | 61 | CFG-FEE-003 |
| 21 | CFG-SCH-006 | 62 | CFG-FEE-004 |
| 22 | CFG-HR-001 | 63 | CFG-FEE-005 |
| 23 | CFG-QUE-001 | 64 | CFG-FEE-006 |
| 24 | CFG-QUE-002 | 65 | CFG-FEE-007 |
| 25 | CFG-QUE-003 | 66 | CFG-SLA-001 |
| 26 | CFG-QUE-004 | 67 | CFG-SLA-002 |
| 27 | CFG-QUE-005 | 68 | CFG-SLA-003 |
| 28 | CFG-ER-001 | 69 | CFG-SLA-004 |
| 29 | CFG-ER-002 | 70 | CFG-SLA-005 |
| 30 | CFG-QUE-006 | 71 | CFG-SLA-006 |
| 31 | CFG-LAB-001 | 72 | CFG-SLA-007 |
| 32 | CFG-LAB-002 | 73 | CFG-SLA-008 |
| 33 | CFG-LAB-003 | 74 | CFG-INT-001 |
| 34 | CFG-LAB-004 | 75 | CFG-INT-002 |
| 35 | CFG-LAB-005 | 76 | CFG-INT-003 |
| 36 | CFG-LAB-006 | 77 | CFG-INT-004 |
| 37 | CFG-LAB-007 | 78 | CFG-NOT-001 |
| 38 | CFG-RAD-001 | 79 | CFG-NOT-002 |
| 39 | CFG-RAD-002 | 80 | CFG-HEALTH-001 |
| 40 | CFG-RAD-003 | 81 | CFG-REPORT-001 |
| 41 | CFG-RAD-004 | 82 | CFG-DATA-001 |

# Appendix C. Source References

| **Source** | **Sections used** |
| --- | --- |
| Architecture v1.5 | §1.6 configuration/policy boundary; §4.1 hospital registry; §4.2 authority structure; §6.4-6.5 doctor choice and emergency OPD interruption; §7.1 queue configuration; §12.3 maintenance priority defaults; §13.3 configurable fee schedules; §§15.1-15.3 dashboard audiences and monitoring analytics; Appendix E E5; Appendix F 41-service registry. |
| SRS v0.1 | ORG-001..008; IAM-005..012; OPD-001..010; QUE-001..012; LAB-001..015; RAD-001..011; OT-001..013; FIN-001..015; MNT-001..007; NFR-MNT-002; BR-005..020; TBD-01..20. |
| Database ERD & Data Dictionary v0.1 | DepartmentTemplate; Hospital/HospitalDepartment; DoctorSchedule/DoctorCapacity; Queue/QueueInterruptionPolicy; LaboratoryTest/ImagingProcedureCatalog; FeeSchedule/FeeScheduleVersion/FeeLine; HospitalGoLiveCheck/HospitalConfigurationVersion; IntegrationProviderConfig; constraints CFG-001, IMG-001, ONB-001, FIN-001. |
| Roles & Permissions Matrix v0.1 | §§2-4 role scope/authority; §7 module permission matrix; §9 configuration/scheduling/fee permission codes; §10 prohibited operations; §11 audit/enforcement. |
| Master Module Specifications v0.1 | M02 Hospital Registry and Onboarding; M06 OPD/Scheduling; M07 Queue; M08 Laboratory; M09 Radiology; M10 IPD; M11 OT; M12 Pharmacy/Stores/CSSD; M14 Works; M15 IT; M16 Finance; M18 Integrations; M19 Reporting; §23 41-service catalogue; §28 hospital go-live gate. |
| API & Module Contracts v0.1 | §§3-5 shared naming, command/error and concurrency contracts; §6 module ownership; §8 provider interfaces; §11 repository/PR rules; §12 contract testing. |

KP-HMS-CFG-001  |  v0.1  |  10 November 2026  |  Page