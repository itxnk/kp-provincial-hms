KP PROVINCIAL HMS  |  SOFTWARE REQUIREMENTS SPECIFICATION

**SOFTWARE REQUIREMENTS**
**SPECIFICATION**

**Provincial Hospital Management System**

Government hospitals of Khyber Pakhtunkhwa

| **DOCUMENT STATUS  **SRS v0.1 - initial requirements baseline derived from the project-owner-approved Final Architecture v1.5 and decisions approved during the requirements discussions. It is ready for structured review and detailed design, but clinical, legal, government-policy and site-specific values marked TBD must be confirmed by their authorized owners. |
| --- |

**Source baseline: **KP Provincial HMS Final Architecture Blueprint v1.5, issued 10 November 2026.

**System coverage: **Participating Government Hospitals - tertiary, DHQ and THQ facilities across KP.

**Architecture: **Centrally operated modular monolith; one logical PostgreSQL database/schema; hospital-scoped operations.

**Initial interface: **Responsive browser-based Patient Portal, Hospital Portal and Provincial Command Centre; no physical kiosk hardware in initial scope.

**Prepared for: **Project owner, product/design team, developers, QA, clinical representatives and future government stakeholders.

**Status limitation: **This SRS is not a government approval, clinical protocol, legal opinion or production certification.

# Document Control

| **Field** | **Value** |
| --- | --- |
| Document title | KP Provincial Hospital Management System - Software Requirements Specification |
| Document ID | KP-HMS-SRS-001 |
| Version | 0.1 |
| Date | 10 November 2026 |
| Status | Initial requirements baseline for review |
| Controlling architecture | Final Architecture Blueprint v1.5 |
| Supersedes | No prior SRS; derived from architecture and approved project decisions. |
| Primary purpose | Define observable system requirements and acceptance evidence before implementation. |
| Approval authority | Project owner for product scope; competent government, clinical, legal and data authorities for their respective policies. |

## Revision History

| **Version** | **Date** | **Change** |
| --- | --- | --- |
| 0.1 | 10 Nov 2026 | Initial SRS baseline derived from Architecture v1.5 and approved scope decisions. Detailed policy values remain in the TBD register. |

## Source and interpretation rules

Architecture v1.5 is the controlling source for system structure, module scope and corrected architecture decisions.

Requirements explicitly approved by the project owner in discussion are included as requirements in this SRS.

Where the architecture identifies policy or clinical values as subject to approval, this SRS records a configurable requirement and marks the exact value TBD.

No external government API is represented as live or officially verified until the authorized provider has actually returned a valid response.

The requirements are testable statements. Implementation choices may change only through approved change control and must preserve the requirement intent.

| **IMPORTANT  **Do not treat this SRS v0.1 as a completed government procurement specification. It is the project requirements baseline to be reviewed, traced to tests and refined with the selected pilot hospital and authorized policy owners. |
| --- |

# Contents

1. Introduction and Purpose

2. Scope and System Boundaries

3. Overall Product Description

4. User Classes, Roles and Access Scope

5. Functional Requirements

6. External Interface Requirements

7. Data Requirements

8. Business Rules and State Models

9. Non-Functional Requirements

10. Use Cases and End-to-End Scenarios

11. Acceptance and Verification Strategy

12. Assumptions, Dependencies and TBD Register

13. Traceability to Architecture v1.5

Appendix A. Department Registry

Appendix B. Initial Logical Entity Catalogue

Appendix C. Glossary

# 1. Introduction and Purpose

## 1.1 Purpose

This Software Requirements Specification (SRS) defines the functional and non-functional requirements for the KP Provincial Hospital Management System. It translates the approved architecture into requirements that can be designed, implemented, reviewed and verified. The system is intended to support a centralized, paperless operating model across participating government hospitals in Khyber Pakhtunkhwa.

## 1.2 Intended audience

| **Audience** | **How this SRS is used** |
| --- | --- |
| Project owner / product owner | Confirm scope, priorities and acceptance. |
| Architect / database designer | Produce ERD, schema, constraints and domain boundaries. |
| Developers | Implement requirements in bounded, testable increments. |
| QA / security testers | Derive functional, integration, negative, load and security tests. |
| Clinical representatives | Validate workflows, safety controls and clinical policy values. |
| Hospital management and end users | Validate role workflows, configuration and site readiness. |
| Government / programme stakeholders | Review scope, governance, auditability and readiness evidence. |

## 1.3 Product overview

The HMS is a single centrally operated platform with one codebase and a shared logical PostgreSQL database. Hospital identity and configuration are represented as data. Operational records are hospital-scoped. Patient identity is provincial and patient clinical history can be made available across hospitals to authorized clinicians under care-purpose controls. The first release is a responsive web application.

## 1.4 Definitions and conventions

“Shall” means mandatory requirement. “Should” means recommended requirement subject to approval. “May” means optional/configurable capability.

“Hospital” means a participating tertiary, DHQ or THQ government facility.

“Encounter” means one hospital-specific care episode linked to one patientId and one hospitalId.

“patientId” is the permanent internal patient UUID. CNIC/B-Form is the mandatory normal-registration identity, not the database primary key.

“TBD” means the architecture does not provide the value or policy; the authorized owner must decide it before the affected workflow is finalized.

# 2. Scope and System Boundaries

## 2.1 In-scope capabilities

Patient identity, normal and assisted registration, emergency temporary registration, patient portal and longitudinal record.

ER triage, OPD doctor selection and capacity-aware queue allocation, encounter management, referrals, admission and discharge.

Queue tokens and worklists for ER, OPD, laboratory, radiology, pharmacy and other configured services.

Laboratory and radiology orders, sample/study tracking, verification, reporting and patient release.

IPD, wards, beds, bed assignments/transfers, OT/theatre schedules, surgical waiting lists and PACU/recovery.

Pharmacy formulary, inventory, dispensing, central and sub-pharmacy stock, stores and CSSD.

Global staff identity, hospital deployments, HR, attendance inputs, leave and roster generation/approval.

Maintenance, housekeeping, asset holds, repair verification and hospital/provincial IT helpdesk.

Operational finance: fee schedules, charges, billing, receipts, payments, refunds, cashier shifts, adjustments and reconciliation.

Provincial and hospital administration, DC/monitor dashboards, complaints, reports, audit, security and external integration adapters.

## 2.2 Out of scope for the initial release

Physical self-service kiosk hardware and kiosk-specific offline workflows.

Payroll and full double-entry government accounting; relevant data may be exported to government finance systems.

Image storage inside HMS; PACS remains the image archive and HMS stores study references and reports.

Live production activation of government APIs before official specifications, credentials, data-sharing/legal approvals and partner access are supplied.

Autonomous diagnosis, autonomous triage decisions, or autonomous clinical decisions about admission, treatment or discharge.

## 2.3 System boundary

| **Inside the HMS** | **External / governed outside the HMS** |
| --- | --- |
| Patient, encounter and operational workflow records. | NADRA identity service and its official identity decision. |
| Orders, samples, imaging study references and reports. | PACS image archive; external LIS/RIS where applicable. |
| Operational fee catalogue, billing ledger, payment and reconciliation records. | Official payer adjudication and government accounting systems. |
| HMS-side API adapters, outbox, integration logs and reconciliation. | Official partner endpoint contracts, credentials, legal authority and certification. |
| Audit, access controls, dashboards and hospital configuration. | Clinical protocols, official fee decisions, legal/privacy decisions, staffing policy and statutory delegation. |

# 3. Overall Product Description

## 3.1 Product perspective

The product is a modular monolith. One Next.js application provides the browser interfaces. Domain services implement module logic. PostgreSQL is authoritative for clinical, operational, queue, stock and financial records. Redis supports cache and real-time display updates only. Background workers and webhook handlers use the same domain command layer, authorization, tenant context, audit and idempotency controls as the web application.

## 3.2 User-facing interfaces

| **Interface** | **Principal users** | **Main functions** |
| --- | --- | --- |
| Patient Portal | Patients and authorized guardians | Registration, hospital/department/doctor selection, appointment/token status, complaint submission, released personal records/reports/prescriptions/discharge summaries. |
| Hospital Portal | Reception, clinicians, nursing, diagnostics, pharmacy, finance, HR, maintenance, IT, hospital administrators | Role-specific workstations, queues, care workflows, hospital operations, configuration and reports. |
| Provincial Command Centre | Super Admin, DC, provincial monitors, designated policy/compliance users | Hospital registry and administration, province-wide aggregate monitoring, configuration/policy governance, security and operational oversight. |

## 3.3 Operating environment

Modern desktop and mobile browsers over secure network connections.

Central provincial hosting with stateless application replicas and PostgreSQL high availability/disaster recovery.

Hospital users access the same central system through hospital-scoped workspaces.

No physical kiosks are required for the first release. Receptionist-assisted registration is available through the Hospital Portal.

If internet or central service is unavailable, the application must clearly report service status; hospitals follow approved downtime procedures.

## 3.4 Technology constraints

The architecture baseline is Next.js 16 App Router, React 19.3, Node.js 26 LTS, TypeScript 7 strict mode, PostgreSQL 18, Prisma ORM 7, Redis 8, Auth.js v5, Docker/OCI containers and Kubernetes 1.37. Exact patch versions, compatibility, security support and package lockfiles must be verified at engineering kickoff. No release candidate or preview dependency should be used in production.

# 4. User Classes, Roles and Access Scope

## 4.1 Governance roles

| **Role** | **Initial appointment** | **Primary permissions and boundaries** |
| --- | --- | --- |
| Provincial Super Admin | One active account initially; controlled replacement/handover | Creates and manages hospital admins and monitors; registers hospitals; manages platform and delegated configuration; assigns permissions; monitors system health. Does not automatically receive unrestricted clinical-record access. |
| Deputy Commissioner (DC) | As assigned to districts; latest project decision: province-wide read-only view | Views all-hospital aggregate operational and performance data. Cannot edit, configure, assign, approve or operate hospital workflows. Cannot view identifiable patient records. |
| Provincial Monitors | Two initially; expandable | Read-only aggregate monitoring of all hospitals and workflow performance. Cannot take operational actions or view identifiable patient records. |
| Hospital Admin | One primary per hospital initially; expandable | Manages assigned hospital: onboarding/configuration, staff/doctor assignments, departments, schedules, queues, stock configuration, complaints, local fee settings within delegated provincial policy, reports and ticket assignment. No automatic clinical chart access. |
| Hospital Monitor | One per hospital initially; expandable | Read-only aggregate monitoring of assigned hospital. Cannot edit schedules, users, fees, stock, records or operational settings. No identifiable patient record access. |
| Hospital Director / Medical Superintendent | Per hospital | Approves local schedules, rosters and designated operational decisions within delegation; does not replace clinical decision authority. |
| Provincial Health / Finance Policy Authority | As formally designated | Sets province-wide clinical/operational/fee policies within statutory delegation. Exact role titles and legal delegation remain TBD. |

## 4.2 Clinical and operational roles

| **Role** | **Primary responsibility / permission boundary** |
| --- | --- |
| Consultant / Specialist | Clinical disposition, admission confirmation where required, signed discharge, clinical overrides with reasons. |
| Medical Officer / TMO | Consultation, orders, prescriptions and admission requests within approved authority. |
| Nurse (Ward/ER/OT) | Triage within professional scope, nursing records, medication rounds, fault reporting and bed handover/cleaning request. |
| Paramedic | Pre-hospital findings and assigned ER support. |
| Pharmacist | Prescription validation, dispensing, allergy/interaction checks and pharmacy inventory operations. |
| Lab Technician / Diagnostic Professional | Assigned specimen/study worklists, processing, result entry and verification only at appropriate qualification level. |
| Registration Officer | Patient identity capture, assisted registration and permitted demographic corrections. |
| Medical Records Officer | Identity/demographic correction requests, duplicate review, merge/reconciliation and records governance; no independent clinical amendments. |
| Billing Officer | Charges, invoices, payments and billing complaints; no complete clinical chart by default. |
| Finance Supervisor | Approval of delegated financial adjustments/refunds with maker-checker separation. |
| Patient Support Officer | Complaint receipt, categorization, routing, status and patient communication; case-specific minimum information. |
| Compliance Officer | Detailed audit investigation under assigned, time-limited scope; detailed access audited. |
| Janitorial / Housekeeping | Bed turnover, cleaning and housekeeping tasks; separate from technical maintenance trades. |
| Security Staff | Gate-post duties, visitor incidents and security task records. |
| IT Support | Local account, device, workstation, printer, network and HMS support tickets; no clinical data access. |
| Administration Staff | Scoped administrative configuration and reports. |

## 4.3 Access control principles

Access shall be based on current account, role, permission, scope, active deployment, target record ownership and care/operational relationship.

Assignments shall be data-driven and scoped to PROVINCE, DISTRICT or HOSPITAL. There is no hard-coded limit on admins or monitors.

DC and monitors receive read-only aggregate views; they never receive identifiable patient chart access as part of monitoring.

Hospital Admin may manage hospital operations but does not receive automatic access to clinical charts.

Clinicians may access relevant patient history across hospitals when there is a legitimate care purpose; originating-hospital encounters are not editable by other hospitals.

Role or scope change, suspension, transfer or revocation must promptly invalidate/re-evaluate active sessions.

# 5. Functional Requirements

The requirements below are normative for the intended product. “Configurable” means the application provides authorized settings and validation; the initial value must be supplied by the responsible owner. Every requirement must be linked to one or more implementation tickets and verification tests.

## 5.1 Hospital Registry and Onboarding

Hospitals are data/configuration records. There is no hard-coded upper limit and no separate application deployment per hospital.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| ORG-001 | The system shall maintain one global Hospital Registry with a unique hospitalId and unique URL slug for every participating facility. | Duplicate IDs/slugs are rejected; a new registry record can be created by authorized Super Admin. |
| ORG-002 | The registry shall capture official name, facility tier, district, operational status, authorized owner and configuration metadata. | Required fields validated; authorized user can view/change according to scope. |
| ORG-003 | The system shall allow any number of hospitals to be added without a code branch or separate database. | Add a test hospital using configuration only; existing hospitals continue functioning. |
| ORG-004 | The system shall allow each hospital to enable only the departments, services, modalities and resources it actually operates. | Disabled services cannot be selected or booked at that hospital. |
| ORG-005 | The system shall provide an onboarding workflow for departments, wards, beds, theatres, PACU, laboratories, imaging machines, pharmacies, stores and assets. | Checklist status is saved and each configured resource is testable. |
| ORG-006 | The system shall support assignment of Hospital Admin, Hospital Monitor and departmental staff roles during onboarding. | Assignments are scoped to the new hospital and audited. |
| ORG-007 | The system shall require technical testing, end-user testing, defect closure, training and authorized approval before hospital activation. | Hospital cannot enter operational status until all mandatory go-live gates pass. |
| ORG-008 | The system shall retain an onboarding checklist and evidence for each hospital. | Reviewers can inspect configuration, tests, user acceptance and approvals. |

## 5.2 Authentication, Administration and Role Management

Governance authority is separated from clinical authority and from read-only monitoring.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| IAM-001 | The system shall authenticate staff through unique accounts and secure password storage using an approved password-hashing algorithm. | No plaintext password is stored; login tests pass. |
| IAM-002 | Privileged users, including Super Admin, DC, monitors and Hospital Admin, shall use MFA. | MFA is enforced for each configured privileged account. |
| IAM-003 | Patient Portal authentication shall use a verified registered phone plus OTP or another approved secure method; CNIC/B-Form alone shall not be treated as a login secret. | Identity number alone cannot authenticate a patient. |
| IAM-004 | The system shall support configurable User, Role, Permission and UserRoleAssignment records with province/district/hospital scope. | Role assignment scope is validated and queryable. |
| IAM-005 | The Super Admin shall be able to create, assign, suspend and remove Hospital Admin and Monitor assignments within the approved authority model. | Assignment changes take effect and are audited. |
| IAM-006 | The system shall allow additional admins and monitors beyond the initial one/two-per-scope starting counts. | No fixed cardinality constraint blocks additional valid assignments. |
| IAM-007 | Hospital Admin shall manage operational staff and doctors assigned to their hospital, including department and role deployment within delegated permissions. | Hospital Admin cannot change another hospital deployment. |
| IAM-008 | Hospital Admin shall manage local department, doctor, OPD/OT schedule and capacity configuration within approved policy. | Schedule updates use versioning, authority checks and audit. |
| IAM-009 | DC shall receive read-only aggregate performance access for all hospitals in KP under the latest approved project decision. | DC can view province-wide aggregates but all mutation actions and patient-identifiable views are denied. |
| IAM-010 | Provincial and hospital monitors shall have read-only aggregate monitoring permissions and no operational action permissions. | Attempts to edit, approve or manage are rejected server-side. |
| IAM-011 | The system shall validate active deployment, current assignment version and account status on protected operations rather than relying solely on a stale token claim. | Suspended/transferred/revoked user cannot use old session to perform protected operation. |
| IAM-012 | Administrative changes shall record actor, scope, before/after values, reason, approver where applicable and effective time. | Audit event exists for each tested administrative action. |

## 5.3 Patient Identity, Registration and Longitudinal Record

Normal registration requires CNIC or B-Form identity. Emergency registration is a limited exception so care is never delayed.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| PAT-001 | The system shall generate a permanent internal patientId UUID as the patient primary key. | All encounters and longitudinal patient links use patientId. |
| PAT-002 | The system shall store CNIC or B-Form in a separate PatientIdentity entity linked to patientId. | Identity type and value are stored separately from the patient primary key. |
| PAT-003 | Normal patient registration shall require one mandatory CNIC or B-Form identity number. | Normal registration cannot complete without required identity. |
| PAT-004 | Normalized CNIC/B-Form identity shall be unique province-wide within the approved identity-type/normalization rules. | Duplicate identity registration is rejected or routed to duplicate review; no second patient is silently created. |
| PAT-005 | Authorized registration staff shall be able to search for an existing patient by CNIC/B-Form and retrieve the same patientId across hospitals. | Search in a second hospital resolves the existing patient. |
| PAT-006 | The patient profile shall store core demographic/contact fields and link every hospital visit through Encounter records. | Patient can have multiple hospital encounters linked to one patientId. |
| PAT-007 | The system shall support receptionist-assisted registration through the Hospital Portal. | Staff can register patients who cannot use the portal. |
| PAT-008 | The system shall support child-to-parent/legal-guardian relationship records with controlled guardian access. | Guardian can access only approved child functions with active relationship evidence. |
| PAT-009 | The system shall maintain identity verification state separately from identity number capture. | States include pending/unverified/verified/failed/unavailable and source is recorded. |
| PAT-010 | The system shall not claim official NADRA verification when only a simulated provider response was used. | Test environment indicates simulated provider internally; no official verification claim is generated. |
| PAT-011 | EmergencyCase shall permit temporary pending-identity emergency registration without CNIC/B-Form at the start of treatment. | Emergency case and encounter can be created with temporary reference and pending identity. |
| PAT-012 | Emergency assessment, stabilization and treatment shall not wait for identity verification or normal registration. | Workflow test confirms care actions are available before identity completion. |
| PAT-013 | Reception staff may register an emergency patient in parallel during treatment or after stabilization. | Parallel and post-stabilization paths preserve one emergency case. |
| PAT-014 | When identity becomes known, authorized staff shall reconcile the emergency case to the correct patientId without losing clinical history. | Reconciliation records evidence and preserves orders/results/timestamps. |
| PAT-015 | The system shall not merge patients on name-only or approximate demographic similarity. | Ambiguous matches require manual authorized review. |
| PAT-016 | Identity correction, duplicate resolution and patient merge shall be controlled, auditable and reversible only through an authorized correction process. | Original identity/link history is preserved. |
| PAT-017 | The patient shall be able to view their own released records and results after secure authentication. | Patient cannot view another patientId. |
| PAT-018 | Patient access history shall be exposed to the patient where approved and feasible. | Patient view lists allowed access events without disclosing protected staff/security details. |

## 5.4 Encounters, ER and Clinical Workflow

The system records hospital visits separately and leaves clinical decisions to qualified professionals.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| ENC-001 | Each visit shall create a hospital-specific Encounter linked to patientId and hospitalId. | A patient visiting two hospitals has one patientId and separate encounters. |
| ENC-002 | The system shall preserve the original OPD/ER encounter when a clinician decides to admit the patient. | IPD admission is linked to the originating encounter; origin is not overwritten. |
| ENC-003 | The system shall support encounter types ER, OPD and IPD with explicit lifecycle/status transitions. | Invalid transitions are rejected and recorded. |
| ER-001 | The ER shall support triage acuity categories RED, ORANGE, YELLOW and GREEN as defined by approved clinical policy. | Queue order follows configured clinical acuity rules. |
| ER-002 | Qualified ER staff shall be able to escalate a patient acuity when clinical condition changes, with actor/time/reason recorded. | Escalation repositions queue according to policy and is audited. |
| ER-003 | The system shall support emergency temporary registration for unconscious, unidentified or otherwise unregistered patients. | Emergency workflow functions without prior identity record. |
| ER-004 | A Code Blue or equivalent emergency override configured by the hospital shall trigger the defined emergency team/resource workflow. | Authorized activation sends alerts and reserves configured resources; policy is site-approved. |
| ER-005 | Emergency priority may interrupt an OPD doctor or shared resource when clinically necessary. | Affected OPD queue is suspended/updated without losing tokens; unaffected doctors continue. |
| ER-006 | The system shall use the approved 15-20 minute interval as a configurable emergency/OPD reassessment interval, not as a guaranteed maximum delay. | Interval can be configured by authority; continuation/resumption is clinically controlled. |
| ENC-004 | The system shall record clinical notes, orders, prescriptions, disposition, admission, referral and discharge with author and timestamps. | Each action is linked to encounter and audit. |
| ENC-005 | The system shall support referral between departments and between hospitals where capability is unavailable. | Referral has destination, reason, urgency and status. |

## 5.5 OPD, Doctor Choice and Smart Load Balancing

Patient choice is preserved while recommendations distribute demand among eligible doctors.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| OPD-001 | After registration, the patient shall be able to select a hospital and an enabled department/specialty. | Only configured services are shown. |
| OPD-002 | The system shall list eligible doctors with name, doctor type/specialty, duty availability, current queue and estimated wait. | Displayed list matches current roster and configured service eligibility. |
| OPD-003 | The system shall recommend eligible doctors using workload, queue, capacity, specialty, availability and remaining duty time. | Recommendation is explainable and excludes ineligible doctors. |
| OPD-004 | The patient shall be able to choose a recommended available doctor. | Selection creates appointment/token for that doctor. |
| OPD-005 | If the requested doctor is over configured same-day capacity, the system shall offer an approved waiting option, next available duty/appointment, or another eligible doctor. | Patient sees alternatives and selection is recorded. |
| OPD-006 | A doctor with an existing queue shall not automatically be considered unavailable; availability is determined by approved capacity and duty rules. | A non-full doctor with a queue remains selectable. |
| OPD-007 | Doctor workload balancing shall not override emergency triage or clinical suitability. | Emergency and suitability tests demonstrate priority precedence. |
| OPD-008 | Daily capacity, expected consultation duration, roster and workload thresholds shall be configurable by authorized hospital management within policy. | Authorized changes take effect with version and audit history. |
| OPD-009 | The system shall show the patient current token/appointment status and updated waiting estimate. | Changes recalculate estimates and display updates. |
| OPD-010 | Doctor schedule patterns, including OPD/OT days, shall be configurable rather than hard-coded. | Different doctors/hospitals can use different weekly patterns. |

## 5.6 Queue Management

PostgreSQL is authoritative for queue tickets and token allocation; Redis is used only for cache/pub-sub and live displays.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| QUE-001 | The system shall create durable queue tickets for ER, OPD, laboratory, radiology, pharmacy and other configured queues. | Ticket is persisted before it is displayed as issued. |
| QUE-002 | Queue ticket creation, unique token allocation and idempotency key shall be committed in one database transaction. | Retry/crash tests do not create duplicate active tickets. |
| QUE-003 | Queue tokens shall be unique within the configured hospital, queue and service date boundary. | Database constraint rejects duplicates. |
| QUE-004 | Queue state shall support WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED and CLOSED. | Only valid transitions are permitted. |
| QUE-005 | Every queue transition shall create a QueueEvent with actor/system source, time, prior/new state and reason where applicable. | Complete event history is queryable. |
| QUE-006 | Queue priority shall be configured by queue family, including emergency acuity, STAT/urgent diagnostics and OPD token/capacity rules. | Priority rules can be validated per queue. |
| QUE-007 | No-show handling shall support configurable call timeout, skip, recall and re-entry policy. | Recall preserves original token history and configured priority. |
| QUE-008 | Cancellation shall not delete the original queue ticket or release its history. | Cancelled ticket remains searchable/auditable. |
| QUE-009 | Queue priority/position override shall require authorization and reason, with additional approval where policy requires. | Unauthorized override rejected; approved override audited. |
| QUE-010 | The system shall provide queue recovery from Redis failure using PostgreSQL durable state. | Redis rebuild test restores queue displays and token state. |
| QUE-011 | The system shall calculate median and p95 wait, queue age, no-show, interruption, override and throughput metrics. | Reports reconcile to underlying queue events. |
| QUE-012 | The pharmacy queue lifecycle shall remain separate from medication dispense status. | Closing/serving a queue ticket does not falsely set dispensing status and vice versa. |

## 5.7 Laboratory Management

Laboratory services are configured per hospital and include doctor-ordered tests plus approved direct-access tests.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| LAB-001 | The system shall maintain a configurable laboratory test catalogue with specimen type, containers, preparation, reference range, method, fee and hospital availability. | Test appears only where enabled and configured. |
| LAB-002 | The default laboratory path shall require an authorized clinician order. | Unapproved direct test request is rejected. |
| LAB-003 | Hospital-approved direct-access tests shall be configurable through an allowlist with eligibility and routing rules. | Only allowlisted services can be directly requested. |
| LAB-004 | Each laboratory order shall link to patientId, encounterId, hospitalId, ordering source/clinician, priority and status. | Order relationships and status are validated. |
| LAB-005 | The system shall issue a digital queue token and route the order to the correct laboratory section. | Worklist receives order without paper handoff. |
| LAB-006 | Authorized collection staff shall verify patient/order and print or scan a unique specimen barcode. | Barcode maps to one order/specimen. |
| LAB-007 | Specimen states shall include ORDERED, COLLECTED, RECEIVED, IN_PROCESS, RESULT_ENTERED, VERIFIED, RELEASED, REJECTED, RECOLLECTION_REQUIRED and CANCELLED. | State transitions are validated and timestamped. |
| LAB-008 | The system shall record collection, receipt, transfer, rejection and processing events with actor and time. | Chain-of-custody events are visible. |
| LAB-009 | Authorized staff shall enter results with values, units, reference range/context, method/instrument and operator as applicable. | Result validation enforces required fields for test type. |
| LAB-010 | A qualified verifier shall approve results before release where the test requires verification. | Unverified result is not released to patient. |
| LAB-011 | Approved critical thresholds shall generate urgent clinician notification/acknowledgement tasks and escalation if unacknowledged. | Test scenario triggers correct alert and acknowledgement tracking. |
| LAB-012 | Sample rejection, insufficiency or recollection shall require a reason and create a follow-up collection task. | Rejected specimen remains traceable and replacement sample is linked. |
| LAB-013 | Result corrections shall preserve original result, author, verifier, reason, timestamps and affected notifications. | Original result remains retrievable and amendment is audited. |
| LAB-014 | Patients shall see released results in their own portal according to release policy. | Unreleased results are not exposed to patient portal. |
| LAB-015 | Long-running tests such as culture and histopathology shall support pending states and follow-up tasks. | Order remains open until final result or authorized closure. |

## 5.8 Radiology and Imaging

HMS stores order and study references, not image files; PACS remains the image archive.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| RAD-001 | The system shall support X-ray, ultrasound, fluoroscopy, CT and MRI as configurable imaging modalities. | A hospital enables only its available modalities. |
| RAD-002 | Imaging orders shall be clinician-authorized by default; direct-access imaging is allowed only for hospital-approved services. | Non-allowlisted direct imaging request is rejected. |
| RAD-003 | The system shall check modality, urgency, required preparation, available equipment and staff before assigning a token or appointment. | Unavailable/unsafe slot cannot be booked. |
| RAD-004 | X-ray may use a conventional imaging worklist; ultrasound, fluoroscopy, CT and MRI may use appointment/resource scheduling according to configured policy. | Scheduling mode can be configured by service type. |
| RAD-005 | Radiology staff shall verify patient identity, order and required preparation/safety checklist before performing the study. | Required checklist cannot be bypassed except documented emergency override. |
| RAD-006 | The system shall store study identifiers, modality, timestamps, status and PACS reference, not imaging binaries. | HMS record links to PACS reference. |
| RAD-007 | Authorized radiologists shall create and sign reports linked to the correct patient and encounter. | Report is attributed and attached to the correct order. |
| RAD-008 | Corrected radiology reports shall preserve previous version and reason. | Amendment history is retained. |
| RAD-009 | Critical imaging findings shall create alerts with acknowledgement and escalation tracking. | Alert delivery and acknowledgement are visible. |
| RAD-010 | Patient portal shall display released radiology reports and approved study links only. | Unreleased report or unauthorized PACS access is denied. |
| RAD-011 | Machine maintenance/unavailability shall block new appointments during the affected period and support rescheduling. | Out-of-service machine is not offered for booking. |

## 5.9 IPD, Beds, Admission, Transfer and Discharge

Admission is a clinician decision. Historical bed occupancy is preserved through BedAssignment records.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| IPD-001 | Authorized clinicians shall request admission from an existing ER/OPD encounter and the system shall create a linked IPD Admission episode. | Original encounter remains preserved and linked. |
| IPD-002 | Admission request shall capture clinical service, consultant, urgency, requested bed class and decision status. | Required admission data is validated. |
| IPD-003 | The bed allocator shall select only eligible available beds and use transaction/row-lock protection against double assignment. | Concurrent last-bed test yields one successful assignment only. |
| IPD-004 | Each admission-bed occupancy interval shall be represented by BedAssignment with assigned/released timestamps and actors. | Historical assignments remain after discharge/transfer. |
| IPD-005 | A bed shall have at most one active assignment. | Database or equivalent transactional constraint prevents two active assignments. |
| IPD-006 | Bed states shall distinguish AVAILABLE, OCCUPIED, CLEANING and OUT_OF_SERVICE; maintenance hold shall be separate from operational state. | Resolve-ticket action cannot incorrectly set an occupied/cleaning bed available. |
| IPD-007 | Ward/bed fallback rules shall be configuration and shall respect clinical constraints; specialist capacity cannot be silently downgraded. | Fallback test requires valid approved bed class. |
| IPD-008 | The system shall support inter-ward and bed transfers with reason, authorization and full history. | Old and new assignments are both retained. |
| IPD-009 | Discharge shall be clinician-initiated and create a signed summary, medication list, instructions and follow-up plan. | Discharge summary linked to encounter and signed by authorized clinician. |
| IPD-010 | Discharge shall move the bed to CLEANING and create a HousekeepingTask; the bed becomes AVAILABLE only after required release checks. | Bed not reusable until cleaning and maintenance holds clear. |
| IPD-011 | Payer claim submission shall not block clinical discharge or bed release. | Payer outage test does not prevent discharge transaction. |
| IPD-012 | The system shall support post-discharge follow-up appointments based on approved diagnosis/procedure rules. | Follow-up task/appointment is linked to encounter and rule version. |

## 5.10 OT and Surgical Waiting List

OT dates are proposed according to approved clinical priority and real resource availability, with transparent changes.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| OT-001 | Doctor OPD/OT duty schedules shall be configurable by hospital and doctor; no universal weekday pattern shall be hard-coded. | Different schedule patterns can be configured. |
| OT-002 | Schedule changes by Hospital Director/MS or provincial authority shall require delegated permission, reason, approver and effective date. | Unauthorized schedule change is rejected and audit recorded. |
| OT-003 | A schedule change shall assess impacted appointments and notify affected patients and doctors before/when published. | Impact list and notifications are recorded. |
| OT-004 | A clinician shall create a SurgicalRequest with procedure, clinical urgency, readiness, constraints and encounter/admission linkage. | Request cannot be scheduled without required clinical fields. |
| OT-005 | OT scheduler shall check surgeon, theatre, anaesthesia, nursing, equipment, sterile instruments, duration, PACU/recovery and post-operative bed availability. | No slot is committed if a required resource conflicts. |
| OT-006 | The scheduler shall propose the earliest clinically suitable date using approved urgency and waiting-time policy. | Recommendation is traceable to policy and resource availability. |
| OT-007 | Emergency surgery shall receive clinical priority; urgent/elective ordering shall follow approved clinical policy. | Policy tests demonstrate intended ordering. |
| OT-008 | Elective surgical waiting list shall be timestamped and auditable. | Every entry has original request time and status history. |
| OT-009 | Cancelled slots shall be offered to the next eligible patient according to approved criteria. | Cancellation creates offer event and preserves original list. |
| OT-010 | The system may identify suitable alternative government hospitals where local capacity is unavailable. | Referral option only appears when capability and clinical suitability are configured. |
| OT-011 | Overdue wait thresholds shall trigger alerts to responsible OT coordination/management roles. | Configured threshold produces alert. |
| OT-012 | No silent changes to priority, queue position, surgeon, date, theatre or case duration shall be allowed. | Reason, approver, old/new values and notifications are retained. |
| OT-013 | Procedure-duration estimates may use historical completed cases but must be reviewable and must not override clinical judgment. | Estimate method/version and manual adjustment reason are recorded. |

## 5.11 Pharmacy, Stores and CSSD

The pharmacy module is provincial in software but stock is separately owned and controlled by each hospital.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| PHR-001 | The system shall maintain a common medicine catalogue/formulary with hospital availability and local stock locations. | Medicine can be configured per hospital. |
| PHR-002 | Hospitals shall maintain separate central and sub-pharmacy stock ledgers. | Hospital A cannot modify Hospital B stock. |
| PHR-003 | Goods receipt shall capture source/supplier, batch, quantity, expiry, cost and receiving officer. | Receipt creates auditable stock ledger event. |
| PHR-004 | Stock transfers between pharmacy locations shall create linked transfer-out and transfer-in entries with acknowledgement. | Both ends reconcile. |
| PHR-005 | Dispensing shall validate prescription, encounter, medicine, quantity, allergy/interaction rules and eligible stock batch. | Invalid or insufficient dispense is blocked or routed to authorized review. |
| PHR-006 | Dispensing and stock decrement/ledger posting shall occur atomically. | Concurrent dispense cannot oversell the same batch. |
| PHR-007 | Expired or quarantined stock shall not be dispensed; FEFO shall be applied where appropriate. | Expired batch is excluded from eligible stock. |
| PHR-008 | Returns, wastage and adjustments shall be separate reasoned ledger events with approval where required. | No silent quantity edit. |
| PHR-009 | The system shall report low stock, expiry, stock-out, wastage and consumption at hospital and aggregate provincial scope. | Reports reconcile to stock ledger. |
| CSSD-001 | CSSD shall track instrument collection, cleaning, packing, sterilization cycles, biological indicators, load quarantine and sterile pack issue/expiry. | Failed cycle quarantines affected load and prevents issue. |
| STR-001 | Stores shall support indent, issue voucher, goods receipt, lot/expiry tracking and reorder thresholds. | Stock movement chain is auditable. |

## 5.12 HR and Staff Rostering

HR is an existing architecture module. Requirements retain the global staff identity and hospital deployment model.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| HR-001 | The system shall maintain one GlobalUser staff identity and multiple dated StaffDeployment records as authorized. | Staff transfer does not create duplicate account. |
| HR-002 | Staff deployment shall capture hospital, department, role/designation, specialty and effective dates. | Active deployment controls hospital workspace scope. |
| HR-003 | The system shall manage leave, training, availability, suspension and transfer history. | Roster solver excludes unavailable staff. |
| HR-004 | The roster engine shall use hard constraints for coverage, role/skill match, leave/training, hours, rest periods and conflicts. | Invalid assignments are not published. |
| HR-005 | Roster generation shall optimize configurable fairness objectives and expose an explainable fairness ledger. | Fairness output can be reviewed. |
| HR-006 | The solver shall report infeasible/uncovered shifts rather than silently produce invalid rosters. | Infeasibility report identifies uncovered slots. |
| HR-007 | Draft roster shall require Director/MS or delegated approval before publication. | Draft not visible as official schedule until approved. |
| HR-008 | Published roster shall be versioned and notify affected staff. | Staff receive schedule notice; prior version retained. |
| HR-009 | Attendance integrations shall use replaceable provider interfaces; no physical kiosk device is required in initial release. | Attendance can be recorded/configured without kiosk hardware. |

## 5.13 Maintenance, Housekeeping and IT Helpdesk

Any authorized employee may report a fault. Technical maintenance and housekeeping are separate workflows.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| MNT-001 | Any authorized hospital employee shall be able to report a faulty bed, device, machine, facility or utility asset. | A nurse can create a ticket for a faulty bed; other authorized staff can report assigned assets. |
| MNT-002 | The system shall generate a unique maintenance ticket and route it to the correct maintenance division. | Ticket has ID, asset, hospital, reporter, priority and assigned queue. |
| MNT-003 | Maintenance ticket shall support acknowledgement, in-progress, awaiting-parts, resolved-pending-verification, verified/closed and reopened states. | Only valid state transitions are allowed. |
| MNT-004 | A fault may place the asset under a maintenance hold in the same transaction as ticket creation. | Allocator excludes held asset. |
| MNT-005 | Ticket resolution shall not blindly set a bed or theatre to available/active. Correct release checks must preserve occupied/cleaning state. | Occupied bed remains occupied after repair closure. |
| MNT-006 | Where verification is required, an authorized person other than the repair actor shall verify the repair before the asset returns to service. | Unverified asset remains unavailable. |
| MNT-007 | Housekeeping tasks shall manage bed turnover and theatre cleaning separately from technical maintenance. | Cleaning status cannot be closed by technical repair alone. |
| IT-001 | Each hospital shall have an IT support desk accessible through the Hospital Portal. | Staff can create and track IT tickets. |
| IT-002 | IT tickets shall support category, priority, assignment, escalation to provincial IT support, status and resolution. | Unresolved ticket can be escalated with history. |
| IT-003 | IT support role shall not receive clinical record access solely by virtue of IT support duties. | Clinical queries are masked/denied in IT role tests. |

## 5.14 Finance, Billing and Fee Management

Operational finance is in scope; payroll and full government double-entry accounting are out of scope.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| FIN-001 | The system shall maintain a provincial service fee catalogue and versioned FeeSchedule with service, amount, applicable hospital/scope, effective period and approval status. | Fee version can be published with effective date and approval. |
| FIN-002 | Authorized provincial finance authority shall set province-wide rates; Hospital Admin may manage local prices only within formally delegated limits. | Unauthorized rate change is rejected. |
| FIN-003 | The system shall support increases/decreases and future effective dates for service prices. | New transaction uses applicable active fee version after effective date. |
| FIN-004 | Historical invoice/ledger rows shall preserve the exact price and fee version used at transaction time. | Changing current fee does not alter previous bill. |
| FIN-005 | The system shall support approved free services, exemptions and payer-covered items. | Applicable exemption/coverage is recorded with rule source. |
| FIN-006 | Charges shall be linked to patientId, encounterId, hospitalId, service, fee version and responsible counter/user where applicable. | Ledger traceable to the encounter and service. |
| FIN-007 | A digital receipt shall be generated only after a payment transaction commits. | No receipt without a committed payment event. |
| FIN-008 | The system shall support payment methods configured by policy and record payment reference, amount, cashier and time. | Transaction record validates totals and method. |
| FIN-009 | Refunds and financial adjustments shall require reason, authorization and maker-checker separation. | Cashier cannot approve own refund where segregation applies. |
| FIN-010 | No completed financial ledger entry may be silently deleted or overwritten. Corrections shall use reversals/adjustments. | Original and correcting entries remain visible. |
| FIN-011 | Cashier shift shall record opening float, transactions, closing count and variance. | Expected versus counted cash is calculated. |
| FIN-012 | Variance exceeding configured tolerance shall create a finance ticket and may suspend counter settlement pending supervisor resolution. | Threshold breach creates ticket and status. |
| FIN-013 | Daily reconciliation shall compare cash, pharmacy sales/stock decrements and payer claims/submissions/settlements. | Daily report identifies unmatched totals. |
| FIN-014 | Billing Officer shall be able to investigate billing complaints without default full clinical-chart access. | Billing scope exposes necessary billing details only. |
| FIN-015 | The HMS shall not implement full payroll or full double-entry government accounting in the initial scope. | Boundary reflected in implementation backlog. |

## 5.15 Complaints, Patient Record Corrections and Compliance

Patient problem resolution is handled by dedicated roles and ticketed workflows.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| CMP-001 | The system shall allow a patient or authorized staff member to create a complaint with category, description, hospital and contact/reference information. | Complaint receives unique ticket number. |
| CMP-002 | Complaints shall be assigned to an appropriate department/role and support status, event history, reassignment, escalation, resolution and reopening. | Ticket lifecycle is traceable. |
| CMP-003 | Patient Support Officer shall see only information needed to route and communicate about the complaint. | No broad chart access. |
| CMP-004 | Registration errors shall route to Registration Officer/Medical Records Officer according to correction type. | Demographic correction workflow is role-protected. |
| CMP-005 | Clinical record amendments shall be performed only by authorized clinicians; diagnostic result amendments by authorized diagnostic professionals. | Unauthorized amendment blocked. |
| CMP-006 | Billing dispute shall route to Billing Officer; financial adjustments/refunds require Finance Supervisor approval under delegated rules. | Dispute and adjustment linked but separately authorized. |
| CMP-007 | Record correction shall preserve old value, new value, reason, requester, actor, approver, timestamp and audit event. | Amendment history is immutable to ordinary users. |
| CMP-008 | Compliance Officer shall receive detailed audit access only under assigned, time-limited investigation scope. | Investigation scope expires and all detailed access is audited. |

## 5.16 Dashboards, Reports and Monitoring

Monitoring dashboards are aggregate by default. Patient charts are accessed only through clinical/service permissions.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| REP-001 | Patient Portal shall display only the authenticated patient’s own released records, prescriptions, reports, discharge summaries and appointments. | Cross-patient access denied. |
| REP-002 | Authorized treating clinicians shall view relevant current and prior patient history across hospitals under care-purpose authorization. | Cross-hospital history projection returns relevant authorized information only. |
| REP-003 | DC shall view aggregate operational and performance data for all hospitals in KP, read-only. | No identifiable patient fields; no mutation actions. |
| REP-004 | Provincial Monitors shall view aggregate province-wide workflow and performance reports, read-only. | No patient-identifiable information or write capability. |
| REP-005 | Hospital Monitor shall view aggregate operational data for assigned hospital, read-only. | Hospital scope enforced. |
| REP-006 | Hospital Admin and Director shall receive hospital operational reports within assigned scope. | Cross-hospital administrative access denied. |
| REP-007 | Dashboards shall include configured metrics for registration, queue wait, doctor workload, ER volumes, admissions/discharges, bed occupancy, OT utilization/waiting, diagnostics turnaround, stock/expiry, maintenance, complaints and financial summaries. | Metric calculation traceable to committed data and policy. |
| REP-008 | Monitoring exports shall be de-identified/aggregated unless a separately approved lawful investigation permission applies. | Export contains no patient identifiers by default. |
| REP-009 | Dashboard/report access, filters, exports and outcomes shall be audited. | Audit record generated for each export/access event. |

## 5.17 External Integrations and Durable Processing

Integration adapters are production-shaped. Development providers simulate behavior without claiming an official provider response.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| INT-001 | The system shall define replaceable provider interfaces for identity verification, payer, SMS/OTP, PACS, LIS/RIS and other approved services. | Business workflow depends on internal contract, not one vendor implementation. |
| INT-002 | Development/test providers shall return realistic success, pending, rejection, timeout, outage and malformed-response scenarios. | Contract test suite covers each scenario. |
| INT-003 | Simulated provider results shall be internally marked as simulated and shall never be represented as official NADRA/payer verification or adjudication. | No user-facing statement claims official verification without official response. |
| INT-004 | Official provider activation shall require approved partner specifications, credentials, legal/data-sharing authority and partner testing. | Production activation blocked until approval checklist complete. |
| INT-005 | External calls shall use timeouts, retries with backoff/jitter, circuit breaker where appropriate, idempotency and observability. | Failure-injection tests pass. |
| INT-006 | Business events requiring external work shall write OutboxEvent in the same database transaction as the business change. | Crash-after-commit test proves event cannot be lost. |
| INT-007 | Outbox workers shall process pending events idempotently and record attempts, outcome, next retry and dead-letter/review state. | Repeated processing creates no duplicate external business effect. |
| INT-008 | Webhook receivers shall verify signatures, protect against replay and enqueue work instead of executing business logic inline. | Invalid/replayed webhook is rejected. |
| INT-009 | Integration outage shall not block emergency care, clinical discharge or unrelated modules. | Payer/SMS/identity outage tests preserve core clinical operations. |
| INT-010 | Notification messages shall contain minimum necessary information and delivery status/receipt shall be tracked. | No diagnosis or sensitive clinical details in standard SMS payload. |

## 5.18 Audit, Security Events and Module Health

Audit records are append-only for ordinary users and protected against tampering.

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| AUD-001 | The system shall audit patient identity creation, lookup/access, verification, correction, duplicate review and merge. | Events contain actor, target, scope, action, time and outcome. |
| AUD-002 | The system shall audit clinical record create/read/access, note, diagnosis, order, prescription, sign/release, admission, discharge, referral, amendment and break-glass. | Read and write access is traceable. |
| AUD-003 | The system shall audit fee changes, invoice, payment, receipt, refund, adjustment, dispensing, stock movement and write-off. | Financial and stock movements link to actor and references. |
| AUD-004 | The system shall audit queue/token creation, call, skip, recall, no-show, cancellation, reassignment and priority override. | Queue event history is complete. |
| AUD-005 | The system shall audit role/scope changes, hospital activation, configuration, schedule/fee approvals, report export, worker and integration actions. | Administrative and automated actions are attributable. |
| AUD-006 | Ordinary application users shall not edit or delete audit events. High-assurance records shall use protected/tamper-evident or write-once archival controls. | Tamper attempts fail and are detected. |
| AUD-007 | Access to detailed audit records shall itself be audited. | Audit viewer accesses create new audit events. |
| AUD-008 | System shall alert on unusual access, repeated denied access, abnormal exports, after-hours privilege use, repeated overrides, suspicious identity merges and worker anomalies. | Configured alert scenarios generate security alerts. |
| AUD-009 | Each module shall expose health/availability state and support authorized maintenance mode. | Module state is visible to IT/admin according to scope. |
| AUD-010 | An unavailable module shall display a static maintenance/error page while unrelated healthy modules remain usable where dependencies permit. | Radiology failure does not disable OPD or pharmacy if dependencies are healthy. |
| AUD-011 | If central app/database/infrastructure is unavailable, the system shall present a static system-level maintenance/outage page. | Static page loads without dependent application/database services. |

# 6. External Interface Requirements

## 6.1 User interfaces

Patient Portal: patient self-service, secure access and accessible responsive layout.

Hospital Portal: workflow screens based on current role, hospital scope and enabled departments.

Provincial Command Centre: provincial governance and aggregate monitoring.

No UI may independently finalize authoritative queue, bed, billing, prescription, admission or scheduling state; the server validates and commits all state transitions.

## 6.2 External services

| **Interface** | **Data / operations** | **Requirement boundary** |
| --- | --- | --- |
| NADRA / identity provider | CNIC/B-Form verification request and result. | Provider interface now; official specification/credentials TBD. Emergency and clinical workflow cannot wait. |
| Sehat Card Plus / payer | Eligibility, pre-authorization, claim submission, claim status, adjudication webhook. | Production payload contract and credentials TBD; durable outbox and idempotency mandatory. |
| SMS / OTP gateway | OTP, appointment/queue notification, follow-up, result-release notification. | Replaceable provider, delivery receipts, retry; minimal sensitive content. |
| PACS | Imaging order/study reference/status and report linkage. | PACS remains image authority; exact PACS integration contract TBD. |
| LIS / laboratory devices | Orders, sample/status/result interface where external LIS/instruments exist. | Site/vendor-specific; manual HMS worklist remains supported as configured. |
| RIS / imaging devices | Imaging worklist/status interface where present. | Site/vendor-specific; do not store images inside HMS. |
| FHIR R4 / DICOM | Read-only export/mapping and imaging worklist conventions. | Conformance profiles and external counterpart requirements TBD. |

## 6.3 Internal interfaces

Server Actions are the first-party UI write boundary.

Background workers and webhooks must invoke the same server-only domain command services and cannot bypass authorization, tenant context, audit, validation or idempotency.

All modules share one schema and use explicit domain service boundaries. A module must not write another module’s tables through ad hoc code outside the approved service/transaction contracts.

Outbox, scheduled jobs and notifications must be observable, retryable and safe to process more than once.

# 7. Data Requirements

## 7.1 Core data principles

Every model has a stable primary key, explicit lifecycle state where needed and audited history for meaningful changes.

Global entities include Hospital registry, District, Patient, PatientIdentity, PatientGuardianLink, GlobalUser, Role and Permission.

Hospital-scoped entities carry hospitalId directly or derive through a constrained parent; cross-hospital foreign-key attachment must be prevented.

Patient identity values are protected/encrypted at rest; exact-match lookup uses normalized protected hash/index; raw identity values must not appear in URLs, dashboards or logs.

Use tenant composite foreign keys/indexes and transaction constraints for allocation, stock and financial invariants.

Historical data is preserved via status/event/amendment/assignment records rather than destructive overwrites.

## 7.2 Logical entity catalogue

| **Domain** | **Logical entities to be detailed in ERD** |
| --- | --- |
| Identity and governance | Hospital; District; Patient; PatientIdentity; PatientGuardianLink; EmergencyCase; GlobalUser; StaffDeployment; Role; Permission; UserRoleAssignment. |
| Care and clinical | Encounter; ClinicalEntry; Diagnosis/Condition; Prescription; Referral; Admission; DischargeSummary; MedicalRecordProjection; Vitals; ClinicalAmendment. |
| Beds and facilities | Department; Specialty; Ward; Bed; BedAssignment; WardTransfer; HousekeepingTask; Asset. |
| Queues and OPD | DoctorSchedule; DoctorCapacity; OPDAppointment; Queue; QueueCounter; QueueTicket; QueueEvent. |
| Laboratory | LaboratoryOrder; LaboratoryTest; Specimen; SpecimenBarcode; SampleCollection; LabWorklist; LabResult; ResultVerification; CriticalResultAlert. |
| Radiology | ImagingOrder; ImagingAppointment; ImagingResource; ImagingAvailability; ImagingStudy; PACSStudyReference; RadiologyReport; ReportAmendment; CriticalImagingAlert. |
| OT and surgery | SurgicalRequest; SurgicalWaitingListEntry; OtTheatre; OtSession; OtProcedure; ResourceReservation; PACU/RecoverySlot; ScheduleVersion; ScheduleChange. |
| Pharmacy and stores | Medicine; Formulary; PharmacyLocation; PharmacyStockBatch; StockLedger; StockTransfer; Prescription; Dispense; DispenseLine; Supplier; StoreIndent; GoodsReceipt. |
| HR | Roster; ShiftAssignment; AttendanceEvent; Leave; Training; CoverageDemand; FairnessLedger; StaffTransferOrder. |
| Works and IT | Asset; MaintenanceTicket; MaintenanceAssignment; RepairWorkLog; RepairVerification; ITSupportTicket; HousekeepingTask. |
| Finance | FeeSchedule; FeeScheduleVersion; FeeLine; BillingLedger; Invoice; InvoiceLine; PaymentTransaction; DigitalReceipt; RefundRequest; FinancialAdjustment; CashierShift; DailyReconciliation; PayerClaim. |
| Complaints and corrections | PatientComplaint; ComplaintAssignment; ComplaintEvent; RecordCorrectionRequest; RecordAmendment. |
| Integration and audit | OutboxEvent; WebhookReceipt; IntegrationAttempt; ReconciliationCase; Notification; AuditEvent; SecurityAlert; ModuleHealthStatus. |

## 7.3 Data retention and privacy

The legal retention schedule is TBD and must be approved by the competent Government records/data authority. The historical 10-year audit retention mentioned in earlier architecture is not a confirmed legal requirement. Clinical records, audit records, financial records, identity information and temporary emergency cases may have different retention and archival rules.

# 8. Business Rules and State Models

| **ID** | **Business rule** |
| --- | --- |
| BR-001 | Normal registration requires CNIC or B-Form. Emergency care is the explicit exception and may use a temporary pending-identity case. |
| BR-002 | patientId is the permanent patient primary key; CNIC/B-Form is unique/searchable identity data, not the technical primary key. |
| BR-003 | One patient may have multiple encounters across hospitals. Each encounter has exactly one owning hospital. |
| BR-004 | An outside hospital may read relevant prior history only through authorized care-purpose access; it may not modify the originating encounter. |
| BR-005 | DC and monitor dashboards do not expose patient-identifiable records and are read-only. |
| BR-006 | Hospital Admin operations are scoped to assigned hospital and delegated policy; provincial policy takes precedence. |
| BR-007 | Doctor recommendation/load balancing may not override emergency clinical priority or specialty eligibility. |
| BR-008 | Emergency use of a shared OPD resource may suspend affected queue work; the approved 15-20 minute period is a configurable reassessment interval, not a guaranteed maximum delay. |
| BR-009 | Queue ticket/token state is durable in PostgreSQL; Redis is cache/pub-sub only. |
| BR-010 | Queue state and pharmacy dispense state are separate state machines. |
| BR-011 | A bed has at most one active BedAssignment; previous assignments remain in history. |
| BR-012 | Maintenance hold and operational state are distinct; resolving maintenance does not automatically release an occupied or cleaning resource. |
| BR-013 | OT slot booking requires conflict-free reservation of all required people, rooms, equipment, recovery capacity and required bed class. |
| BR-014 | Fee schedule changes apply prospectively by effective date; prior invoices retain historical price/version. |
| BR-015 | Financial corrections use adjustment/reversal records; no silent delete/overwrite. |
| BR-016 | OutboxEvent is committed atomically with the business transaction that requires external processing. |
| BR-017 | No simulated provider response may be presented as official government verification or payer adjudication. |
| BR-018 | No module may be marked operational at a new hospital until its configuration, testing, end-user acceptance and go-live approval pass. |
| BR-019 | Module maintenance shall not take down unrelated healthy modules where dependencies allow. |
| BR-020 | Clinical policy decisions remain with qualified clinicians and approved hospital/government protocols. |

## 8.1 Key state models

| **Process** | **Required states / invariant** |
| --- | --- |
| Identity verification | PENDING, VERIFIED, FAILED, UNAVAILABLE; source and verification environment recorded. |
| Encounter | OPEN, IN_PROGRESS, ADMITTED, REFERRED, DISPOSITIONED, CLOSED as validated lifecycle states; originating encounter type preserved. |
| Admission | REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED, TRANSFERRED, DISCHARGED, CANCELLED. |
| Bed assignment | ACTIVE, RELEASED, CANCELLED; one ACTIVE assignment per bed. |
| Queue ticket | WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED, CLOSED. |
| Specimen | ORDERED, COLLECTED, RECEIVED, IN_PROCESS, RESULT_ENTERED, VERIFIED, RELEASED, REJECTED, RECOLLECTION_REQUIRED, CANCELLED. |
| Imaging | ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED, REPORT_PENDING, REPORTED, VERIFIED/RELEASED, CANCELLED. |
| Maintenance | OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS, RESOLVED_PENDING_VERIFICATION, VERIFIED/CLOSED, REOPENED. |
| Outbox event | PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED, DEAD_LETTER/REQUIRES_REVIEW. |
| Complaint | OPEN, TRIAGED, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, REOPENED. |
| Financial adjustment | REQUESTED, UNDER_REVIEW, APPROVED, POSTED, REJECTED, REVERSED. |

# 9. Non-Functional Requirements

## 9.1 Security and privacy

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| NFR-SEC-001 | All browser-to-server and service-to-service communications shall use TLS. | Network test verifies encrypted connections. |
| NFR-SEC-002 | Database volumes and backups shall be encrypted at rest with managed keys, rotation and separation of duties. | Infrastructure configuration and restore test evidence. |
| NFR-SEC-003 | Passwords shall be securely hashed; secrets shall be stored in an approved secret store and never committed to source control. | Repository scan and auth review. |
| NFR-SEC-004 | Server-side authorization and tenant guard shall protect every read/write path, including bulk, nested, worker, webhook and raw SQL paths. | Negative security tests cover each path. |
| NFR-SEC-005 | PostgreSQL RLS shall provide additional tenant isolation where technically appropriate; pooled connection tenant context must be transaction-local. | Cross-tenant isolation and pool-leak tests. |
| NFR-SEC-006 | Break-Glass access shall be temporary, reasoned, patient/scope-limited, automatically expired and reviewed. | Emergency access test and audit review. |
| NFR-SEC-007 | Real patient data, identity numbers, production secrets and identifiable logs shall not be shared with consumer AI tools or synthetic environments. | Data handling process and environment scans. |

## 9.2 Availability, reliability and recovery

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| NFR-AVL-001 | Application nodes shall be stateless and horizontally scalable; at least two application replicas are required for production architecture. | Node loss test maintains service. |
| NFR-AVL-002 | PostgreSQL shall use primary/standby high availability, geographically separate disaster recovery and independent protected backups. | Failover, site-loss and restore drills. |
| NFR-AVL-003 | RPO <= 5 minutes and RTO <= 60 minutes remain engineering targets until demonstrated by tests and approved by the infrastructure authority. | Measured DR evidence; no claim before test. |
| NFR-AVL-004 | Redis shall be rebuildable from PostgreSQL and shall not be the sole store of authoritative queues, patient, stock or billing information. | Redis loss/rebuild test. |
| NFR-AVL-005 | Temporary integration failure shall not block clinical workflows; durable retries/reconciliation shall be used. | Failure injection tests. |
| NFR-AVL-006 | Module-specific outage shall show a static maintenance page while unrelated modules continue where dependencies allow. | Fault isolation tests. |
| NFR-AVL-007 | Central infrastructure outage shall show a static system-level outage page and direct users to approved downtime procedures. | Static page test without database. |

## 9.3 Performance and scalability

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| NFR-PERF-001 | The solution shall support increasing numbers of participating hospitals without per-hospital deployment or hard-coded tenant limits. | Onboarding load test with additional tenants. |
| NFR-PERF-002 | Performance budgets shall be set from a documented workload model covering tertiary, DHQ and THQ usage, shift changes and emergency bursts. | Approved workload model and repeatable benchmark. |
| NFR-PERF-003 | Queue displays and dashboard refreshes shall use cache/pub-sub or equivalent mechanisms and shall not rely on uncontrolled high-frequency polling of the primary database. | Load test and query analysis. |
| NFR-PERF-004 | The platform shall record p50/p95 waiting times and key workflow latency metrics by queue/hospital. | Operational dashboard reconciles to source events. |
| NFR-PERF-005 | Exact latency/throughput targets are TBD until pilot workload, hardware/network and capacity model are baselined. | No unverified numeric service promise. |

## 9.4 Maintainability, usability and operational quality

| **ID** | **Requirement** | **Verification / acceptance evidence** |
| --- | --- | --- |
| NFR-MNT-001 | The codebase shall use strict TypeScript, module boundaries, reviewed database migrations and automated type/lint/test CI gates. | CI report on each protected branch merge. |
| NFR-MNT-002 | All configuration shall be versioned, auditable and permission-controlled; clinical and fee policies shall not be hard-coded. | Configuration review and test. |
| NFR-MNT-003 | System error messages shall not expose patient identifiers, credentials, internal secrets or stack traces to end users. | Security UI/error test. |
| NFR-USE-001 | Browser interfaces shall be responsive for desktop, tablet and supported mobile browsers. | Usability tests at supported viewport sizes. |
| NFR-USE-002 | Role-specific workflows shall minimize unnecessary data access and actions. | End-user acceptance by each enabled role. |
| NFR-USE-003 | Patient-facing content and system status shall clearly distinguish saved, pending, failed and unavailable operations. | Usability and failure-path tests. |
| NFR-OPS-001 | The system shall provide centralized logs, metrics, tracing, health checks and alerting for web, database, Redis, workers and integrations. | Operational readiness review. |
| NFR-OPS-002 | The system shall support staged release, rollback and migration discipline. | Release rehearsal and rollback test. |

# 10. Use Cases and End-to-End Scenarios

| **Use case** | **Main success flow** |
| --- | --- |
| UC-01 Normal patient registration and OPD | Patient/receptionist registers using CNIC/B-Form; system resolves or creates patientId; opens encounter; patient selects department and eligible doctor; system recommends lower-load eligible doctors; appointment/token is created. |
| UC-02 Emergency unidentified patient | ER staff triage and stabilize immediately; temporary emergency case is created; reception registers in parallel or after stabilization; identity later reconciled to patientId without loss of care history. |
| UC-03 Cross-hospital treatment | Patient registers at Hospital A and receives encounter A; later Hospital B searches CNIC/B-Form, resolves the same patientId, creates encounter B and clinician views relevant history; Hospital B cannot edit Hospital A encounter. |
| UC-04 OPD-to-IPD admission | Doctor evaluates OPD/ER patient; creates admission request; bed allocator chooses eligible bed under transactional lock; admission and BedAssignment are linked to originating encounter. |
| UC-05 Laboratory order | Clinician or approved direct-access route creates order; token generated; sample collected/barcoded; sample processed; qualified verifier approves result; critical result alert delivered; patient sees result after release. |
| UC-06 Radiology order | Clinician or approved direct-access route creates imaging order; modality slot/token allocated; patient safety/preparation confirmed; study performed; PACS reference stored; radiologist signs report; critical findings alerted. |
| UC-07 Emergency interrupts OPD | ER clinician classifies emergency; shared doctor/resource may be temporarily reassigned; affected OPD queue is suspended/updated; unaffected clinics continue; reassessment interval and resumption are recorded. |
| UC-08 OT elective waiting list | Surgeon creates request with approved urgency; scheduler checks all resources; earliest suitable slot proposed; cancellation offers slot to next eligible patient; overrides require approval/reason and notifications. |
| UC-09 Pharmacy dispensing | Prescription is validated; eligible stock batch is selected; dispense, stock decrement and stock ledger commit atomically; receipt/queue status updated. |
| UC-10 Fee change | Authorized authority publishes a fee schedule version with effective date; new transactions use current schedule; historic bills retain original price/version. |
| UC-11 Patient billing complaint | Patient/support officer creates complaint; billing officer investigates limited billing details; finance supervisor approves adjustment/refund; patient receives outcome; audit history retained. |
| UC-12 Maintenance fault | Nurse or other authorized staff reports asset fault; ticket and hold created; technician repairs; separate authorized verification checks safe return; operational state is restored correctly. |
| UC-13 New hospital onboarding | Super Admin registers hospital; departments/resources/staff/schedules/fees configured; independent technical and departmental users test; critical/high defects closed; director and provincial approvals received; hospital activated. |
| UC-14 Module outage | Radiology module becomes unavailable; only radiology displays maintenance page; healthy OPD/pharmacy/lab continue; IT ticket and alerts generated; module returns after health checks. |
| UC-15 External integration outage | Payer/SMS/NADRA service unavailable; clinical care proceeds; business event remains in outbox or approved pending state; retry/reconciliation updates status later. |

# 11. Acceptance and Verification Strategy

## 11.1 Verification levels

| **Test level** | **Required coverage** |
| --- | --- |
| Unit | Domain logic, validation, state transitions, permission functions, fee calculations and allocation rules. |
| Integration | Database transactions, Prisma constraints, tenant scoping, Redis, outbox, provider adapters, webhooks and notifications. |
| End-to-end | Complete patient journeys and every role workflow from UI to committed database event. |
| Security | Authentication/MFA, role/scope matrix, patient privacy, cross-hospital access, RLS, injection, session revocation and audit tamper attempts. |
| Concurrency | Queue token uniqueness, same-bed allocation, theatre slot reservations, stock decrement, fee/payment/refund posting and roster publishing. |
| Clinical simulation | ER acuity, emergency interruptions, OPD/ER/IPD, medication, critical results, admission, discharge, surgery and downtime scenarios under qualified oversight. |
| Performance | Realistic hospital workload, burst traffic, queue updates, heavy reports, database sizing and provincial scaling. |
| Recovery | Database failover, geographic DR, backup restore, Redis rebuild, worker retry, module failure, integration outage and transaction reconciliation. |
| User acceptance | Doctors, nurses, reception, lab, radiology, pharmacy, billing, HR, maintenance, IT and management test their actual roles. |

## 11.2 Definition of Done for a requirement

Requirement ID is implemented or explicitly deferred with approved reason.

Code reviewed and merged through version control.

Unit/integration/E2E tests added as appropriate and passing.

Authorization, tenant scope, audit and data history tested.

Error, retry, duplicate, cancellation, correction and recovery paths addressed.

UI reviewed by representative end users for the role.

Clinical policy requirement approved by qualified clinical owner where applicable.

No critical/high blocking defect remains for the relevant acceptance gate.

Implementation, test evidence and user help material updated.

## 11.3 Requirement prioritization

All listed functional requirements are baseline scope unless explicitly marked TBD/configurable or excluded. Implementation order is determined by the phase roadmap and dependencies in Architecture v1.5; not every module must be delivered in the first pilot release.

# 12. Assumptions, Dependencies and TBD Register

The following information is not fully specified by the architecture and must be obtained from the responsible owner. These are not reasons to invent generic values. Requirements that depend on these policies remain configurable until an approved value is supplied.

| **ID** | **Information to confirm** | **Owner** | **Needed by** |
| --- | --- | --- | --- |
| TBD-01 | Pilot hospital and departmental champions | Programme sponsor / project owner | Before detailed pilot backlog freeze. |
| TBD-02 | Official CNIC/B-Form normalization and verification interface rules | Identity/data authority and legal owner | Before identity contract testing. |
| TBD-03 | Clinical triage, escalation and emergency protocol values | Qualified clinical governance | Before clinical UAT. |
| TBD-04 | OPD department-to-doctor eligibility, capacity and consultation-duration policy | Hospital clinical leadership | Before OPD pilot acceptance. |
| TBD-05 | 15-20 minute emergency/OPD reassessment configuration by site | Hospital clinical leadership | Before emergency/OPD pilot acceptance. |
| TBD-06 | Laboratory test catalogue, specimen types, units, reference ranges, critical thresholds and direct-access list | Laboratory/clinical leadership | Before lab clinical validation. |
| TBD-07 | Radiology preparation, contrast/MRI safety protocols and direct-access imaging list | Radiology/clinical leadership | Before radiology clinical validation. |
| TBD-08 | OT urgency classification, eligibility, clinical waiting targets, theatre hours and case duration policy | Surgical/anaesthesia/OT leadership | Before OT go-live. |
| TBD-09 | Roster shift lengths, rest rules, coverage levels and fairness constraints | HR and hospital leadership | Before roster solver acceptance. |
| TBD-10 | Government-approved fee schedules, exemptions, local pricing delegation and refund limits | Provincial finance authority | Before financial live use. |
| TBD-11 | Legal/privacy basis, guardian access, lawful disclosure and statutory role delegations | Government legal/data-controller authority | Before production data and legal review. |
| TBD-12 | Audit/clinical/financial record retention periods | Government records authority | Before retention configuration. |
| TBD-13 | Official Sehat Card Plus, NADRA, SMS, PACS/LIS/RIS contracts, credentials and certification access | External partner owners | Before production integration. |
| TBD-14 | Hosting/data-centre procurement, geographic DR site, network sizing and final RPO/RTO | Infrastructure/procurement authority | Before pilot production infrastructure. |
| TBD-15 | Legacy data migration source, legal basis, mapping, cleansing and reconciliation | Pilot hospital data owners | Before migration rehearsal. |
| TBD-16 | Hospital-specific department/service capability, equipment, staff, rooms and working hours | Each hospital management | During onboarding. |
| TBD-17 | Support SLAs, staffing, incident severity thresholds and out-of-hours operations | Provincial IT / programme operations | Before pilot go-live. |
| TBD-18 | Accessibility languages, translation and patient communication policy | Product owner and competent authority | Before patient-facing UAT. |
| TBD-19 | Final service-level performance targets and realistic concurrent-user/data-volume model | Architect, DevOps and programme owner | Before load test sign-off. |
| TBD-20 | Official government approval and production go-live authority | Government programme board | Before any production activation. |

# 13. Traceability to Architecture v1.5

| **Source area** | **Architecture reference** | **SRS coverage** |
| --- | --- | --- |
| Programme scope and objectives | Architecture Sections 1-2 | Sections 1-3 of this SRS |
| Technology/topology/web interfaces | Architecture Section 3 | Sections 3 and 6; NFRs in Section 9 |
| Hospital registry/governance/roles | Architecture Section 4 | Sections 4 and 5.1-5.2 |
| Patient identity and data model | Architecture Section 5 | Sections 5.3-5.4 and 7 |
| Zero-Parchi, OPD and ER | Architecture Section 6 | Sections 5.4-5.5 and 10 |
| Queue management | Architecture Section 7 | Section 5.6 and 8 |
| Laboratory and radiology | Architecture Section 8 | Sections 5.7-5.8 |
| IPD, beds, OT | Architecture Section 9 | Section 5.9-5.10 |
| Pharmacy, stores, CSSD | Architecture Section 10 | Section 5.11 |
| HR and roster | Architecture Section 11 | Section 5.12 |
| Maintenance and IT helpdesk | Architecture Section 12 | Section 5.13 |
| Finance and fee management | Architecture Section 13 | Section 5.14 |
| Integrations | Architecture Section 14 | Sections 5.17 and 6 |
| Dashboards and patient record access | Architecture Section 15 | Section 5.16 |
| Security/privacy/audit | Architecture Section 16 | Sections 5.18 and 9.1 |
| Availability/degraded operations | Architecture Section 17 | Sections 5.18 and 9.2 |
| Hospital onboarding and go-live | Architecture Section 18 | Sections 5.1 and 11 |
| Roadmap/gates/success measures | Architecture Section 19 | Sections 11-12 and Appendix TBD |

# Appendix A. Department Registry

The original architecture retains the following department/service groups. A hospital enables only capabilities it actually operates and is authorized to provide. Registry data, staffing, equipment and service catalogues are configured per hospital.

| **Group** | **Departments / services** |
| --- | --- |
| Medical and allied (11) | Cardiology; Pulmonology; Gastroenterology / Hepatology; Nephrology; Neurology; Paediatrics / Neonatology; General Medicine; Endocrinology / Diabetology; Dermatology; Psychiatry; Medical Oncology. |
| Surgical and allied (12) | General Surgery; Orthopaedics; Obstetrics / Gynaecology; Neurosurgery; Urology; ENT; Ophthalmology; Anaesthesia & Critical Care; Cardiac Surgery; Plastic & Reconstructive Surgery; Paediatric Surgery; Dental & Maxillofacial. |
| Diagnostic and therapeutic support (7) | Pathology & Laboratory Medicine; Radiology & Imaging; Blood Bank & Transfusion; Dialysis Unit; Endoscopy Suite; Physiotherapy & Rehabilitation; Central Sterile Services (CSSD). |
| Non-clinical support (11) | Stores & Supply Chain; Dietary & Clinical Nutrition; Quality Assurance & Infection Control; Mortuary; Ambulance & Patient Transport; Laundry & Housekeeping; Security & Access Control; EPI / Immunisation; Medical Records & Medico-Legal; HIMS / IT Support; Finance & Accounts. |

# Appendix B. Initial Logical Entity Catalogue

This catalogue is an initial logical inventory, not the final Prisma schema. Appendix E of Architecture v1.5 requires a complete ERD, data dictionary, field types, indexes, foreign keys, lifecycle states and constraints before feature development.

Identity/governance: Hospital, District, Patient, PatientIdentity, PatientGuardianLink, EmergencyCase, GlobalUser, StaffDeployment, Role, Permission, UserRoleAssignment.

Patient care: Encounter, ClinicalEntry, Diagnosis, Vitals, Prescription, Referral, Admission, DischargeSummary, Bed, BedAssignment, WardTransfer, HousekeepingTask.

OPD/queues: Department, Specialty, DoctorSchedule, DoctorCapacity, OPDAppointment, Queue, QueueCounter, QueueTicket, QueueEvent.

Laboratory: LaboratoryOrder, LaboratoryTest, Specimen, SpecimenBarcode, SampleCollection, LabWorklist, LabResult, ResultVerification, CriticalResultAlert.

Radiology: ImagingOrder, ImagingAppointment, ImagingResource, ImagingAvailability, ImagingStudy, PACSStudyReference, RadiologyReport, ReportAmendment, CriticalImagingAlert.

OT: SurgicalRequest, SurgicalWaitingListEntry, OtTheatre, OtSession, OtProcedure, ResourceReservation, PACU/RecoverySlot, ScheduleVersion, ScheduleChange.

Pharmacy/stores: Medicine, Formulary, PharmacyLocation, PharmacyStockBatch, StockLedger, StockTransfer, Dispense, DispenseLine, Supplier, StoreIndent, GoodsReceipt.

HR: Roster, ShiftAssignment, AttendanceEvent, Leave, Training, CoverageDemand, FairnessLedger, StaffTransferOrder.

Works/helpdesk: Asset, MaintenanceTicket, MaintenanceAssignment, RepairWorkLog, RepairVerification, ITSupportTicket.

Finance: FeeSchedule, FeeScheduleVersion, FeeLine, BillingLedger, Invoice, InvoiceLine, PaymentTransaction, DigitalReceipt, RefundRequest, FinancialAdjustment, CashierShift, DailyReconciliation, PayerClaim.

Complaints/corrections: PatientComplaint, ComplaintAssignment, ComplaintEvent, RecordCorrectionRequest, RecordAmendment.

Integration/audit: OutboxEvent, WebhookReceipt, IntegrationAttempt, ReconciliationCase, Notification, AuditEvent, SecurityAlert, ModuleHealthStatus.

# Appendix C. Glossary

| **Term** | **Definition** |
| --- | --- |
| HMS | Hospital Management System. |
| KP | Khyber Pakhtunkhwa. |
| CNIC | Computerized National Identity Card; normal adult identity identifier. |
| B-Form | Child identity number/document used for normal child registration. |
| patientId | Permanent internal patient UUID and primary key. |
| Encounter | One hospital-specific care episode linked to patientId and hospitalId. |
| OPD / ER / IPD | Out-Patient Department / Emergency Room / In-Patient Department. |
| OT / PACU | Operating Theatre / Post-Anaesthesia Care Unit or recovery area. |
| PACS | Picture Archiving and Communication System; image storage authority external to HMS. |
| LIS / RIS | Laboratory Information System / Radiology Information System. |
| FHIR R4 | Healthcare interoperability representation standard. |
| DICOM | Imaging communication/worklist standard. |
| RBAC / RLS | Role-Based Access Control / PostgreSQL Row-Level Security. |
| Outbox | Durable event record committed with the business transaction and processed asynchronously. |
| Break-Glass | Temporary, reasoned and audited emergency access by an authorized clinician. |
| FEFO | First-Expiry-First-Out stock issue policy. |
| DC | Deputy Commissioner; read-only aggregate access to all KP hospitals in this project model. |
| Zero-Parchi | Paperless information hand-off between services; does not mean clinically necessary waiting is eliminated. |
| TBD | To be confirmed by an authorized owner; not to be invented by implementation. |

# Requirements Baseline Status and Next Step

| **STATUS  **SRS v0.1 is prepared from Architecture v1.5 and approved project decisions. It is ready for structured review and decomposition into detailed ERD, permission matrix, module specifications, test cases and delivery backlog. |
| --- |

The project should not begin broad feature coding solely on the basis of this SRS. The next gate is to complete and review the engineering artifacts in the following order:

Complete ERD and data dictionary, including all constraints and tenancy paths.

Authoritative Prisma schema that migrates from an empty database and passes generated-client build.

Role x action x data object x scope permission matrix and negative tests.

Workflow specifications and acceptance criteria for the pilot modules.

Configuration catalogue for hospital services, doctor capacity/schedules, fees, direct-access diagnostics, queue policies and service targets.

Provider interfaces and simulated contract fixtures; official external contracts when supplied.

Infrastructure/deployment design and security/recovery test plan.

Pilot hospital selection, named clinical/product/IT owners and synthetic test data pack.

Prioritized backlog with dependencies, owners, Definition of Done and review gates.

| **IMPORTANT  **Items in the TBD register must be owned and resolved before the affected clinical, financial, legal or production workflow is accepted. They do not need to block unrelated foundation engineering if their boundaries are isolated and the project owner approves the sequence. |
| --- |

SRS v0.1  |  Derived from Architecture v1.5  |  Project working document  |  Page