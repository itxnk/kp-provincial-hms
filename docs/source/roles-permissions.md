KP PROVINCIAL HMS  |  ROLE & PERMISSION CONTROL

**ROLES ****&**
**PERMISSIONS MATRIX**

**KP Provincial Hospital Management System**

Role catalogue • module access • action-level permissions • scope • privacy controls

**DOCUMENT STATUS  **Version 0.1 — draft access-control baseline derived from Architecture v1.5, SRS v0.1 and the approved project decisions. It requires project-owner, security and relevant operational/clinical review before being treated as an implementation-approved permission policy.

**Document ID: **KP-HMS-SEC-001

**Date: **10 November 2026

**Version: **0.1

**System: **Centralized multi-hospital KP Provincial HMS

**Access model: **RBAC + scope + active deployment + ownership/care relationship + purpose

**Canonical database contract: **Master Database ERD & Data Dictionary v0.1

**Intended users: **Project owner, architect, database/backend/frontend developers, QA/security testers, clinical/administrative owners and AI coding agents

# Document Control

| **Control** | **Value** |
| --- | --- |
| Version / status | v0.1 — Draft for structured review; no permissions are production-approved by this document alone. |
| Architecture baseline | KP Provincial HMS Final Architecture v1.5, dated 10 November 2026. |
| Requirements baseline | KP Provincial HMS Software Requirements Specification SRS v0.1, derived from Architecture v1.5. |
| Database baseline | KP Provincial HMS Master Database ERD and Data Dictionary v0.1. |
| Project decisions carried forward | One provincial system; one permanent patientId; adjustable number of hospital admins/monitors; provincial Super Admin authority; DC and monitors read-only aggregate access; administrative roles do not get automatic chart access; patients and authorized care teams can see permitted records. |
| Primary owner | Project Owner / Product Owner, with Security Lead and Clinical Informatics Lead review. |
| Change control | Permission changes require versioned change request, scope impact, audit impact, negative tests and owner approval. |

## Source hierarchy and interpretation

Architecture v1.5 defines the role authority structure, role responsibilities, privacy boundaries, dashboard audiences and authorization principles.

SRS v0.1 defines the mandatory user classes and testable authorization requirements, including IAM, complaint handling, dashboard access and audit requirements.

The approved Database ERD/Data Dictionary v0.1 defines the canonical Role, Permission, RolePermission, UserRoleAssignment and related identity/access field names.

Project-owner-approved decisions in the design discussions are applied where they refine the earlier documents, especially expandable admin/monitor assignments and the restriction that DC/monitor roles cannot view or change patient records.

Where a source names a responsibility but does not specify an exact button-level action, this document states a proposed implementation grant and marks it as derived or TBD. It does not invent statutory powers or clinical protocols.

**IMPORTANT  **A role is not a blanket trust level. Authorization must check the current account, exact permission, scope, active staff deployment, target record, care/operational relationship and purpose. A screen being visible does not authorize its underlying operation.

# Contents

1. Purpose and Authorization Model

2. Canonical Scope and Permission Vocabulary

3. Role Catalogue and Assignment Rules

4. Governance Roles: Detailed Permissions

5. Clinical and Operational Roles: Detailed Permissions

6. Patient and Guardian Access

7. Module-by-Module Permission Matrix

8. Patient Data Visibility and Privacy Matrix

9. Canonical Permission Code Catalogue

10. Restricted and Prohibited Operations

11. Authentication, Session and Audit Enforcement

12. Required Authorization Tests and Traceability

13. TBD Decisions and Approval Checklist

Appendix A. Canonical Role Codes

Appendix B. Developer/AI Implementation Contract

# 1. Purpose and Authorization Model

This document standardizes who can access which HMS functions, what actions they can perform, which hospital/provincial scope applies, and what patient information they may see. It is the common permission contract for every independently developed module.

## 1.1 Authorization decision formula

**ALLOW only when  **Authenticated account is active AND permission is explicitly granted AND assignment is active AND requested scope matches assignment AND the user has an active deployment where required AND the record belongs to the user’s authorized domain OR a valid care/operational relationship exists AND purpose/approval requirements are satisfied.

Deny by default. A role receives only listed permissions; unlisted permissions are denied.

RBAC supplies the named role and action. Scope limits the role to PROVINCE, DISTRICT or HOSPITAL. Record ownership and care/operational relationships further narrow access.

Patient and clinical access is not inferred from administrative authority. Hospital Admin, Hospital Monitor, Provincial Monitor, DC and Provincial Super Admin do not gain clinical-chart access from their governance role.

Cross-hospital clinical history is a specific read-only service path for an authorized clinician with a legitimate care purpose. It does not grant access to another hospital’s queue, bed, billing, pharmacy inventory or original encounter write path.

A person may hold more than one role only through explicit, non-conflicting scoped assignments. Permissions are combined only after scope, segregation-of-duty and conflict checks.

The browser UI is not a security boundary. Every read, write, export, approval, worker command and webhook must enforce authorization server-side.

## 1.2 Meaning of permission notation

| **Notation** | **Meaning** |
| --- | --- |
| R | Read a permitted subset only; the record scope and purpose conditions still apply. |
| C | Create a record or start a workflow. |
| U | Update a draft or operational record while it remains in an editable state. |
| A | Approve, sign, verify, release or authorize. The exact approval type is stated. |
| X | Export or download; requires explicit export permission and is audited. |
| M | Manage configuration, assignment, routing or lifecycle within the assigned scope. |
| — | No permission by this role. |
| R* / C* / U* | Access is limited to own record, assigned patient, assigned encounter, assigned task or configured department as specified. |
| TBD | Authority/value needs confirmation by the named owner; do not implement as an assumed grant. |

## 1.3 Action meanings are separate

READ, CREATE, UPDATE, APPROVE, SIGN, VERIFY, RELEASE, ASSIGN, EXPORT, REVOKE and ADMINISTER are separate permission actions. A role granted READ does not automatically receive UPDATE or EXPORT. A draft creator does not automatically receive final approval rights.

# 2. Canonical Scope and Permission Vocabulary

| **Scope type** | **Scope ID** | **Typical use** |
| --- | --- | --- |
| PROVINCE | No districtId or hospitalId | Provincial Super Admin, Provincial Monitor, DC and formally designated policy authority. |
| DISTRICT | districtId | Only where a formally approved district-scoped authority exists. The current DC project decision is province-wide read-only aggregate access; do not silently narrow it. |
| HOSPITAL | hospitalId | Hospital Admin, Hospital Monitor, Hospital Director/MS, departmental staff and hospital-specific assignments. |

## 2.1 Canonical database fields

| **Entity / field** | **Canonical definition** | **Implementation rule** |
| --- | --- | --- |
| GlobalUser.userId | One staff/system user identity. | No duplicate user account for each hospital; staff assignments are separate deployments. |
| Role.roleId / roleCode | Role definition and stable code. | Do not create module-local role names or aliases. |
| Permission.permissionId / permissionCode | Atomic action permission, e.g. patient.encounter.read_care_context. | Permission code is stable and unique. |
| RolePermission.roleId / permissionId / effect | Many-to-many grant or deny relationship. | effect is ALLOW or DENY; UNIQUE(roleId, permissionId). Explicit DENY takes precedence if policy defines it. |
| UserRoleAssignment.userId / roleId | User receives a role within a scope. | Assignment includes scopeType, districtId or hospitalId, validFrom, validTo, assignedByUserId and status. |
| StaffDeployment.staffDeploymentId | Where a staff user works, their department/designation and effective dates. | Operational permission requires active deployment and relevant department/qualification where applicable. |
| EncounterCareTeamMember | Staff linked to an encounter for care-purpose access. | Used to restrict assigned clinical reads/writes; role alone is not enough. |
| PatientGuardianLink | Verified guardian relationship and allowed portal actions. | Guardian access must be relationship- and function-limited. |

**CANONICAL NAMING  **Use `roleCode`, `permissionCode`, `userId`, `roleId`, `scopeType`, `districtId`, `hospitalId`, `validFrom`, `validTo`, `assignedByUserId` and `staffDeploymentId` exactly. The database dictionary remains the field-name authority.

# 3. Role Catalogue and Assignment Rules

## 3.1 Governance and policy roles

| **Role code** | **Role name** | **Scope** | **Initial allocation** | **Authority and boundary** |
| --- | --- | --- | --- | --- |
| PROVINCIAL_SUPER_ADMIN | Provincial Super Admin | PROVINCE | One active appointment initially; controlled replacement/handover. | Owns platform administration, global hospital registry and role/user assignment administration; appoints/suspends Hospital Admins and Monitors; manages delegated system configuration and system health. No unrestricted clinical chart access. |
| DEPUTY_COMMISSIONER | Deputy Commissioner (DC) | PROVINCE | As appointed by competent authority; current project decision is province-wide read-only. | Reads all-hospital aggregate operational/performance data and comparisons; filters by district/hospital. Cannot edit, approve, assign, operate workflows or view identifiable patient records. |
| PROVINCIAL_MONITOR | Provincial Monitor | PROVINCE | Two initially; expandable without a database limit. | Read-only aggregate province-wide workflow and performance monitoring. No patient-identifiable data, no configuration, no approval and no operational actions. |
| HOSPITAL_ADMIN | Hospital Admin | HOSPITAL | One primary per hospital initially; additional admins allowed. | Manages assigned hospital: staff/doctor deployment, departments, queues, local schedules/capacity within approved policy, operational configuration, delegated local fees, reports, complaints, inventory configuration and ticket assignment. No automatic clinical chart access. |
| HOSPITAL_MONITOR | Hospital Monitor | HOSPITAL | One per hospital initially; additional monitors allowed. | Read-only aggregate operations and performance for assigned hospital. Cannot edit schedules, users, fees, stock, records or settings; no patient identity/clinical detail. |
| HOSPITAL_DIRECTOR_MS | Hospital Director / Medical Superintendent | HOSPITAL | Per hospital; assigned to facility. | Approves local schedules/rosters and designated operational decisions within delegated authority; sees management KPIs, staffing, waiting lists, workload, safety and approval queues. Does not replace clinical authority. |
| PROVINCIAL_POLICY_AUTHORITY | Provincial Health / Finance Policy Authority | PROVINCE | As formally designated by Government; exact posts and legal delegation are TBD. | Issues provincial clinical/operational/fee/scheduling policy and cross-hospital directives within legal delegation. Health-policy and finance-policy grants must be separated by assigned policy domain; technical Super Admin implements but does not substitute as decision-maker. |

## 3.2 Clinical and operational roles

| **Role code** | **Role name** | **Required scope** | **Baseline responsibility / boundary** |
| --- | --- | --- | --- |
| CONSULTANT_SPECIALIST | Consultant / Specialist | Assigned hospital + assigned specialty / care relationship | Clinical disposition, admission confirmation where required, signed discharge and clinical overrides with reasons. |
| MEDICAL_OFFICER_TMO | Medical Officer / TMO | Assigned hospital + active deployment + assigned encounter/department | Consultations, orders, prescriptions and admission requests within defined authority; confirmation limits follow approved clinical policy. |
| NURSE_WARD_ER_OT | Nurse (Ward / ER / OT) | Assigned hospital + assigned ward/ER/OT + care relationship | Triage within professional scope, nursing records, medication rounds, fault reporting and bed handover/cleaning request. |
| PARAMEDIC | Paramedic | Assigned hospital/ambulance + assigned emergency case | Pre-hospital findings, ambulance log and assigned ER support. |
| PHARMACIST | Pharmacist | Assigned hospital + pharmacy location + assigned dispense | Prescription validation, dispensing, allergy/interaction checks and inventory operations. |
| LAB_DIAGNOSTIC_PROFESSIONAL | Lab Technician / authorized Diagnostic Professional | Assigned hospital + configured modality/section + qualification | Assigned specimen/study worklists, processing, result entry and verification only at required qualification level. |
| REGISTRATION_OFFICER | Registration Officer | Assigned hospital + registration desk | Patient registration, identity capture, assisted registration and permitted demographic corrections. |
| MEDICAL_RECORDS_OFFICER | Medical Records Officer | Authorized provincial/hospital records scope | Identity/demographic correction requests, duplicate review, patient merge/reconciliation and records governance; no independent clinical amendments. |
| BILLING_OFFICER | Billing Officer | Assigned hospital + finance counter/worklist | Charges, invoices, payments, payment investigation and billing complaints; financial data only; no complete clinical chart by default. |
| FINANCE_SUPERVISOR | Finance Supervisor | Assigned hospital + delegated finance scope | Approves delegated financial adjustments/refunds and reconciliation exceptions; cannot approve own transaction where maker-checker applies. |
| PATIENT_SUPPORT_OFFICER | Patient Support Officer | Assigned hospital + assigned complaint case | Receives complaints, categorizes, routes, tracks and communicates resolution; case-specific minimum information only. |
| COMPLIANCE_OFFICER | Compliance Officer | Formally assigned, time-limited investigation scope | Detailed audit investigation only within assigned investigation scope; every detailed access is audited. |
| HOUSEKEEPING_STAFF | Janitorial / Housekeeping Staff | Assigned hospital + assigned ward/theatre/housekeeping task | Bed turnaround, ward/theatre cleaning and housekeeping tasks; separate from technical maintenance trades. |
| SECURITY_STAFF | Security Staff | Assigned hospital + assigned gate/incident task | Gate-post duties, visitor incidents and security task records. |
| IT_SUPPORT | IT Support | Assigned hospital/device/application support scope | Local account, device, network and HMS support tickets; no clinical data access. |
| ADMINISTRATION_STAFF | Administration Staff | Assigned hospital + specifically delegated configuration scope | Scoped administrative configuration and reports; not equivalent to Hospital Admin and cannot exceed explicit assignment. |

## 3.3 Patient portal access contexts

| **Access context** | **Scope / condition** | **Permitted view/actions** | **Restrictions** |
| --- | --- | --- | --- |
| PATIENT_PORTAL_USER | Authenticated patient bound to one patientId. | Own permitted released records, reports, prescriptions, discharge summaries, appointments, token status, bills/receipts and complaint status; create a complaint. | Never another patient’s data. Unreleased result/document not exposed. CNIC/B-Form alone is not a login secret. |
| AUTHORIZED_GUARDIAN_CONTEXT | Verified PatientGuardianLink with valid dates and allowed portal actions. | Approved child/dependent functions specified by the guardian relationship and consent/legal authority. | Not a general staff role; access is not inferred from shared surname, address or possession of a CNIC/B-Form. |
| PATIENT_ASSISTED_REGISTRATION | Patient is being helped by Registration Officer/reception. | Officer may perform registration/identity capture and permitted demographic corrections for the patient. | Assisted registration does not give the officer portal access to the patient’s clinical chart. |

## 3.4 Assignment cardinality and expandability

Initial staffing counts are configuration defaults, not database constraints: one active Provincial Super Admin initially; two Provincial Monitors initially; one primary Hospital Admin per hospital initially; one Hospital Monitor per hospital initially.

The system must permit additional Hospital Admins, Hospital Monitors and Provincial Monitors as needed. No fixed cardinality should be enforced in schema or application code for those roles.

The Provincial Super Admin creates, assigns, suspends and removes Hospital Admin and Monitor assignments within the approved authority model. This includes admins/monitors for any hospital.

A second unrestricted Provincial Super Admin is not the default. Replacement or handover uses a controlled, fully audited process. Whether additional active Super Admins may be formally appointed is a governance decision, not a silent configuration toggle.

Hospital Admin may manage hospital staff and doctor deployments/roles only within its own hospital and delegated role catalogue; it cannot administer another hospital or grant itself provincial authority.

UserRoleAssignment must be effective-dated and revocable. Role removal, scope change, suspension, transfer or account disablement must promptly invalidate/re-evaluate existing sessions.

Conflicting assignments (for example, maker and checker on the same financial transaction) must be blocked at command time even if the user has both role codes.

# 4. Governance Roles: Detailed Permissions

| **Role** | **Allowed actions (scope-bound)** | **Explicit denials / conditions** |
| --- | --- | --- |
| Provincial Super Admin | R/M: hospital registry, accounts, role catalogue/assignments, platform configuration, module health, security/system alerts and province-level aggregate KPIs. C/U/A: create/activate/suspend registry and manage approved assignments/configuration. | No default clinical chart, patient identity detail, diagnosis, prescription or individual encounter access. Cannot approve clinical protocols, statutory policy or financial/clinical decisions merely because it has technical admin rights. |
| Deputy Commissioner | R: province-wide aggregate hospital performance, queues/waiting, attendance totals, admissions/discharges totals, OT waits, pharmacy shortages, complaint/maintenance performance and finance aggregates; district/hospital filters. | Read-only only. No C/U/A/assign/export of identifiable data. No patient names, CNIC/B-Form, diagnosis, prescriptions, clinical chart or patient-level record. |
| Provincial Monitor | R: province-wide aggregate workflows, service volumes, wait measures, module health and performance indicators. | Read-only. No create, edit, approve, assign, schedule, user/role, fee, stock or workflow action. No patient-identifiable data. |
| Hospital Admin | R/M: assigned hospital users/staff/doctor deployments, department configuration, queues, operational resources, inventory configuration, complaints/tickets, hospital reports and delegated fee/schedule settings. C/U: add/manage hospital staff/doctor configuration and local operational settings. | No clinical chart, patient identity detail beyond minimum administrative need, note/diagnosis/order edits or clinical sign-off. No cross-hospital management. Local fee changes only within delegated provincial fee policy. |
| Hospital Monitor | R: aggregate hospital operations, workflow progress, waiting times, unresolved issues, service and performance indicators. | Read-only. Cannot edit/approve/manage users, schedules, fees, stock, clinical or operational records; no patient identity or clinical detail. |
| Hospital Director / MS | R: hospital management KPIs, staffing, rosters/schedules, surgical waiting indicators, workload, safety/operational queues and approval queues. A: approve local schedules/rosters and designated operational decisions inside delegated authority. | Does not receive clinical authority merely by being Director/MS. Clinical note, diagnosis, order, admission or discharge decisions require a separate authorized clinical role if the person is clinically qualified and assigned. |
| Provincial Policy Authority | C/U/A: province-wide policy objects only for the authorized policy domain (health/clinical/operational or finance/fees/scheduling) and legal delegation; can issue cross-hospital directives within that authority. | Exact government job titles, policy domains, approval chain and legal delegation are TBD. Cannot use policy authority as routine patient chart access or local hospital operational account. |

## 4.1 Appointment and role administration flow

Provincial Super Admin creates or selects a GlobalUser account and assigns the Hospital Admin, Hospital Monitor or Provincial Monitor role at the correct scope with effective dates and a recorded reason.

For hospital staff, Hospital Admin may manage StaffDeployment and department assignment only for its own hospital and only for role codes that the Super Admin/policy catalogue permits it to administer.

Provincial policy roles are assigned only by the competent government authority process. Technical Super Admin may implement the approved assignment, but may not create statutory delegation by itself.

The application records the assigning actor, scope, role, effective dates, previous state, new state, reason, approver where required and effective time.

On revocation/expiry/transfer/suspension, the server must re-check account state and assignment version on every protected action; stale JWT claims cannot continue to authorize the old role.

# 5. Clinical and Operational Roles: Detailed Permissions

| **Role** | **Read access** | **Create / update / approve** | **Hard boundaries** |
| --- | --- | --- | --- |
| Consultant / Specialist | Assigned encounter; relevant patient history across hospitals for legitimate care; diagnoses, notes, orders, admission/discharge context. | Create/sign consultation and progress notes; order diagnostics/medications; confirm admissions where required; sign discharge; perform clinical disposition and clinical override with reason. | Cannot access unrelated patients without care purpose. Cannot amend another hospital’s source encounter; cannot perform privileged admin/fee/role management unless separately assigned. |
| Medical Officer / TMO | Assigned encounters and relevant clinical history needed for current care. | Consult, create clinical notes within authority, create diagnostic/medication orders, request admission and record clinical assessment. | Admission confirmation and discharge/signature limits depend on approved clinical policy; TMO limitations are TBD by clinical governance. |
| Nurse (Ward / ER / OT) | Assigned ward/ER/OT patients, active encounters, nursing tasks, medication-round information and orders necessary to administer care. | Triage within scope, record vitals/nursing notes, record medication rounds, bed handover/cleaning request, maintenance fault report. | No independent diagnosis, prescription creation, consultant disposition or unrelated patient chart search. Nursing scope and eMAR actions require clinical policy. |
| Paramedic | Assigned ambulance/emergency case and pre-hospital context. | Record pre-hospital findings, ambulance log, transfer/arrival information and assigned ER support tasks. | No broad longitudinal chart access or routine non-emergency clinical write access. |
| Pharmacist | Prescription/MedicationOrder, relevant allergies/interactions and dispensing/stock records for assigned work. | Validate prescription, record checks, dispense/partial dispense, manage stock movements at assigned pharmacy locations. | No complete clinical chart, independent prescribing or clinical note amendment under this role. |
| Lab Technician / Diagnostic Professional | Assigned test/study order, specimen, required indication and worklist fields for assigned section. | Collect/process specimen or assigned study; enter results; verify/release only if qualification and configured authorization permit. | No full clinical chart by default; no result verification without required qualification; cannot alter clinician diagnosis/order. |
| Registration Officer | Patient identity match, demographics, guardian linkage status and registration/encounter setup fields needed at registration. | Create normal registration with mandatory CNIC/B-Form identity; assisted registration; create emergency temporary registration in parallel/after stabilization; perform explicitly permitted demographic corrections. | No clinical narrative, diagnosis, prescription or diagnostic result access. Does not perform patient merge/reconciliation unless separately assigned the Medical Records role. |
| Medical Records Officer | Patient identity, demographics, identity history, merge candidates, record correction metadata and governance/audit references. | Review identity/demographic correction requests, duplicate review, prepare/execute approved patient merge/reconciliation, maintain identity record quality. | No independent clinical amendments or unrestricted clinical narratives; clinical content must be corrected by the authorized clinician/diagnostic professional. |
| Billing Officer | Billable service codes, encounter billing references, invoice, payment, receipt, payer/claim and financial complaint data. | Create/issue charges and invoices, record payments, investigate billing disputes and prepare adjustment/refund requests. | No complete clinical chart, diagnosis or clinical note. Only minimum service information required to bill. |
| Finance Supervisor | Assigned hospital financial ledgers, invoices, payments, reconciliations, cashier shifts, adjustment/refund requests. | Approve delegated refunds/adjustments and reconciliation exceptions; authorize financial posting under maker-checker policy. | Cannot approve own transaction when maker-checker applies; cannot edit clinical chart or set provincial policy unless separately delegated. |
| Patient Support Officer | Assigned complaint case and minimum patient contact/reference details necessary to route and communicate. | Create/triage/assign/update complaint status, record communication, escalate and close/reopen within process. | No broad chart, diagnosis, prescription or unrelated billing detail; use case-specific minimum information only. |
| Compliance Officer | Detailed audit/security records within formally assigned time-limited investigation scope. | Read detailed audit evidence, investigate assigned scope, record findings and escalate security/compliance incidents. | No standing unrestricted access; scope expires; all detailed reads/exports are themselves audited. Clinical chart access is not implied. |
| Janitorial / Housekeeping Staff | Assigned bed/ward/theatre cleaning tasks and resource identifiers needed to complete work. | Accept/complete housekeeping tasks, record clean/turnover status and submit verification where authorized. | No patient clinical record, diagnosis, identity number or treatment detail. |
| Security Staff | Assigned gate post, access/visitor incident and security task records. | Record gate/visitor check-in and security incidents, update assigned security task status. | No clinical records, patient identity detail or clinical workflow action. |
| IT Support | Assigned user/account support ticket, workstation/device/printer/network/module-health metadata. | Create/assign/resolve IT tickets, troubleshoot accounts/devices, record module outage and maintenance status within support authority. | No patient chart, clinical record, test result, billable detail or production secret access. |
| Administration Staff | Only assigned hospital configuration objects and approved operational reports. | Perform explicitly delegated configuration/report tasks; support workflow administration. | Not a substitute for Hospital Admin. Cannot manage privileged roles, provincial policy, fee approvals or clinical records unless a separate permission is granted. |

**QUALIFICATION GATE  **Diagnostic result verification, clinical signing, prescribing, admission/discharge authority and other regulated actions must be checked against an active staff deployment and required qualification/credential. A role code alone is insufficient.

# 6. Patient and Guardian Access

| **Data/function** | **Read** | **Create/update** | **Restrictions** |
| --- | --- | --- | --- |
| Own identity/profile | Read permitted own profile and identity status; submit correction request. | Update only approved contact/profile fields through validated patient workflow. | Cannot change verified CNIC/B-Form directly or alter patientId. |
| Appointments and queues | Read own appointments, department/doctor selection options, queue token/status and permitted wait estimates. | Book/reschedule/cancel within configured rules; submit assisted request. | Cannot manipulate queue order, token number or clinical priority. |
| Clinical records | Read own released records permitted by policy, including released reports, prescriptions and discharge summaries. | May submit a correction/complaint request; may not edit clinical source records. | Unreleased diagnostic results or restricted medico-legal content are not automatically visible. |
| Billing | Read own bills, receipts and payment status. | Pay through configured payment method; submit billing dispute. | Cannot modify fee schedule, waive charges or change ledger. |
| Complaints | Read own complaint status and communication. | Create complaint and respond to case communications. | Cannot see another person’s complaint. |
| Guardian/dependent | Read only child/dependent functions permitted by verified PatientGuardianLink and policy. | Perform approved guardian portal actions. | Guardian access is time-bound, evidence-backed and cannot exceed allowed child-record functions. |

**AUTHENTICATION  **Patient Portal requires a verified registered phone plus OTP or another approved secure method. CNIC/B-Form is an identity-matching attribute, not a login secret. Guardian portal access is based on a verified guardian relationship.

# 7. Module-by-Module Permission Matrix

The matrix below is the cross-module implementation view. “Assigned” means the user must have the relevant active hospital deployment, department/task assignment and permission. “Relevant clinical context” means only the minimum data required for the current care task.

| **Module / resource group** | **Who may do what** | **Important denial / enforcement** |
| --- | --- | --- |
| Hospital registry and onboarding | Provincial Super Admin: manage global registry and hospital activation workflow. Provincial Policy Authority: approve policy/delegation elements in its domain. Hospital Admin: view/configure only assigned hospital setup. Hospital Director/MS: review/approve designated local readiness/operational decisions. | No hospital staff can create a new global hospital unless explicitly assigned by Super Admin authority. Hospital activation requires onboarding gates and authorized approval. |
| User, role and staff deployment | Provincial Super Admin: manage Hospital Admin/Monitor assignments and privileged role administration. Hospital Admin: manage staff/doctor deployments at its own hospital within delegated role catalogue. Hospital Director/MS: view staffing and approve designated rosters. Staff: read own deployment/roster information as published. | No Hospital Admin can edit another hospital’s staff. No monitor/DC can create, assign or suspend accounts. Privileged role changes are audited and session-revoking. |
| Patient registration and identity | Registration Officer: create/assist registration, identity capture/matching, emergency temporary record. Medical Records Officer: identity correction, duplicate review and approved merge workflow. Patient: own portal profile/correction request. Clinicians: relevant identity confirmation for care. | No clinical access for registration. Normal registration requires verified/approved CNIC or B-Form process. Emergency care is not delayed for identity completion. |
| Patient chart and longitudinal history | Patient: own released subset. Treating clinician/care team: assigned/current encounter and relevant prior cross-hospital history for care purpose. Nurse/Pharmacist/Diagnostic Professional: task-specific subset. Medical Records Officer: identity/demographic metadata only. | No chart access from Hospital Admin, monitors, DC, Super Admin, IT, security, housekeeping, billing or support roles. Cross-hospital reads are projection-only and purpose-logged. |
| ER and triage | Consultant/MO/Nurse/Paramedic: assigned emergency workflows according to professional scope. Registration Officer: parallel/after-stabilization registration. Hospital Admin: operational configuration/report only. | Triage category and clinical treatment are professional decisions. Unidentified patient can be treated before registration; emergency temporary identity remains auditable. |
| OPD and doctor scheduling | Patient/Registration Officer: eligible doctor choice/booking. MO/Consultant: assigned consultations. Hospital Admin: doctor, session and capacity configuration. Hospital Director/MS: approve schedule/roster changes within delegation. Monitor/DC: aggregate waits/workload only. | System allocation and capacity rules are enforced by server. No admin or monitor can clinically override queue priority. Schedule change must be versioned, justified and audited. |
| Queue and token management | Patient: own token/status. Assigned queue staff: call/serve/reassign/no-show according to workflow. Hospital Admin: queue configuration. Monitors/DC: aggregate queue metrics. | No client-side token editing. Token creation/counter allocation must be atomic and durable. Clinical priority override requires authorized reason and audit. |
| Clinical encounter, orders, admission and discharge | Consultant: disposition, required admission confirmation, signed discharge and clinical overrides. MO/TMO: consultations, orders, prescriptions and admission requests within authority. Nurse: nursing documentation and assigned care tasks. Patient: own released outputs. | Clinical finalization only by authorized clinician. Other hospitals can read relevant history under care purpose, but cannot amend source encounter. |
| Laboratory | Clinicians: order tests. Diagnostic staff: assigned specimen/worklist/result tasks and qualified verification. Patient: released result only. Hospital Admin: catalogue/configuration only. | Direct access is allowed only for configured, clinically approved tests. Result verification/release checks qualification and approved process. |
| Radiology and imaging | Clinicians: order. Diagnostic/radiology staff: assigned study/worklist, processing/report roles according to qualification. Patient: released report. Hospital Admin: resource/service configuration only. | PACS images are not exposed to administrative roles. Direct access only through approved allowlist/protocol; report amendment preserves original. |
| IPD, beds and wards | Consultant/MO: admission request/confirmation per authority. Nurse: assigned ward care and bed handover/cleaning request. Housekeeping: cleaning tasks. Hospital Admin: ward/bed resource configuration. Hospital Director/MS: management and designated approvals. | Bed allocation is operationally controlled; no permission to overwrite occupancy history. Clinical chart access and bed management are distinct grants. |
| OT and surgical waiting list | Consultant: surgical request, clinical priority/readiness and procedure decisions. OT authorized staff: assigned lists/tasks. Hospital Admin: theatre/session configuration. Hospital Director/MS: delegated schedule/roster approvals. Monitor/DC: aggregate waits/utilization. | Priority policy is clinical-governance approved. Administrative role cannot modify individual clinical priority or jump the waitlist. |
| Pharmacy and medicine inventory | Prescriber: medication order. Pharmacist: prescription validation, dispense and inventory. Patient: own released prescription. Hospital Admin: stock/location configuration and aggregate stock view. Finance/Billing: billable amount only. | Dispensing/stock movements are separate and audited. No hospital admin or monitor access to patient clinical details. |
| Stores, CSSD and blood bank | Assigned supply/CSSD/blood bank personnel perform only their assigned handling, verification and inventory tasks. Clinician sees clinically relevant availability/order context. Hospital Admin configures site resources. | Exact sub-role names, certifications and approval steps are TBD if not explicitly listed in the role catalogue. No broad patient chart access. |
| HR, roster, attendance and leave | Hospital Admin: local staff/doctor deployment and assigned HR configuration. Hospital Director/MS: approve published local rosters. Staff: own roster/attendance/leave details. Provincial HR function: cross-hospital transfer where formally assigned. | A dedicated provincial HR job title/assignment authority is not fully specified; do not grant it to DC/monitors by assumption. Roster solver is not an approver. |
| Works, assets and maintenance | Any authorized hospital staff member may create a fault ticket. Assigned maintenance division technicians update work logs; authorized verifier verifies repair. Housekeeping handles cleaning separately. Hospital Admin assigns tickets/resources. IT Support handles HMS/device tickets. | Maintenance hold and operational status are distinct. Ticket resolution alone does not return an asset/bed/theatre to service. |
| Finance, fees and billing | Billing Officer: charges/invoices/payments and billing disputes. Finance Supervisor: delegated refund/adjustment approvals. Hospital Admin: local fee configuration only where delegated. Provincial Finance Policy Authority: province fee policy. Patient: own bills/receipts. DC/monitors: aggregate financial metrics. | Maker-checker separation; immutable posted ledger; local fee settings cannot exceed provincial policy. No clinical chart to billing roles. |
| Complaints and patient support | Patient/staff: submit complaint. Patient Support Officer: assigned case routing and communications. Hospital Admin: assign/escalate local tickets. Registration/Medical Records/Billing/Clinical owner receives only category-specific work. | Patient Support sees minimum case information; clinical complaint content is restricted to authorized clinical reviewer. |
| Audit, compliance and security | Compliance Officer: detailed, assigned, time-limited audit investigations. Provincial Super Admin: system/admin audit and security health appropriate to platform role. Hospital Director/MS: designated hospital operational audit/approval queue view. Monitors/DC: aggregate only. | Audit access itself is audited. No ordinary user can edit/delete audit events. Investigation scope expires. |
| IT support and module health | IT Support: device/account/network/application helpdesk and module health metadata. Hospital Admin: assigned hospital module availability view. Provincial Super Admin: platform health. Monitors/DC: aggregate uptime/flow status only. | No clinical record access. A static maintenance page must not imply an action succeeded. |
| Reports and exports | Each role reads reports only in its scope. DC/monitors receive aggregate/de-identified reports. Hospital Admin/Director see hospital operational reports. Compliance exports only assigned investigation evidence. | Export is a separate permission; default export is aggregate/de-identified. All access, filters and exports are audited. |

# 8. Patient Data Visibility and Privacy Matrix

| **Role / class** | **Access basis** | **Permitted data subset** | **Must not receive** |
| --- | --- | --- | --- |
| Patient | Own permitted released data only. | Identity and demographics; own released clinical outputs; own appointments, tokens, bills and complaints. | Unreleased/restricted record and another person’s information. |
| Authorized Guardian | Only dependent records/actions approved by verified guardian link. | Approved identity, appointment, released record and portal actions within guardian authority. | Access outside relationship, after expiry/revocation or beyond permitted child-record functions. |
| Consultant / treating clinician | Assigned/current care + relevant cross-hospital history. | Clinical record, diagnosis, allergies, relevant prior care, orders, reports and current encounter. | Unrelated patient or unrelated facility operational data. |
| MO / TMO | Assigned care context only. | Relevant clinical history and information required for consultation/orders. | Actions outside approved clinical authority; broad administrative access. |
| Nurse | Assigned ward/ER/OT care context. | Nursing/vitals, medication administration information, relevant orders, allergy/safety warnings. | Full unrelated chart, independent diagnosis/prescription or other ward patients. |
| Paramedic | Assigned emergency transport case. | Pre-hospital findings, relevant emergency context and handover details. | Routine full longitudinal history without an approved care purpose. |
| Pharmacist | Prescription/dispensing context. | Medication order, allergy/interaction flags, minimum demographics to verify patient. | Complete clinical narrative, full diagnosis list or unrelated encounter history. |
| Lab/diagnostic staff | Assigned diagnostic order/worklist. | Test requested, relevant indication, specimen details, result values and necessary demographics. | Whole chart, unrelated encounter or unrelated specialty information. |
| Registration Officer | Registration identity context. | Identity match status, CNIC/B-Form capture, demographics and guardian status. | Clinical notes, diagnosis, prescription, result narrative. |
| Medical Records Officer | Identity/record-governance context. | Identity history, demographics, merge candidate references, correction metadata. | Unrestricted clinical narrative or independent clinical amendments. |
| Billing Officer | Financial context only. | Charge code, invoice, payment, payer/receipt and billing dispute data. | Diagnosis, clinical notes, full patient chart. |
| Patient Support Officer | Assigned complaint case only. | Complaint category, contact/reference information, status and minimum details needed for response. | Broad chart or unrelated billing/diagnostic detail. |
| Hospital Admin | Operational configuration and aggregate/report data. | Users/staff deployments, schedules, departments, queues, resources, delegated fees, complaints, inventory and operational reports. | Patient identity details or clinical chart by default. |
| Hospital Director/MS | Management and approval data. | Staffing, schedules, waiting-list indicators, workload, safety metrics and approvals. | Clinical chart by administrative appointment alone; separate clinician assignment required. |
| Hospital/Provincial Monitor | Aggregate/de-identified operational data only. | Volumes, wait times, performance, workflow status and non-identifying trends. | Patient name, CNIC/B-Form, encounter detail, diagnosis, prescription or identifiable clinical record. |
| DC | Province-wide aggregate/de-identified operational and financial performance. | Hospital comparisons, service metrics, wait measures, admissions/discharges totals, shortages and performance. | Any patient-identifiable information; any mutation/approval. |
| Provincial Super Admin | System/registry/role/configuration and aggregate system health. | Hospital registry, role administration, configuration status, system alerts and aggregate performance. | Unrestricted clinical chart; patient-level clinical content is not inferred from super-admin status. |
| Compliance Officer | Specific assigned investigation. | Detailed audit/security records and evidence needed for the assigned investigation. | Persistent blanket clinical access; access beyond investigation scope/time limit. |
| IT Support / Security / Housekeeping | No patient clinical data. | Only support/visitor/housekeeping task metadata required for assigned task. | Patient chart, CNIC/B-Form, diagnosis, prescription or result. |

# 9. Canonical Permission Code Catalogue

Permission codes below use the shared data-dictionary convention: `resource.action`. The exact code is stored in Permission.permissionCode; Permission.resourceCode and actionCode remain separately queryable. The grants listed are role-level candidates for approval and are narrowed by scope, deployment, care relationship, qualification and target record.

## Platform and hospital registry

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| platform.health.read | Read platform health, module availability and system alerts. | PROVINCIAL_SUPER_ADMIN; IT_SUPPORT (assigned technical detail) |
| hospital.registry.read | Read global hospital registry and onboarding status. | PROVINCIAL_SUPER_ADMIN; PROVINCIAL_POLICY_AUTHORITY (read policy-related view) |
| hospital.registry.create | Create a hospital registry record. | PROVINCIAL_SUPER_ADMIN |
| hospital.registry.update | Update hospital registry/configuration status. | PROVINCIAL_SUPER_ADMIN; approval gates still apply |
| hospital.onboarding.manage | Manage assigned hospital onboarding configuration/checklists. | PROVINCIAL_SUPER_ADMIN; HOSPITAL_ADMIN (assigned hospital tasks) |
| hospital.activation.approve | Approve activation after mandatory readiness gates. | Authorized go-live approver; exact approval assignment TBD |

## Users, roles and deployments

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| user.account.manage | Create/invite/suspend/revoke eligible staff accounts. | PROVINCIAL_SUPER_ADMIN; HOSPITAL_ADMIN for assigned staff functions within delegated policy |
| role.catalogue.manage | Create/change the global role/permission catalogue. | PROVINCIAL_SUPER_ADMIN under approved change control |
| role.assignment.manage | Create/change/revoke scoped user-role assignments. | PROVINCIAL_SUPER_ADMIN; HOSPITAL_ADMIN for delegated local departmental assignments |
| staff.deployment.manage | Add/update staff deployment at one hospital. | HOSPITAL_ADMIN (own hospital); formally assigned Provincial HR authority TBD |
| session.revoke | Revoke or invalidate sessions after role/scope/account changes. | PROVINCIAL_SUPER_ADMIN; identity/security service; authorized admin workflow |

## Patient identity and records

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| patient.identity.read_match | Read identity match status and minimum demographics. | REGISTRATION_OFFICER; MEDICAL_RECORDS_OFFICER; relevant clinician as necessary |
| patient.identity.register | Create normal patient identity registration. | REGISTRATION_OFFICER; patient self-service only through validated portal path |
| patient.identity.correct.request | Submit/review identity/demographic correction request. | PATIENT; REGISTRATION_OFFICER; MEDICAL_RECORDS_OFFICER |
| patient.identity.merge.review | Review duplicate candidate and merge evidence. | MEDICAL_RECORDS_OFFICER |
| patient.identity.merge.approve | Approve/execute patient merge under approved process. | Authorized records approver; exact maker/checker policy TBD |
| patient.portal.recover | Verify a patient in person and issue a one-time code so the patient can reset the portal password when the phone on file is unavailable (hospital-assisted recovery). PROPOSED by D-77, not in the approved matrix. | REGISTRATION_OFFICER |
| patient.record.read_own | Read own permitted released patient records. | PATIENT_PORTAL_USER |
| patient.record.read_assigned | Read assigned/current clinical record. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO; NURSE_WARD_ER_OT as task-limited |
| patient.history.read_care_context | Read relevant prior clinical history across hospitals for a legitimate care purpose. | Authorized CONSULTANT_SPECIALIST / care team; other clinical roles only if policy permits |
| patient.record.break_glass | Invoke temporary emergency access. | Authorized clinician only; reason, expiry, alert and retrospective review required |
| patient.record.amend_clinical | Amend signed clinical content. | Authorized clinician under clinical correction workflow |
| patient.record.read_demographic_governance | Read identity/demographic correction and merge metadata. | MEDICAL_RECORDS_OFFICER; REGISTRATION_OFFICER subset |

## Clinical workflows

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| encounter.read_assigned | Read assigned encounter and care context. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO; NURSE_WARD_ER_OT; PARAMEDIC emergency subset |
| clinical.note.create | Create clinical note in assigned encounter. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO; NURSE_WARD_ER_OT for nursing note subtype |
| clinical.note.sign | Sign/finalize clinical note. | Authorized clinician; nurse signature only for nursing documentation subtype where policy permits |
| clinical.diagnosis.create_update | Record/update diagnosis within clinical authority. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO within scope |
| diagnostic.order.create | Create lab/imaging diagnostic order. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO; approved direct-access pathway separately governed |
| medication.order.create | Create medication order/prescription. | Authorized prescriber; exact MO/TMO limits TBD |
| admission.request | Request IPD admission. | CONSULTANT_SPECIALIST; MEDICAL_OFFICER_TMO |
| admission.confirm | Confirm admission where required by clinical policy. | CONSULTANT_SPECIALIST / specifically authorized clinician |
| discharge.sign | Sign clinical discharge summary/disposition. | CONSULTANT_SPECIALIST / authorized clinician |
| clinical.override | Override system recommendation with reason code. | Authorized clinician only; audit mandatory |

## Diagnostics, pharmacy and operational services

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| lab.worklist.read_assigned | Read assigned lab worklist/specimen. | LAB_DIAGNOSTIC_PROFESSIONAL |
| lab.result.enter | Enter lab result. | LAB_DIAGNOSTIC_PROFESSIONAL |
| lab.result.verify | Verify/release result if qualified. | Qualified LAB_DIAGNOSTIC_PROFESSIONAL |
| radiology.worklist.read_assigned | Read assigned radiology worklist/study. | Qualified LAB_DIAGNOSTIC_PROFESSIONAL / diagnostic deployment |
| radiology.report.sign | Sign radiology report. | Authorized radiology professional; exact job code/qualification TBD |
| pharmacy.dispense | Dispense against valid medication order. | PHARMACIST |
| pharmacy.stock.manage | Manage pharmacy inventory movements at assigned location. | PHARMACIST; HOSPITAL_ADMIN configuration/report subset |
| queue.ticket.operate | Call/serve/skip/recall/reassign assigned queue ticket. | Assigned queue operator; exact workstation role set is configured by department |
| queue.policy.manage | Manage queue configuration/policy at hospital scope. | HOSPITAL_ADMIN within approved provincial/clinical policy |
| housekeeping.task.update | Update assigned cleaning/turnover task. | HOUSEKEEPING_STAFF |
| maintenance.ticket.create | Report asset fault. | Any authenticated authorized hospital staff member |
| maintenance.ticket.manage | Assign/update technical maintenance ticket. | Assigned maintenance division staff / HOSPITAL_ADMIN dispatcher; division role catalogue TBD |
| maintenance.repair.verify | Independently verify repair. | Authorized verifier; separation from repairer where policy requires |

## Scheduling, finance, complaint, audit and reporting

| **Permission code** | **Meaning** | **Candidate role grants** |
| --- | --- | --- |
| schedule.local.manage | Configure doctor/department/OT local schedules within policy. | HOSPITAL_ADMIN |
| schedule.local.approve | Approve local schedules/rosters within delegated authority. | HOSPITAL_DIRECTOR_MS |
| schedule.policy.manage | Issue/approve province-wide schedule policy. | PROVINCIAL_POLICY_AUTHORITY (scheduling domain) |
| fee.local.manage | Manage local fee settings within delegated provincial fee schedule. | HOSPITAL_ADMIN only where explicitly delegated |
| fee.policy.approve | Approve province-wide fee policy/schedule. | PROVINCIAL_POLICY_AUTHORITY (finance domain) |
| billing.invoice.manage | Create/issue/update draft billing documents and record payments. | BILLING_OFFICER |
| finance.adjustment.request | Request refund/financial adjustment. | BILLING_OFFICER; other assigned finance makers |
| finance.adjustment.approve | Approve delegated financial adjustment/refund. | FINANCE_SUPERVISOR; maker-checker distinct |
| complaint.case.manage_assigned | Manage assigned patient complaint. | PATIENT_SUPPORT_OFFICER |
| report.aggregate.read_province | Read aggregate province-level reports. | DEPUTY_COMMISSIONER; PROVINCIAL_MONITOR; PROVINCIAL_SUPER_ADMIN |
| report.aggregate.read_hospital | Read aggregate report for assigned hospital. | HOSPITAL_MONITOR; HOSPITAL_ADMIN; HOSPITAL_DIRECTOR_MS |
| report.export_deidentified | Export de-identified/aggregate report. | Only explicitly assigned report/export role; exact delegated list TBD |
| audit.investigation.read | Read detailed audit evidence for assigned time-limited case. | COMPLIANCE_OFFICER |
| audit.event.read_system | Read system/admin audit detail needed for platform security. | PROVINCIAL_SUPER_ADMIN / security role by specific permission, not blanket chart access |
| it.support.ticket.manage | Manage assigned IT support ticket and technical metadata. | IT_SUPPORT |

**PERMISSION CATALOGUE STATUS  **These permission identifiers are a proposed canonical first cut to align the permission matrix with Permission.permissionCode. Before schema freeze, merge them with the final shared resource/action catalogue and test all grants/denials. A candidate grant is not statutory authorization.

# 10. Restricted and Prohibited Operations

| **Rule** | **Enforcement** |
| --- | --- |
| No admin-to-clinical inheritance | Hospital Admin, Super Admin, DC, provincial/hospital monitors and Administration Staff do not automatically read clinical charts. |
| No monitor/DC mutation | DC and all monitor roles cannot create, edit, approve, assign, alter schedules/fees/stock or operate a hospital workflow. |
| No patient-ID login | CNIC/B-Form is for identity resolution; it is not a password or authentication secret. |
| No cross-hospital operational bypass | A clinician’s cross-hospital history read is a limited projection. It does not authorize write access to another hospital encounter or its operational records. |
| No silent record deletion | Clinical, diagnostic, identity and financial source records are not silently deleted/overwritten. Use correction/amendment or compensating transactions. |
| No self-approval where segregation is required | A user cannot approve their own refund/adjustment or other maker-checker transaction where the rule applies. |
| No unqualified clinical action | Diagnosis, prescription, clinical sign-off, lab verification or report signing requires the appropriate professional scope and qualification. |
| No patient data in monitoring | DC and monitors see aggregated/de-identified metrics, never name, CNIC/B-Form, diagnosis, prescription or identifiable encounter. |
| No unrestricted audit view | Detailed audit investigation is time-limited and assigned; audit reads are themselves logged. |
| No privilege from route visibility | Frontend hiding, route protection or a displayed button is not sufficient; server command/query checks are mandatory. |
| No unsupported administrative authority | Hospital Admin cannot change provincial fee policy, clinical protocol or another hospital’s setup. |
| No free-form role proliferation | Prefer existing role + deployment scope; new roles require a business rationale and permission review. |

# 11. Authentication, Session and Audit Enforcement

| **Control** | **Requirement** |
| --- | --- |
| Staff accounts | Unique account; approved secure password hash; MFA for privileged roles, including Super Admin, DC, monitors and Hospital Admin. |
| Patient portal | Verified registered phone + OTP or another approved secure method; CNIC/B-Form alone is never a login secret. |
| Authorization point | Every protected server action, query, worker, webhook and export checks current account, role, permission, scope and relevant relationship. |
| Scope enforcement | Resolve hospital scope from trusted session/route and active UserRoleAssignment/StaffDeployment; never trust raw hospitalId supplied by browser. |
| Session freshness | Check account status and current assignment/deployment version. Role/scope revocation, suspension or transfer promptly invalidates/re-evaluates sessions. |
| Sensitive read auditing | Patient identity lookup, clinical chart access, cross-hospital history, break-glass, audit detail and exports create audit events with actor, target, scope, action, purpose, time and outcome. |
| Administrative audit | Role/scope changes, hospital activation, configuration, schedule/fee approvals, export, worker and integration action record actor, before/after summary, reason, approver where applicable and effective time. |
| Audit tamper protection | Ordinary users cannot edit/delete audit events; high-assurance events use protected/tamper-evident or write-once archival controls. |
| Break-glass | Authorized clinician only; minimum patient/scope; reason selected and explained; short expiry; immediate audit/security event; retrospective review. It is not an admin bypass. |
| Least privilege data response | Return only fields needed for the role’s action. Do not return full ORM objects to a role-limited screen/API if a narrow DTO is sufficient. |

## 11.1 Enforcement sequence for each request

Authenticate the actor and resolve whether it is a patient portal principal, staff user or trusted service account.

Load current account status, session version and active UserRoleAssignment; deny expired, revoked, suspended or disabled assignments.

Resolve the requested resource, action and hospital/provincial scope; compare against the assignment scope.

For staff, verify active StaffDeployment, department, job title, specialty and qualification where required.

For clinical records, verify encounter ownership, care-team relationship or approved emergency/care-purpose path; record purpose for cross-hospital read.

For financial or administrative approval, enforce maker-checker, delegation and effective fee/schedule policy.

Execute the domain command/query under tenant guard/RLS, write audit event and outbox event if required, and return only authorized fields.

# 12. Required Authorization Tests and Traceability

| **Source requirement** | **Test area** | **Minimum passing evidence** |
| --- | --- | --- |
| IAM-001 | Staff account and password | No plaintext password; only secure password hash; successful login test. |
| IAM-002 | Privileged MFA | MFA enforced for Super Admin, DC, monitors and Hospital Admin. |
| IAM-003 | Patient authentication | CNIC/B-Form alone cannot authenticate; verified phone+OTP or approved secure method required. |
| IAM-004 | Role/scope model | User/Role/Permission/UserRoleAssignment supports PROVINCE/DISTRICT/HOSPITAL and rejects invalid scope pairing. |
| IAM-005 | Super Admin role management | Super Admin creates/assigns/suspends/removes Hospital Admin and Monitor assignments; change takes effect and is audited. |
| IAM-006 | Expandability | Additional Hospital Admins, Hospital Monitors and Provincial Monitors can be assigned; no fixed cardinality cap. |
| IAM-007 | Hospital Admin isolation | Hospital Admin can manage own hospital staff/doctors/departments but cannot alter another hospital’s deployment. |
| IAM-008 | Local schedule/capacity | Updates require versioning, authority checks and audit. |
| IAM-009 | DC read-only | Province-wide aggregate dashboards work; all mutations and patient-identifiable views are denied server-side. |
| IAM-010 | Monitor read-only | Provincial/Hospital Monitor attempts to edit, approve or manage are rejected server-side. |
| IAM-011 | Session freshness | Suspended/transferred/revoked account cannot use old session to perform protected operation. |
| IAM-012 | Admin audit | Every tested administrative action has actor, scope, before/after, reason, approver where applicable and effective time. |
| REP-001 / REP-002 | Patient and clinician access | Patient sees own permitted released data; treating clinician can see relevant cross-hospital history under care-purpose authorization. |
| REP-003 to REP-005 | DC/monitor dashboards | Only aggregate/de-identified data; no mutation; hospital scope enforced for Hospital Monitor. |
| REP-006 to REP-009 | Reports and exports | Hospital Admin/Director see assigned hospital reports; exports aggregate/de-identified by default and all access/export is audited. |
| CMP-003 to CMP-008 | Complaints, corrections, investigations | Patient Support sees minimum case data; identity corrections route to Registration/Records; clinical/diagnostic amendment restricted; finance adjustments require approval; Compliance access time-limited. |
| AUD-001 to AUD-009 | Audit and security | Identity lookup, clinical reads, finance changes, queue changes, role/configuration/export, audit access and unusual access are logged/detected. |

## 12.1 Negative tests that must be automated

A Hospital Admin for Hospital A attempts to read or update Hospital B staff, schedules, fees or operational records: denied.

A DC or any monitor attempts to view a patient name, CNIC/B-Form, diagnosis, prescription or encounter chart: denied.

A DC or monitor attempts to create, edit, approve, assign, change schedule/fee/stock or call a queue token: denied.

A Super Admin attempts clinical chart access using only the Super Admin role: denied.

A Billing Officer attempts to open a clinical note or diagnosis: denied; invoice data remains available.

A Registration Officer attempts to read a clinical note or lab result narrative: denied.

A Medical Records Officer attempts to amend clinical content: denied; identity correction workflow remains available.

A Patient attempts to read another patientId or an unreleased result: denied.

A guardian attempts child access after relationship expiry/revocation: denied.

A staff member with an old JWT after transfer/suspension/role revocation attempts a protected action: denied.

A clinician from another hospital attempts to amend the source hospital encounter: denied; permitted care-purpose projection read is separately tested.

A Finance Supervisor attempts to approve their own refund/adjustment: denied when maker-checker applies.

An unqualified diagnostic user attempts to verify/release a result: denied.

A Compliance Officer attempts detailed audit access outside the assigned scope or after expiry: denied and logged.

A front-end hidden button is manually invoked through a Server Action or direct request: server authorization still denies the operation.

# 13. TBD Decisions and Approval Checklist

| **ID** | **Decision needed** | **Decision owner** | **Required before** |
| --- | --- | --- | --- |
| SEC-TBD-01 | Exact user/job titles and delegation for Provincial Health / Finance Policy Authority, including separate health and finance domains. | Government / Programme Owner | Before policy-management permissions are implemented. |
| SEC-TBD-02 | Whether additional active Provincial Super Admins may be appointed, and the controlled handover/emergency replacement process. | Government / Programme Owner | Before privileged admin lifecycle is finalized. |
| SEC-TBD-03 | Exact provincial HR authority and who approves inter-hospital staff transfer orders. | Provincial HR authority | Before provincial HR transfer module. |
| SEC-TBD-04 | Exact job titles, credentials and scope for diagnostic/radiology report signing and result verification. | Clinical Governance / Lab and Radiology Leads | Before diagnostic production acceptance. |
| SEC-TBD-05 | MO/TMO authority limits for admission confirmation, prescribing, discharge and clinical overrides. | Clinical Governance | Before clinical workflows are enabled. |
| SEC-TBD-06 | Exact Hospital Admin delegated fee-setting authority and local exception approval process. | Provincial Finance Authority | Before live fee configuration. |
| SEC-TBD-07 | Exact maker-checker limits, approval thresholds and refund/adjustment separation rules. | Finance Authority / Audit | Before live financial posting. |
| SEC-TBD-08 | Patient-visible release policy for lab/radiology results and restricted records. | Clinical Governance / Legal / Patient Rights Authority | Before patient portal release. |
| SEC-TBD-09 | Patient/guardian portal authentication, guardian evidence and allowed child/dependent actions. | Identity/Privacy/Legal owner | Before guardian portal go-live. |
| SEC-TBD-10 | Detailed compliance investigation approval authority, maximum duration, renewal and post-review SLA. | Audit / Legal / Security Authority | Before detailed audit tooling. |
| SEC-TBD-11 | Whether a dedicated Maintenance Technician role catalogue is needed or division-qualified staff deployments suffice. | Works / Maintenance Authority | Before maintenance module role finalization. |
| SEC-TBD-12 | Whether Administration Staff may perform any named configuration action beyond the Hospital Admin delegation. | Hospital Operations / Product Owner | Before Administration Staff implementation. |

## 13.1 Formal review checklist

| **Approval item** | **Required approver** |
| --- | --- |
| Governance roles and authority scope approved | Project Owner / Government Programme Owner |
| Clinical permissions and qualification boundaries approved | Clinical Informatics / Clinical Safety Lead |
| Patient privacy and guardian access approved | Privacy / Legal / Patient Rights Authority |
| Finance maker-checker and fee delegation approved | Provincial Finance / Internal Audit |
| Role codes and permission codes aligned with database schema | Database Architect / Backend Lead |
| Tenant and cross-hospital negative tests defined | Security Lead / QA Lead |
| Hospital and provincial admin assignment workflows approved | Project Owner / Super Admin Governance Owner |
| All TBD decisions assigned to named owner with due gate | Project Manager / Product Owner |

**IMPLEMENTATION GATE  **Do not implement final access checks from a role-name-only if/else table. Approve the role/permission catalogue, generate the shared permission seed/manifest, and test every grant and denial against scope, active deployment, record ownership and care purpose before module development proceeds.

# Appendix A. Canonical Role Codes

| **Canonical role code** | **Display name** | **Scope model** |
| --- | --- | --- |
| PROVINCIAL_SUPER_ADMIN | Provincial Super Admin | PROVINCE |
| DEPUTY_COMMISSIONER | Deputy Commissioner (DC) | PROVINCE |
| PROVINCIAL_MONITOR | Provincial Monitor | PROVINCE |
| HOSPITAL_ADMIN | Hospital Admin | HOSPITAL |
| HOSPITAL_MONITOR | Hospital Monitor | HOSPITAL |
| HOSPITAL_DIRECTOR_MS | Hospital Director / Medical Superintendent | HOSPITAL |
| PROVINCIAL_POLICY_AUTHORITY | Provincial Health / Finance Policy Authority | PROVINCE |
| CONSULTANT_SPECIALIST | Consultant / Specialist | Assigned hospital + assigned specialty / care relationship |
| MEDICAL_OFFICER_TMO | Medical Officer / TMO | Assigned hospital + active deployment + assigned encounter/department |
| NURSE_WARD_ER_OT | Nurse (Ward / ER / OT) | Assigned hospital + assigned ward/ER/OT + care relationship |
| PARAMEDIC | Paramedic | Assigned hospital/ambulance + assigned emergency case |
| PHARMACIST | Pharmacist | Assigned hospital + pharmacy location + assigned dispense |
| LAB_DIAGNOSTIC_PROFESSIONAL | Lab Technician / authorized Diagnostic Professional | Assigned hospital + configured modality/section + qualification |
| REGISTRATION_OFFICER | Registration Officer | Assigned hospital + registration desk |
| MEDICAL_RECORDS_OFFICER | Medical Records Officer | Authorized provincial/hospital records scope |
| BILLING_OFFICER | Billing Officer | Assigned hospital + finance counter/worklist |
| FINANCE_SUPERVISOR | Finance Supervisor | Assigned hospital + delegated finance scope |
| PATIENT_SUPPORT_OFFICER | Patient Support Officer | Assigned hospital + assigned complaint case |
| COMPLIANCE_OFFICER | Compliance Officer | Formally assigned, time-limited investigation scope |
| HOUSEKEEPING_STAFF | Janitorial / Housekeeping Staff | Assigned hospital + assigned ward/theatre/housekeeping task |
| SECURITY_STAFF | Security Staff | Assigned hospital + assigned gate/incident task |
| IT_SUPPORT | IT Support | Assigned hospital/device/application support scope |
| ADMINISTRATION_STAFF | Administration Staff | Assigned hospital + specifically delegated configuration scope |

**PORTAL PRINCIPALS  **PATIENT_PORTAL_USER is a patient portal access context bound to Patient.patientId, not a staff GlobalUser role. GUARDIAN_CONTEXT is derived from a valid PatientGuardianLink and its allowed portal actions; it is not a general staff Role row. Do not seed either as a staff job role.

# Appendix B. Developer / AI Implementation Contract

Read Architecture v1.5, SRS v0.1, the database ERD/data dictionary v0.1, this matrix and the module specification before writing authorization code.

Use exact canonical role codes, permission codes, field names and scope types. Do not invent aliases such as doctorID, hospitalID or patientCNIC.

All permission grants are loaded from one shared catalogue/seed. Do not hard-code role checks independently in each module.

Use shared functions such as requirePermission(permissionCode, scope, resourceContext) or their approved equivalent. Every Server Action, query, worker and webhook must call the same server-side authorization service.

Do not use the presence of a menu item/button, URL segment, client-side role claim or JWT-only role value as authorization proof.

For patient records, use purpose-aware query services and minimum-data DTOs. Cross-hospital history is a read-only projection, never a Prisma tenant bypass.

For sensitive actions include actor, purpose, reason, target, scope, correlationId and approval reference in audit metadata.

Any new permission requires: code, resource, action, description, sensitivity, candidate roles, scope, record relationship, audit requirement, approval owner and positive/negative tests.

Any role change requires impact analysis across menus, Server Actions, query services, background workers, exports, dashboard cards, database RLS and audit.

Do not change this matrix or the shared permission catalogue in one module branch without a reviewed change request and coordinated pull request.

# Reference documents and source sections

| **Source** | **Sections used** |
| --- | --- |
| KP Provincial HMS Final Architecture v1.5 | Chapter 4.2-4.4: provincial/hospital authority, operational role catalogue and assignment model; Chapter 15.1-15.3: dashboard audiences and patient record visibility; Chapter 16.1-16.7: authentication, authorization, cross-hospital access, break-glass, amendments and audit. |
| KP Provincial HMS Software Requirements Specification SRS v0.1 | Section 4.1-4.3: user classes, roles and access scope; IAM-001 through IAM-012: authentication/role administration; CMP-001 through CMP-008: complaint/correction/compliance boundaries; REP-001 through REP-009: patient and dashboard access; AUD-001 through AUD-009: audit requirements. |
| KP Provincial HMS Master Database ERD and Data Dictionary v0.1 | Global identity/access entities: GlobalUser, Role, Permission, RolePermission, UserRoleAssignment, StaffDeployment; care relationship and governance models including EncounterCareTeamMember, PatientGuardianLink and BreakGlassAccess. |

KP-HMS-SEC-001  |  v0.1  |  10 November 2026  |  Page