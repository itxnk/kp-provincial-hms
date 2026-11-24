KP PROVINCIAL HMS  |  MASTER MODULE SPECIFICATIONS

**MASTER MODULE**
**SPECIFICATIONS**

**KP Provincial Hospital Management System**

Module scope • workflows • actors • screens • data ownership • rules • permissions • failure handling • acceptance criteria

**DOCUMENT STATUS  **Version 0.1 — master functional handoff baseline for review. It decomposes the existing architecture and SRS into consistent module specifications. It does not replace the Architecture, SRS, database dictionary, permission matrix or API contracts; it must be reconciled with those source documents during approval.

**Document ID: **KP-HMS-MOD-001

**Version / date: **v0.1 / 10 November 2026

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5

**Requirements baseline: **KP Provincial HMS SRS v0.1

**Database baseline: **Master Database ERD & Data Dictionary v0.1

**Security baseline: **Roles & Permissions Matrix v0.1

**Interface baseline: **API & Module Contracts v0.1

**System type: **Centralized province-wide modular monolith; one application core and one shared PostgreSQL database with hospital tenancy

# Document Control and How to Use This Specification

| **Control** | **Rule** |
| --- | --- |
| Purpose | Provide every developer/AI agent an identical scope, ownership boundary, workflow, data contract, permission boundary and acceptance definition for the assigned module. |
| Module count | 19 bounded software modules. These are software ownership boundaries, not 19 independently deployed services. |
| Department count | Architecture v1.5 lists 41 departmental/service capabilities. These are configured services inside shared modules/workflows, not 41 separate applications. |
| Source priority | Architecture v1.5 and SRS v0.1 are the controlling functional sources. Database/role/API v0.1 documents provide proposed implementation alignment and must be reviewed together. |
| Status marks | [SOURCE] = explicit in approved source; [PROJECT DECISION] = agreed in prior discussion and carried into SRS; [PROPOSED] = specification detail for owner approval; [TBD] = source does not decide. |
| Audience | Project owner, solution architect, module owners, developers, testers, hospital subject-matter experts and AI coding agents. |
| Change control | Any change to scope, shared field, workflow, role, state, API or event requires a change request and coordinated updates to dependent documents/tests. |

## Source hierarchy and reconciliation rules

Architecture v1.5 is the controlling architecture blueprint. Do not import outdated details from Architecture v1.3 or v1.4 where v1.5 has superseded them.

SRS v0.1 is the testable requirement baseline and reflects the agreed project decisions. Requirement IDs shown in each module are traceability links, not replacements for full requirement text.

The Database ERD/Data Dictionary v0.1 controls entity and field names. Use `patientId`, `hospitalId`, `staffDeploymentId`, `encounterId`, `queueTicketId` and the exact documented model names.

Roles & Permissions Matrix v0.1 controls permission boundaries. API & Module Contracts v0.1 proposes command/query/event names; the names are not final until owner approval and shared contract freeze.

The prior discussion is used to carry approved decisions into module descriptions. If any discussion memory and the current SRS/Architecture appear to conflict, stop and record a discrepancy rather than silently changing a requirement.

This document may state recommended behaviour for completeness, but any recommendation not already approved is marked [PROPOSED] or [TBD].

**IMPLEMENTATION GATE  **Do not begin parallel feature coding by interpreting module titles alone. Each developer must receive this module specification plus the four controlling shared documents and the specific module contract/acceptance tests.

# Contents

1. System-wide rules applying to every module

2. Module catalogue and dependency map

3. Standard module specification contract

4. M01 Identity, Authentication, Authorization and Tenancy

5. M02 Hospital Registry, Configuration and Onboarding

6. M03 Patient Identity, Registration and Guardian Access

7. M04 Patient Care, Encounters and Longitudinal Record

8. M05 Emergency Arrival, Triage and Emergency Workflow

9. M06 OPD, Doctor Choice, Scheduling and Capacity

10. M07 Queue and Token Management

11. M08 Laboratory and Pathology

12. M09 Radiology and Imaging

13. M10 IPD, Wards, Beds, Transfers and Discharge

14. M11 OT Scheduling and Surgical Waiting List

15. M12 Pharmacy, Stores, Supply Chain and CSSD

16. M13 HR, Staff Deployment, Attendance and Rostering

17. M14 Works, Assets and Maintenance

18. M15 IT Helpdesk and Module Health

19. M16 Finance, Billing, Fees, Cashier and Payer

20. M17 Complaints, Patient Support, Record Corrections and Compliance

21. M18 Integrations, Outbox and Notifications

22. M19 Audit, Security Monitoring, Dashboards and Reports

23. Department and service capability catalogue (41 services)

24. End-to-end workflow specifications

25. Portal and screen register

26. Shared state, transaction and failure invariants

27. Module build dependency order and parallel work rules

28. Module Definition of Done and hospital go-live gate

29. Open decisions and model/interface gaps

30. SRS traceability and sign-off

Appendix A. Developer/AI handoff template

Appendix B. Canonical naming and prohibited aliases

# 1. System-wide Rules Applying to Every Module

## 1.1 Platform and tenancy constraints

[SOURCE] One centrally operated Next.js application and PostgreSQL database cluster serve all government hospitals; there is one codebase, one migration path and one operating model.

[SOURCE] The application is a modular monolith. RSC reads and Server Actions writes are the first-party interface; `/api` is reserved for external webhook receivers. Domain services are server-only.

[SOURCE] Provincial `/command` scope and hospital `/{hospitalSlug}` workspaces share one application core. The proxy resolves route and coarse access; server guards and tenant-scoped Prisma enforce fine access.

[SOURCE] Every tenant-owned operational row has `hospitalId`; global records such as Patient identity and GlobalUser are province-wide and do not acquire a hospitalId just for convenience.

[SOURCE] Hospital-specific departments, schedules, fees, services, wards, equipment and capacity are configuration data. Do not hard-code hospital names, a fixed hospital count, a standard number of departments or a universal weekday pattern.

[PROJECT DECISION] The initial user-facing delivery is responsive web applications: Patient Portal, Hospital Portal and Provincial Command Centre. Physical kiosks and kiosk-specific offline registration are not in the first implementation scope.

[SOURCE] PostgreSQL is authoritative for identity, encounters, QueueTickets, beds, stock, finance, approvals and operational state. Redis is a rebuildable cache/pub-sub/real-time acceleration layer, not the sole source of truth.

## 1.2 Shared identity, patient and access rules

[PROJECT DECISION] `Patient.patientId` is the permanent internal UUID. CNIC/B-Form is mandatory for normal registration, stored as protected identity data in PatientIdentity, and is never the primary/foreign key or a patient-login secret.

A child may be registered using B-Form; guardian access is a separate, verified, time-bound relationship and does not grant blanket access to all child data.

Emergency treatment is the explicit exception to normal completed registration. An unidentified/unconscious patient receives temporary emergency identity/case linkage and treatment proceeds; receptionist registration and identity reconciliation occur during treatment or after stabilization.

One patient may have multiple hospital encounters. Each Encounter has one owning hospital. Treating clinicians may read relevant prior history across hospitals for a legitimate care purpose; another hospital cannot edit the source hospital encounter.

All actions require active authentication, role + permission, scope, assignment/deployment and record relationship. Deny by default; the UI is not an authorization boundary.

DC and monitor users see aggregate/de-identified operational data only and are read-only. Hospital Admin manages assigned-hospital operations but does not receive automatic patient clinical-chart access. Super Admin manages the platform but has no unrestricted clinical access by default.

## 1.3 Shared development and interface rules

Use the exact canonical names from the database dictionary. Never introduce alternatives such as `patientID`, `hospitalID`, `doctorId`, `doctorDeploymentId`, `visitId`, `tokenId` or module-specific duplicate DTOs.

All writes use the owning domain command service. Server Actions, workers and webhook handlers reuse the same authorization, tenant guard, validation, transaction, audit, idempotency and outbox rules.

A module reads another module’s data through its published query/contract or a formally defined read projection. It does not write another module’s tables directly.

Every event/command/result/error contract is versioned and shared. API & Module Contracts v0.1 operation/event names remain proposed pending approval.

Use synthetic data in development and test. Provider simulations are realistic, internally marked `SIMULATED`, and never described as official NADRA verification, Sehat Card claim approval or real provider response.

A module outage should show a static module-specific maintenance/error page while unrelated healthy modules remain available where dependencies permit. A central application/database outage uses a system-wide static outage page.

# 2. Module Catalogue and Dependency Map

| **ID** | **Software module** | **Primary ownership** | **Key dependencies** |
| --- | --- | --- | --- |
| M01 | Identity, authentication, authorization and tenancy | Global access and trusted scope | All modules |
| M02 | Hospital registry, configuration and onboarding | Global hospital registry + tenant configuration | M01; all tenant modules during onboarding |
| M03 | Patient identity, registration and guardian access | Global patient and identity records | M01, M02; M04/M05 |
| M04 | Patient care, encounters and longitudinal record | Clinical encounter and patient care records | M01-M03; M05-M17 |
| M05 | Emergency arrival, triage and emergency workflow | ER arrival, triage, temporary identity and handover | M01-M04, M07, M08-M10 |
| M06 | OPD, doctor choice, scheduling and capacity | OPD appointments and versioned doctor schedules | M01-M04, M07, M13 |
| M07 | Queue and token management | Durable queue tickets, counters and transitions | M03-M06, M08-M12 |
| M08 | Laboratory and pathology | Lab catalogue, orders, specimens, results | M01, M04, M05, M07, M18 |
| M09 | Radiology and imaging | Imaging orders, resources, studies and reports | M01, M04, M05, M07, M14, M18 |
| M10 | IPD, wards, beds, transfers and discharge | Admission, bed assignment history, discharge | M01, M04, M05, M07, M11, M12, M14, M16 |
| M11 | OT scheduling and surgical waiting list | Surgical request, OT session and resource reservations | M01, M04, M10, M12, M13, M14 |
| M12 | Pharmacy, stores, supply chain and CSSD | Formulary, prescription dispensing, stock ledger, sterile sets | M01, M04, M07, M10, M11, M16 |
| M13 | HR, staff deployment, attendance and rostering | Global staff deployment and hospital rosters | M01, M02; M06, M09-M15 |
| M14 | Works, assets and maintenance | Asset registry, fault tickets, repair and verification | M01, M02, M09-M12, M13 |
| M15 | IT helpdesk and module health | IT support tickets and per-module health state | M01, M02, M18, M19 |
| M16 | Finance, billing, fees, cashier and payer | Fee schedules, ledger, invoice, payment and claim | M01, M04, M08-M12, M18, M19 |
| M17 | Complaints, patient support, record corrections and compliance | Complaint lifecycle and correction routing | M01, M03, M04, M08-M09, M16, M19 |
| M18 | Integrations, outbox and notifications | Provider adapters, webhook receipt, retry/reconciliation | All modules that integrate or notify |
| M19 | Audit, security monitoring, dashboards and reports | Audit, alerts, aggregate reporting and health observability | All modules |

**IMPORTANT DISTINCTION  **The 41 services listed in Architecture v1.5 Appendix F are configuration/capability instances hosted by these software modules. A hospital enables only the services, staff roles, devices and resources it actually operates. Do not create 41 separate codebases or microservices.

# 3. Standard Module Specification Contract

| **Field** | **Required content for every module** |
| --- | --- |
| Module identity | Stable module ID/name; accountable owner; status/version; source requirement IDs. |
| Purpose and outcomes | User/business outcome and how the module supports provincial HMS objectives. |
| Scope and exclusions | Explicit functionality inside the module and functions owned elsewhere/out of initial scope. |
| Actors and authorization | Role codes, permissions, tenant scope, care/task relationships, approvals and prohibited access. |
| Screens and user journeys | Screen list and user actions; patient, staff, hospital and provincial surfaces as applicable. |
| Data ownership | Canonical entities/fields from Database ERD; entity state and record ownership. |
| Commands and queries | Published operations aligned to API contracts. Any new operation is explicitly proposed and change-controlled. |
| Business rules and validation | Preconditions, decisions, capacity, eligibility, required fields, states and overrides. |
| Events and integrations | Published facts/events, consumers, provider ports, idempotency, retries and reconciliation. |
| Failure and degraded behaviour | User response, persisted state, retry/recovery path, maintenance page and unaffected modules. |
| Audit and security | Sensitive reads/writes, approvals, reasons, actor/scope and export protections. |
| Acceptance criteria | Testable positive/negative cases linked to SRS IDs and end-to-end scenarios. |
| Dependencies and handoff | Upstream contracts, module owner and downstream consumers. |
| TBD register | Unresolved policy/data/clinical/legal/partner details with decision owner and implementation gate. |

# M01 — Identity, Authentication, Authorization and Tenancy

**Accountable owner: **Identity & Platform Security Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Provide one trusted identity and authorization foundation for all portals, staff deployments and hospital scopes. |
| In scope | Staff authentication; patient-portal authentication integration; account status; MFA; session freshness/revocation; Role/Permission catalogues; UserRoleAssignment; scope resolution; hospital route-to-tenant resolution; server-side authorization; tenant-scoped data access. |
| Out of scope / boundaries | Clinical patient identity matching (M03); clinical care decisions; hospital operating workflows; unrestricted patient-chart access for admins. |
| Actors | All staff roles; Patient Portal principal; guardian context; service principals; Provincial Super Admin for privileged assignments; Hospital Admin for delegated local staff deployments; identity/security services. |
| Screens / user surfaces | Staff login/MFA/recovery; patient OTP login; account/profile admin; role and permission assignment; staff deployment and transfer administration; active sessions/security events; access denied/session expired views. |
| Canonical data ownership | GlobalUser, UserCredential, Role, Permission, RolePermission, UserRoleAssignment, StaffDeployment, StaffSpecialtyQualification, OneTimeCodeChallenge; AuditEvent and SecurityAlert. |
| Primary workflow | Authenticate actor -> load current account/session version -> resolve requested route and scope -> load current role assignments -> verify active StaffDeployment where required -> check permission and resource relationship -> execute query/command -> audit outcome. Role/scope change triggers session invalidation or fresh policy evaluation. |
| Business rules / validations | MFA required for privileged roles. Patient CNIC/B-Form alone never authenticates. Province scope has no hospitalId; hospital scope must reference one hospital. Current assignment/deployment—not stale JWT role claims—is authoritative. Initial Super Admin one active appointment, controlled handover; Provincial Monitors two initially, Hospital Admin/Monitor one initial per hospital, all admin/monitor counts expandable. |
| Permissions / authorization | iam.account.authenticate; iam.role.assignment.manage; iam.permission.catalogue.manage; tenant.context.resolve; session.revoke; privileged actions require current scope and MFA. [PROPOSED permission identifiers; reconcile with Roles Matrix.]. |
| Commands / queries [PROPOSED] | [PROPOSED] authenticateStaff; verifyPatientOtp; getCurrentPrincipal; getActiveAssignments; assignRole; revokeRoleAssignment; deployStaff; transferStaff; revokeSessions. |
| Events [PROPOSED] | [PROPOSED] user.account.activated; role.assignment.changed; staff.deployment.changed; session.revoked; security.alert.created. |
| Failure / degraded behaviour | Invalid/expired session denies protected access. Unknown hospital slug returns 404. Stale or revoked assignment blocks server-side even if page was previously open. Identity-provider outage does not block emergency patient treatment (M03/M05 provisional path). |
| Acceptance / verification | [SOURCE] IAM-001..012. Verify MFA, scope validation, expandable role assignment, Super Admin delegation, Hospital Admin own-hospital isolation, DC/monitor denial, stale session revocation, and audit metadata. Negative tests against direct Server Action invocation and cross-tenant IDs. |
| Open decisions / owner | [TBD] Government SSO/password policy if later adopted; privileged Super Admin replacement authority; exact district-level role catalogue; patient OTP provider limits and expiry; exact permission code freeze. |
| SRS traceability | IAM-001..012; ORG-006; AUD-005; BR-005..006; NFR-SEC-001..007 |

# M02 — Hospital Registry, Configuration and Onboarding

**Accountable owner: **Hospital Registry / Onboarding Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Add hospitals as configuration data and ensure each facility is independently configured, tested, approved and activated. |
| In scope | Global hospital registry; slug and official codes; district/tier/status; enabled departments and service capabilities; wards, beds, theatres, PACU, lab, imaging, pharmacy, store, assets and local settings; onboarding checklist, test evidence, UAT, training and go-live approvals. |
| Out of scope / boundaries | A separate database/deployment per hospital; creating code forks per hospital; assuming every hospital offers all 41 services; hospital clinical care or payroll. |
| Actors | Provincial Super Admin; Provincial Policy Authority; Hospital Admin; Hospital Director/MS; onboarding lead; technical tester; end-user testers for doctor, nurse, receptionist, diagnostic, pharmacy, finance, HR, works and IT roles. |
| Screens / user surfaces | Global hospital directory; create/edit hospital; facility profile; department/service enablement; resource setup wizard; local config/version view; onboarding checklist; test evidence; UAT sign-off; go-live approval and status timeline. |
| Canonical data ownership | District, Hospital, DepartmentTemplate, HospitalDepartment, HospitalConfigurationVersion, HospitalGoLiveCheck; Ward, Bed, OtTheatre, ImagingResource, Asset and local catalogues where configured. |
| Primary workflow | Create registry record -> set official details and district/tier -> enable only actual services -> configure departments, wards/resources, staff/roles, schedules, queues, fees, stocks and local settings -> run technical tests -> run role-based end-user UAT -> close critical/high defects -> training and operational readiness -> authorized approval -> ACTIVE. |
| Business rules / validations | Any number of hospitals; unique hospitalId and slug. Hospital status follows DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED. Disabled services cannot be booked. Activation blocked until mandatory checklist/evidence and approval complete. Example hospital names in architecture are examples, not hard-coded limits. |
| Permissions / authorization | hospital.registry.create/update; hospital.configuration.manage; hospital.onboarding.manage; hospital.activation.approve. Super Admin global, Hospital Admin own facility, Director/MS local approval under delegation. |
| Commands / queries [PROPOSED] | [PROPOSED] createHospital; updateHospitalProfile; configureDepartment; enableService; publishHospitalConfiguration; createGoLiveCheck; recordTestEvidence; approveHospitalActivation; getHospitalBySlug; getOnboardingStatus. |
| Events [PROPOSED] | [PROPOSED] hospital.created; hospital.department.enabled; hospital.configuration.published; hospital.go_live_check.completed; hospital.activated; hospital.suspended. |
| Failure / degraded behaviour | Incomplete onboarding blocks activation. A failed module or resource test remains visible as FAILED and cannot be marked passed without evidence/authorized waiver. A new hospital must not impair existing tenants. Module-specific health does not automatically deactivate the whole facility unless a critical dependency is unavailable. |
| Acceptance / verification | [SOURCE] ORG-001..008. Add a test hospital using configuration only; ensure no code branch/new DB; disabled service not selectable; checklist retained; end-user tests recorded; activate only after authorized gates. |
| Open decisions / owner | [TBD] First pilot hospital; exact mandatory checklists by facility tier; which go-live approver is authorized; official hospital codes and facility registry; mandatory evidence templates; training completion criteria. |
| SRS traceability | ORG-001..008; REP-006; AUD-005; BR-006; NFR-OPS-001..002 |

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

# M05 — Emergency Arrival, Triage and Emergency Workflow

**Accountable owner: **Emergency Medicine / Clinical Safety Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Ensure a patient receives emergency assessment and treatment immediately, including when unconscious, unidentified or not yet registered. |
| In scope | Emergency arrival; temporary case/identity; acuity triage; ER queue and treatment board; Code Blue/escalation; handover; parallel receptionist registration; identity reconciliation; emergency-triggered OPD interruption signal. |
| Out of scope / boundaries | Routine OPD booking and doctor recommendation (M06); general token primitive (M07); final inpatient bed allocation (M10); identity registry master (M03). |
| Actors | Triage Nurse; Medical Officer/TMO; Consultant; Paramedic; ER staff; Registration Officer; Hospital Admin for operational configuration only. |
| Screens / user surfaces | ER arrival board; unidentified patient intake; triage assessment; acuity queue; emergency patient record; Code Blue/clinical escalation; handover; identity reconciliation status; OPD interruption/status notice. |
| Canonical data ownership | EmergencyCase, Encounter, Patient/PatientIdentity provisional links, QueueTicket/QueueEvent, VitalObservation, AuditEvent; [TBD] dedicated TriageEvent/clinical assessment child records if not already in final schema. |
| Primary workflow | Receive patient -> create emergency case/encounter immediately -> triage using approved acuity set -> route to appropriate queue/clinical team -> start treatment -> receptionist registers in parallel or after stabilization -> reconcile temporary identity when evidence becomes available -> record handover/disposition -> admit/refer/discharge through authorized clinical commands. |
| Business rules / validations | Emergency care is not held for registration, CNIC/B-Form or provider response. Temporary identity remains auditable and linked after reconciliation. Triage and priority are clinical decisions. Emergency may interrupt only affected shared OPD resources; unaffected doctors continue. The discussed 15–20 minutes is configurable reassessment interval, not guaranteed delay cap or automatic resumption. |
| Permissions / authorization | emergency.case.create; emergency.triage.record; emergency.priority.change_with_reason; emergency.handover; emergency.identity.reconcile; clinician-only emergency disposition. Receptionist can register/assist but cannot delay or clinically prioritize treatment. |
| Commands / queries [PROPOSED] | [PROPOSED] arriveEmergencyCase; createTemporaryEmergencyIdentity; recordTriage; escalateEmergency; handoverEmergencyCase; reconcileEmergencyIdentity; signalOPDInterruption; getEmergencyBoard. |
| Events [PROPOSED] | [PROPOSED] emergency.arrived; emergency.triaged; emergency.escalated; emergency.handover.completed; emergency.identity.reconciled; emergency.opd_interruption.started/ended. |
| Failure / degraded behaviour | Identity provider or registration portal outage never blocks treatment. If queue/display is unavailable, clinical staff follow approved local emergency continuity procedure and reconcile system events later; clinical writes are not falsely marked committed. |
| Acceptance / verification | [SOURCE] ER-001..006; BR-001, BR-008; INT-009; NFR-AVL. Verify anonymous/unconscious arrival, immediate treatment, reception in parallel/after treatment, identity reconciliation, acuity ordering and affected OPD interruption with reassessment. |
| Open decisions / owner | [TBD] Clinical triage protocol/acuity scale validation; reassessment interval final policy; local Code Blue escalation; who authorizes triage override; legal process for unknown/unidentified patients. |
| SRS traceability | ER-001..006; PAT-016..018; OPD-008..010; BR-001, BR-008; INT-009; AUD-002, AUD-004 |

# M06 — OPD, Doctor Choice, Scheduling and Capacity

**Accountable owner: **OPD Operations / Hospital Clinical Leadership   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Offer eligible doctor choices, transparent availability and fair workload distribution without hiding a patient’s choice or hard-coding duty patterns. |
| In scope | Hospital/department selection; specialty and doctor qualification catalogue; doctor duty and OPD session configuration; capacity; workload estimation; eligible doctor list; appointment booking/reschedule/cancellation; patient preference and alternative suggestions; local schedule versioning. |
| Out of scope / boundaries | Emergency triage priority (M05); durable QueueTicket state primitive (M07); HR roster solver core (M13); independent clinical diagnosis (M04). |
| Actors | Patient; Registration Officer assisting patient; Consultant/MO; Hospital Admin for local schedule/capacity setup; Hospital Director/MS for delegated approval; Provincial Health Policy Authority for province policy. |
| Screens / user surfaces | Department picker; doctor availability list (name, doctor type/specialty, duty status, estimated wait); workload recommendation; chosen-doctor full/wait/next-duty options; appointment confirmation; schedule editor and version history; schedule impact review. |
| Canonical data ownership | HospitalDepartment, Specialty, StaffDeployment, StaffSpecialtyQualification, DoctorSchedule, DoctorCapacity, OPDAppointment, Queue, QueueTicket, QueueInterruptionPolicy, ScheduleVersion/ScheduleChange where used. |
| Primary workflow | Patient chooses hospital and enabled department -> system finds qualified deployed doctors -> evaluates duty/session/capacity/current workload -> recommends lower normalized workload while showing doctor type and availability -> patient chooses preferred doctor or alternate -> if capacity reached, offer next available duty date or another suitable doctor -> commit appointment and ticket as one defined operation -> notify patient/department. |
| Business rules / validations | Schedules are configuration data, not fixed weekly code. Duty pattern examples are not universal. Non-empty queue alone does not make a doctor unavailable. Capacity uses approved policy and workload snapshot. Patient may keep preferred doctor by choosing wait/next duty; system does not silently substitute. Emergency priority supersedes routine OPD distribution. Schedule changes are versioned, reasoned, approved and impact-checked. |
| Permissions / authorization | opd.availability.read; opd.appointment.create/update/cancel; schedule.local.manage for Hospital Admin; schedule.local.approve for Director/MS or delegated authority; clinical schedule exceptions by authorized policy. |
| Commands / queries [PROPOSED] | [PROPOSED] listEligibleDoctors; getDoctorAvailability; getWorkloadSnapshot; bookOPDAppointment; requestDoctorPreference; rescheduleOPDAppointment; publishDoctorSchedule; setDoctorCapacity; assessScheduleChangeImpact. |
| Events [PROPOSED] | [PROPOSED] opd.appointment.booked/changed/cancelled; doctor.schedule.published; doctor.capacity.changed; opd.doctor.preference.recorded. |
| Failure / degraded behaviour | If doctor schedule/capacity changes between view and booking, revalidate and return conflict with current options; never claim booking succeeded. If notification fails, preserve confirmed appointment and retry notification asynchronously. Emergency interruption affects only selected doctors/resources, not the whole OPD department. |
| Acceptance / verification | [SOURCE] OPD-001..010; IAM-008; BR-007..008. Show doctor name/type/specialty/duty; fair recommendation; patient retains choice; non-empty queue not automatic unavailability; full doctor offers next duty or other doctor; schedule is configurable and change audited. |
| Open decisions / owner | [TBD] Workload normalization weights; capacity and same-day threshold; consultation-duration model; tie-breaks; patient wait estimation; exact approval hierarchy for schedule changes; cancellation/no-show policy. |
| SRS traceability | OPD-001..010; IAM-008; QUE-001..012; BR-007..008; REP-007 |

# M07 — Queue and Token Management

**Accountable owner: **Queue Platform / Hospital Operations   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Replace paper tokens and paper hand-offs with one durable queue primitive shared by ER, OPD, laboratory, radiology, pharmacy and other configured services. |
| In scope | Queue registry/configuration; queue counters; token issue; call/recall/skip/no-show/serve/cancel/reassign/suspend; priority; event history; real-time board; wait metrics; patient status; queue interruption handling. |
| Out of scope / boundaries | Clinical priority decision source (M05/M04); appointment eligibility (M06); pharmacy dispense status (M12); diagnostic result state (M08/M09). |
| Actors | Patient; Registration Officer; assigned queue operator; ER/OPD/diagnostic/pharmacy staff; Hospital Admin config; Monitor/DC aggregate only. |
| Screens / user surfaces | Queue board; call station; patient token/status; waiting/priority filters; no-show/recalled list; queue configuration; queue history/audit; department wait dashboard. |
| Canonical data ownership | Queue, QueueCounter, QueueTicket, QueueEvent, QueueAllocationDecision; OPDAppointment and encounter/order references. |
| Primary workflow | Create/resolve eligible service request -> issue ticket idempotently -> allocate per-queue/day token transactionally -> display status -> operator calls/recalls/serves/skips or records exception -> every transition writes QueueEvent -> close/cancel according to policy -> publish safe real-time status. |
| Business rules / validations | PostgreSQL is token authority. Token uniqueness is per hospital, queue and service date. QueueTicket and QueueCounter increment are atomic. Redis is cache/pub-sub only and rebuildable. Every override/reorder/skip/no-show/cancel requires actor and reason where configured. Queue state and pharmacy dispense state are separate. Recalled no-show handling follows hospital configuration. |
| Permissions / authorization | queue.ticket.read_own; queue.board.read_assigned; queue.ticket.operate; queue.policy.manage; queue.priority.override_with_reason only for authorized clinical role. DC/monitors read aggregate only. |
| Commands / queries [PROPOSED] | [PROPOSED] issueQueueTicket; callNextTicket; recallTicket; markNoShow; serveTicket; suspendTicket; resumeTicket; reassignTicket; cancelQueueTicket; recordPriorityOverride; getQueueBoard; getTicketStatus. |
| Events [PROPOSED] | [PROPOSED] queue.ticket.issued; queue.ticket.called; queue.ticket.state_changed; queue.priority.overridden; queue.ticket.cancelled. |
| Failure / degraded behaviour | Redis outage must not lose ticket/token state; display can fall back to request-time database reads at reduced refresh rate. Replayed command with same idempotency key must not generate another ticket. Counter contention returns retryable result; partial token allocation never appears. |
| Acceptance / verification | [SOURCE] QUE-001..012; BR-009..010; AUD-004. Parallel issue has unique token; duplicate retry has one ticket; transitions are auditable; Redis rebuild works; patient sees own status; dispense is independent. |
| Open decisions / owner | [TBD] Queue priority functions per service; exact token reset/day boundary and local timezone; recall timing; no-show limits; wait estimate algorithm; public-display privacy fields. |
| SRS traceability | QUE-001..012; OPD-001..010; ER-001..006; PHR-001..009; BR-009..010; AUD-004 |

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

# M10 — IPD, Wards, Beds, Transfers and Discharge

**Accountable owner: **Inpatient Operations / Nursing and Admission Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Convert a clinical admission decision into a safe, traceable inpatient episode with conflict-free bed assignment, transfers, discharge and cleaning. |
| In scope | Admission request/confirmation; wards and bed classes; bed availability; atomic allocation; BedAssignment history; transfer; shortage/overflow work item; inpatient care linkage; discharge summary and instructions; bed cleaning/housekeeping handover. |
| Out of scope / boundaries | Clinical decision to admit/discharge itself (M04); OT case scheduling (M11); technical maintenance (M14); payer provider round-trip (M16/M18). |
| Actors | Consultant; authorized MO/TMO; Admission Officer; Bed Manager; Nurse/ward staff; Housekeeping; Hospital Admin for resource configuration; Director/MS for delegated operational approvals. |
| Screens / user surfaces | Admission request/approval; bed availability board/map; ward census; allocate/transfer bed; bed assignment history; bed shortage escalation; inpatient encounter; discharge summary/signature; housekeeping turnover and readiness. |
| Canonical data ownership | Admission, Ward, Bed, BedAssignment, WardTransfer, HousekeepingTask, Encounter, DischargeSummary, Referral, Asset; BillingLedger and PayerClaim references. |
| Primary workflow | Clinician decides and requests admission -> validate required specialty/bed class -> lock/select eligible bed -> commit Admission + BedAssignment + Bed state + Encounter transition atomically -> inpatient treatment continues -> transfer creates a new assignment and closes prior interval -> clinician signs discharge summary -> final medication/instructions/clearance -> release bed to CLEANING -> housekeeping task completed/verified -> bed AVAILABLE only if cleaning and technical holds cleared. |
| Business rules / validations | OPD-to-IPD retains source encounter and creates linked admission. At most one active BedAssignment per bed and per admission. Specialist/neonatal/ICU constraints cannot be silently downgraded. If no suitable bed, record shortage/overflow and escalate. Bed transfer preserves previous history. Payer claim cannot block clinical discharge or bed release. |
| Permissions / authorization | admission.request; admission.confirm (authorized clinician); bed.assignment.manage (authorized bed allocator); ward.transfer; discharge.sign (authorized clinician); housekeeping.task.update. Hospital Admin configures beds but does not make clinical admission decisions. |
| Commands / queries [PROPOSED] | [PROPOSED] requestAdmission; confirmAdmission; findEligibleBeds; allocateBed; transferPatient; releaseBed; createDischargeWorkflow; signDischargeSummary; requestHousekeeping; verifyBedTurnover. |
| Events [PROPOSED] | [PROPOSED] admission.requested; admission.confirmed; bed.assignment.created/released; bed.shortage.created; ward.transfer.completed; discharge.summary.signed; bed.turnover.verified. |
| Failure / degraded behaviour | Bed allocation uses PostgreSQL transaction/row lock such as `FOR UPDATE SKIP LOCKED`; race returns updated availability. No partial admission/bed commit. Technical hold or cleaning state blocks bed availability. Payment/payer outage does not block clinician discharge. |
| Acceptance / verification | [SOURCE] IPD-001..012; BR-011; INT-009. Test OPD-to-IPD preservation, concurrent allocation, no double occupancy, history, safe fallback, transfer, discharge sign, cleaning before availability and payer outage independence. |
| Open decisions / owner | [TBD] Bed classes and fallback policy by facility; ICU/neonatal and isolation eligibility; overflow approval path; admission clerical fields; discharge administrative clearance rules; cleaning verification details. |
| SRS traceability | IPD-001..012; ENC-001..005; OT-001..013; FIN-001..015; BR-011; AUD-002 |

# M11 — OT Scheduling and Surgical Waiting List

**Accountable owner: **OT Governance / Surgery and Anaesthesia Leads   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Provide earliest clinically suitable surgical dates transparently while checking all people, equipment, theatres, recovery and bed constraints. |
| In scope | Surgical request and readiness; clinical urgency; timestamped waiting list; doctor/theatre/OT sessions; duration estimate; resource reservations; cancellation/reoffer; alternative hospital suggestion; overdue alerts; schedule version/change impact/approval and notifications. |
| Out of scope / boundaries | The clinician’s decision that surgery is required (M04); general admission/bed ownership (M10); staff roster algorithm (M13); asset repair (M14). |
| Actors | Consultant/surgeon; OT scheduler/coordinator; Anaesthesia lead; OT nursing; PACU/recovery team; authorized schedule approver (Hospital Director/MS within delegation); provincial policy authority; patient. |
| Screens / user surfaces | Surgical request; readiness assessment; waiting-list board and priority explanation; OT calendar/session editor; resource availability; proposed date/acceptance; cancellation/reoffer; schedule change impact; overdue alert dashboard. |
| Canonical data ownership | SurgicalRequest, SurgicalWaitingListEntry, OtTheatre, OtSession, OtProcedure, ResourceReservation, RecoverySlot, ScheduleVersion, ScheduleChange; Admission, StaffDeployment, Asset, Bed. |
| Primary workflow | Clinician requests surgery with procedure and urgency -> assess readiness and prerequisites -> place timestamped entry -> scheduler calculates earliest suitable slot according to approved clinical priority and waiting-time rules -> validate surgeon, theatre, anaesthesia, nursing, equipment, sterile pack, PACU/recovery and required post-op bed capacity -> reserve all resources in one group -> publish date/notify patient and care team -> handle cancellation by offering slot to next eligible patient -> record all reschedule/override impacts. |
| Business rules / validations | Emergency surgery gets clinical priority; urgent/elective order uses approved policy. No silent changes to priority, wait position, surgeon, date, theatre or planned duration. All overrides require reason, authorized approver and audit. Local schedules are configurable/versioned; 2 OPD days + 2 OT days is an example, not a hard-coded template. Duration estimation may use completed local cases but remains reviewable by clinical team. |
| Permissions / authorization | surgical.request.create; surgical.readiness.assess; surgical.priority.update_with_reason (qualified clinician); ot.session.manage; ot.schedule.approve; ot.resource.reserve; schedule.change.approve. Monitor/DC receive de-identified aggregate only. |
| Commands / queries [PROPOSED] | [PROPOSED] createSurgicalRequest; assessSurgicalReadiness; updateClinicalPriorityWithReason; getEarliestSuitableSlots; publishOtSession; scheduleOtProcedure; reserveOtResources; cancelOtProcedure; offerCancelledSlot; changeScheduleWithImpact. |
| Events [PROPOSED] | [PROPOSED] surgery.request.created; surgery.waitlist.updated; ot.session.published; ot.procedure.scheduled/cancelled; ot.schedule.changed; surgery.overdue.alerted. |
| Failure / degraded behaviour | Any resource conflict prevents group confirmation; no partial reservation. If schedule changes after patient acceptance, system recalculates impact, notifies affected parties and keeps prior version history. If no suitable facility slot exists, show wait/approved alternative hospital; never book an unsafe slot. |
| Acceptance / verification | [SOURCE] OT-001..013; BR-013; REP-007; AUD-005. Test urgency/wait transparency, all-resource reservation, conflict/atomicity, cancelled slot to next eligible, alternative facility, overdue alert, approval/reason/notifications and no silent edits. |
| Open decisions / owner | [TBD] Priority bands/weighting and waiting-time targets; procedure duration initial estimates; anaesthesia/nursing/equipment/sterile-set constraints; PACU/bed class capacity; alternative-hospital referral approval; date-change notice policy. |
| SRS traceability | OT-001..013; IPD-001..012; HR-001..009; BR-013; REP-007; AUD-005 |

# M12 — Pharmacy, Stores, Supply Chain and CSSD

**Accountable owner: **Pharmacy & Therapeutics / Stores / CSSD Leads   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Provide traceable medicines, consumables and sterile-set supply from receipt through movement, dispensing, issue and expiry. |
| In scope | Medicine master/formulary; per-hospital central and sub-pharmacy locations; suppliers; goods receipts; batches/lots/expiry/cost; stock ledger; store indent/issue/transfer; medication order validation; dispense; returns/adjustments/wastage; CSSD soiled collection, cleaning, packing, sterilization, load/indicator, quarantine, issue and expiry. |
| Out of scope / boundaries | Clinical prescription decision (M04); billing price schedule authority (M16); OT reservation logic (M11); asset repair (M14). |
| Actors | Prescriber; Pharmacist; storekeeper; procurement/stores staff; CSSD Technician; qualified verifier; Hospital Admin for local catalogue/location setup; finance for approved financial controls. |
| Screens / user surfaces | Medicine/formulary; pharmacy locations; batch/expiry inventory; goods receipt; supplier; indent and issue; inter-location transfer; prescription queue; dispense station; patient medication check; adjustment/return/wastage; CSSD load/pack/sterilization and quarantine boards. |
| Canonical data ownership | Medicine, FormularyItem, PharmacyLocation, PharmacyStockBatch, StockLedger, StockTransfer, MedicationOrder, MedicationOrderLine, Dispense, DispenseLine, Supplier, StoreIndent, StoreIndentLine, GoodsReceipt, GoodsReceiptLine, SterilizationLoad, SterilePack; Asset and Encounter references. |
| Primary workflow | Receive goods against reference -> verify item/batch/expiry/quantity/cost -> post immutable receipt movement -> transfer stock between locations with out/in acknowledgement -> validate active prescription and patient/allergy/quantity -> lock/decrement eligible batch transactionally -> create dispense and ledger movement -> record return/adjustment/wastage with reason/approval -> CSSD tracks soiled collection through cleaned/packed/sterilized load -> biological indicator determines pass/fail -> failed load quarantines affected packs -> release eligible pack and track issue/expiry. |
| Business rules / validations | Stock is hospital-owned; other hospital stock cannot be mutated. One hospital may have central, ER, OPD, ward and other sub-pharmacies. Use FEFO where appropriate; expired/quarantined stock is not dispensable. StockLedger is append-only. Batch balance is reconciled to ledger. Queue status and Dispense status remain separate. Concurrent dispense cannot overdraw batch stock. CSSD failed cycle quarantines entire affected load; OT needs required sterile packs. |
| Permissions / authorization | pharmacy.formulary.manage; pharmacy.stock.receive/transfer/adjust; pharmacy.dispense; pharmacy.return; stores.indent.manage; goods.receipt.post; cssd.load.record/verify; sterile.pack.release. Restricted adjustment and procurement actions need delegated approval. |
| Commands / queries [PROPOSED] | [PROPOSED] createMedicationOrder (prescriber-owned M04); validatePrescription; dispenseMedication; reverseDispenseWithReason; postStockMovement; transferStock; createStoreIndent; approveIndent; receiveGoods; recordSterilizationLoad; verifySterilizationLoad; releaseSterilePack. |
| Events [PROPOSED] | [PROPOSED] medication.order.signed; pharmacy.dispense.committed; stock.movement.posted; stock.transfer.received; stock.shortage.alerted; sterilization.load.completed/failed; sterile.pack.released. |
| Failure / degraded behaviour | Stock concurrency conflict re-reads eligible batches and returns alternatives. No quantity is reduced without matching ledger event. Provider or payer outage does not block stock record. Failed sterilization cycle quarantines load. Offline/Redis cache must never be used to authorize a dispense. |
| Acceptance / verification | [SOURCE] PHR-001..009; CSSD-001; STR-001; BR-010; AUD-003. Test batch/expiry/FEFO, atomic stock decrement, no negative stock, immutable ledger, transfers, returns/adjustment approval, dispense/queue independence and failed-load quarantine. |
| Open decisions / owner | [TBD] Approved formulary and controlled-medicine policy; UOM and batch tracking by item; receipt cost valuation; procurement thresholds; who authorizes stock adjustment; full CSSD cycle parameters/biological indicator protocol; laundry/linen/waste detail by pilot facility. |
| SRS traceability | PHR-001..009; CSSD-001; STR-001; OT-001..013; BR-010; FIN-001..015; AUD-003 |

# M13 — HR, Staff Deployment, Attendance and Rostering

**Accountable owner: **HR / Workforce Planning Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Maintain one staff identity province-wide, manage hospital deployments and produce equitable, feasible rosters with human approval. |
| In scope | Global staff account reference; dated StaffDeployment; department/job/specialty/qualification assignment; staff transfer; leave; skills/training; attendance events; coverage demand; weekly roster generation; hard constraints; fairness ledger; human review, approval, versioned publication and notifications. |
| Out of scope / boundaries | Full payroll and double-entry accounting (out of initial scope); account authentication engine (M01); clinical schedule approval/OT allocator (M06/M11), although its published availability consumes staff schedules. |
| Actors | Provincial HR authority where appointed; Hospital Admin; Hospital Director/MS or delegate; HR officer; department lead; staff member; roster solver service. |
| Screens / user surfaces | Staff directory/deployment; staff profile; qualifications and expiry; transfer order; leave request/approval; attendance corrections; coverage demand; roster draft; constraint/conflict view; fairness ledger; approval/publish history; personal roster. |
| Canonical data ownership | GlobalUser, StaffDeployment, StaffSpecialtyQualification, StaffTransferOrder, Roster, ShiftAssignment, AttendanceEvent, LeaveRequest, TrainingRecord, CoverageDemand, FairnessLedger. |
| Primary workflow | Create/maintain one GlobalUser -> assign hospital deployment(s) with effective dates -> capture qualifications/leave/training/availability -> define coverage demand and hard rules -> solver generates draft roster and fairness metrics -> supervisors review constraints -> Director/MS/delegate approves -> publish immutable version -> notify staff and provide read access to own roster -> attendance events feed future fairness and planning -> transfers close prior deployment and create next deployment transactionally. |
| Business rules / validations | A staff member has one global identity and may have dated deployments to more than one hospital. Transfer changes deployment, not duplicate account. Solver cannot violate hard constraints; fairness score is visible/explainable; solver never approves its own roster. Published roster is versioned; changes require authority and audit. Attendance corrections are reasoned and approved. |
| Permissions / authorization | staff.deployment.manage; hr.leave.request/decide; attendance.record/correct; roster.generate; roster.review; roster.approve; roster.publish; staff.transfer.request/approve. Staff reads own roster/leave/attendance only. |
| Commands / queries [PROPOSED] | [PROPOSED] deployStaff; requestStaffTransfer; approveStaffTransfer; requestLeave; decideLeave; recordAttendanceEvent; defineCoverageDemand; generateRoster; reviewRoster; approveRoster; publishRoster; getFairnessLedger. |
| Events [PROPOSED] | [PROPOSED] staff.deployment.changed; staff.transfer.completed; leave.requested/decided; roster.generated; roster.approved; roster.published; attendance.event.recorded. |
| Failure / degraded behaviour | Solver failure does not publish a partial roster; preserve prior approved roster. Unfeasible hard constraints produce explicit conflicts for manual resolution, not hidden violations. Transfer/role revocation invalidates stale sessions promptly. Attendance device outage retains approved manual capture/reconciliation path as defined. |
| Acceptance / verification | [SOURCE] HR-001..009; IAM-007..008; BR workforce constraints. Verify no duplicate staff account, effective transfer, qualifications, leave, constraint-based roster, fairness ledger, human approval, publication version and notifications. |
| Open decisions / owner | [TBD] Pilot facility staffing rules, mandatory rests/shift lengths, specialty skills, leave categories, fairness weights, approval hierarchy and inter-hospital transfer authority; attendance device protocols. |
| SRS traceability | HR-001..009; IAM-007..008, IAM-011..012; MNT-001..007; OT-001..013; BR workforce rules; AUD-005 |

# M14 — Works, Assets and Maintenance

**Accountable owner: **Works / Biomedical / Facilities Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Make unsafe or faulty resources visible, route the fault to the responsible division and prevent automatic allocators from using a resource until it is verified safe. |
| In scope | Asset registry and division; fault reporting by authorized hospital staff; ticket classification/priority; automatic division routing; assignment; worklog/parts; maintenance hold; verification; resolve/reopen; SLA monitoring; linkage to beds, theatres, imaging equipment and other resources. |
| Out of scope / boundaries | Housekeeping cleaning/turnover (task belongs to M10/M12); IT/application helpdesk (M15); clinical judgement on patient treatment. |
| Actors | Any authorized hospital staff reporter (including Nurse); Works dispatcher/Supervisor; Biomedical Engineering; Electrical; Plumbing/Medical Gas; HVAC; Civil/Carpentry technician; independent verifier; Hospital Admin for delegation. |
| Screens / user surfaces | Asset registry; report fault; ticket inbox by division/priority; assign technician; worklog; parts used; maintenance hold indicator on resource; verification checklist; overdue/SLA board; ticket history. |
| Canonical data ownership | Asset, MaintenanceTicket, MaintenanceAssignment, RepairWorkLog, RepairVerification; typed resource links to Bed, OtTheatre, ImagingResource and other equipment. |
| Primary workflow | Staff reports fault -> system identifies asset/division and creates ticket -> resource receives maintenance hold in same transaction where the resource is safety-critical -> dispatcher assigns technician -> technician logs diagnosis/work/parts -> submit repair for verification -> authorized independent verifier accepts or returns for rework -> hold cleared only when verification passes and resource’s real operational/cleaning state permits release -> close ticket with complete history. |
| Business rules / validations | Five source divisions: Biomedical Engineering; Electrical; Plumbing/Medical Gas; HVAC; Civil/Carpentry. Priority defaults P1/P2/P3 and SLA targets are configuration/policy, not universal constants unless approved. `maintenanceHold` is independent from operational status. Resolving ticket alone does not make occupied, cleaning or unavailable asset usable. HousekeepingTask is separate from technical maintenance. |
| Permissions / authorization | maintenance.ticket.create for authorized hospital staff; maintenance.ticket.assign/manage for dispatcher; maintenance.worklog.create for assigned technician; maintenance.repair.verify for qualified independent verifier; resource maintenance-hold changes are service-controlled and audited. |
| Commands / queries [PROPOSED] | [PROPOSED] reportAssetFault; assignMaintenanceTicket; startRepair; recordRepairWork; submitRepairForVerification; verifyRepair; reopenTicket; setMaintenanceHold; getMaintenanceBoard. |
| Events [PROPOSED] | [PROPOSED] maintenance.ticket.opened/assigned; maintenance.work.started; maintenance.repair.submitted/verified; asset.maintenance_hold.changed; maintenance.ticket.reopened. |
| Failure / degraded behaviour | If ticketing module is down, static maintenance page and local approved emergency safety procedure apply; no allocator should treat a stale/unverified lock as cleared. Verification failure returns to IN_PROGRESS/REWORK. Worklog/part transaction errors do not mark repair complete. |
| Acceptance / verification | [SOURCE] MNT-001..007; BR-012; AUD-005. Any authorized staff can report; division route correct; ticket/history auditable; lock propagates to bed/OT/imaging allocators; independent verification required where policy says; housekeeping remains separate. |
| Open decisions / owner | [TBD] Asset taxonomy and mapping to all resource types; final P1/P2/P3 SLAs; division-specific qualification and verification rules; parts inventory integration; exact escalation thresholds; site maintenance coverage model. |
| SRS traceability | MNT-001..007; IT-001..003; IPD-001..012; OT-001..013; RAD-001..011; BR-012; AUD-005 |

# M15 — IT Helpdesk and Module Health

**Accountable owner: **Provincial IT Operations / Service Desk Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Support staff technology issues and expose module-level health so one failing module does not unnecessarily disable unrelated hospital workflows. |
| In scope | IT support tickets for login/access/device/network/printer/application issues; local/provincial assignment and escalation; module health state; maintenance notice; dependency health; maintenance/outage routing; restoration evidence. |
| Out of scope / boundaries | Clinical chart access; technical maintenance of hospital equipment managed by Works (M14); database administration by general Hospital Admin; patient clinical operations. |
| Actors | Hospital staff reporter; local IT Support; Provincial IT; Hospital Admin for assigned hospital health view; Super Admin/platform ops; Monitor/DC for aggregate service health only. |
| Screens / user surfaces | Create IT ticket; support board; assignment/escalation; ticket timeline; per-module health board; maintenance message setup; outage notice; restored-service status. |
| Canonical data ownership | ITSupportTicket, ModuleHealthStatus, GlobalUser, Hospital; SecurityAlert and AuditEvent; technical telemetry references. |
| Primary workflow | User reports issue -> classify/priority -> assign local IT or provincial team -> diagnose and update status -> resolve/verify with reporter -> close. For module incident, service health moves HEALTHY/DEGRADED/MAINTENANCE/UNAVAILABLE with timestamps and message -> module routes affected users to static maintenance page while unrelated modules remain available -> restore with health confirmation and audit. |
| Business rules / validations | IT Support has no patient clinical record access. Module-specific outage should not cause system-wide outage page if other modules are healthy. System-wide static outage is used when central app/database/infrastructure is unavailable. Maintenance page must not imply a failed write succeeded. Support ticket content must avoid unnecessary patient data. |
| Permissions / authorization | it.support.ticket.create; it.support.ticket.manage_assigned; module.health.read/manage within assigned technical scope; platform health global for authorized platform ops. No patient.record permission. |
| Commands / queries [PROPOSED] | [PROPOSED] createITSupportTicket; assignITSupportTicket; updateITSupportTicket; escalateITSupportTicket; setModuleMaintenanceState; restoreModuleService; getModuleHealth; getDependencyHealth. |
| Events [PROPOSED] | [PROPOSED] it.ticket.opened/updated/resolved; module.health.changed; module.maintenance.started; module.service.restored. |
| Failure / degraded behaviour | A static module maintenance page does not rely on the failing module’s database path where possible. Shared DB/app failure uses system static page. Ticket submission may fall back to local support contact only if policy provides it; no false success message. |
| Acceptance / verification | [SOURCE] IT-001..003; AUD-009..011; NFR-AVL. Test module-specific failure leaves unrelated modules functioning; system-level outage fallback is static; role scope enforced; no patient chart access; restoration audit. |
| Open decisions / owner | [TBD] IT ticket priority/SLA by site; support escalation contacts; exact static pages/localization; health-check intervals/dependency taxonomy; maintenance authorization and communication approval. |
| SRS traceability | IT-001..003; AUD-009..011; MNT-001..007; IAM-001..012; NFR-AVL-001..007 |

# M16 — Finance, Billing, Fees, Cashier and Payer

**Accountable owner: **Provincial Finance Policy / Hospital Finance Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Record charges, invoices, receipts, payments, fee changes, refunds and reconciliation transparently while keeping finance separate from clinical records. |
| In scope | Province fee catalogue and versioned fee schedule; hospital-level delegated exceptions; effective dates; billable service mapping; billing ledger; invoices and invoice lines; payment channels; receipts; refunds/adjustments; cashier shifts; daily reconciliation; Sehat Card Plus eligibility/preauthorization/claim/status adapter. |
| Out of scope / boundaries | Full payroll and full double-entry government accounting (out of initial scope); clinical decision/discharge; payer network internals; silent update/delete of posted ledger. |
| Actors | Billing Officer; Finance Supervisor; Cashier; Hospital Admin for delegated local fees; Provincial Finance Policy Authority; patient; payer adapter; DC/monitors for aggregate read-only finance metrics. |
| Screens / user surfaces | Fee schedule editor/version history; charge review; invoice; cashier shift open/close; payment and receipt; patient bill/receipt portal; refund/adjustment request/approval; reconciliation board; payer eligibility/claim status; unmatched payment queue. |
| Canonical data ownership | FeeSchedule, FeeScheduleVersion, FeeLine, BillingLedger, Invoice, InvoiceLine, PaymentTransaction, DigitalReceipt, RefundRequest, FinancialAdjustment, CashierShift, DailyReconciliation, PayerClaim; Encounter/Admission and service references. |
| Primary workflow | Billable clinical/diagnostic/pharmacy/service event posts charge using the effective approved fee version -> generate invoice/lines with historical price snapshot -> cashier records payment -> confirmed payment and receipt eligibility commit transactionally -> payer claim (where applicable) is sent asynchronously -> claim response/status reconciled -> refund/adjustment submitted and approved using maker-checker -> close cashier shift -> daily reconciliation compares cash, stock-related sales and payer activity. |
| Business rules / validations | Fees can be increased/decreased with effective-from dates; existing invoices keep old price/version. Provincial fee policy takes precedence over hospital local settings. Local fee changes are allowed only when delegated. Posted ledgers are immutable; corrections use adjustment/reversal with reason. Receipt follows committed payment. Billing Officer sees minimum billing data, not complete clinical chart. Claim processing must not block clinical discharge. |
| Permissions / authorization | billing.invoice.manage; billing.payment.record; receipt.issue; fee.local.manage only if delegated; fee.policy.approve only Provincial Finance Authority; finance.adjustment.request; finance.adjustment.approve with maker-checker; reconciliation.prepare/review; payer.claim.submit/reconcile. |
| Commands / queries [PROPOSED] | [PROPOSED] publishFeeScheduleVersion; postCharge; issueInvoice; recordPayment; issueReceipt; requestRefund; approveRefund; postFinancialAdjustment; open/closeCashierShift; reconcileDaily; submitPayerClaim; reconcilePayerClaim. |
| Events [PROPOSED] | [PROPOSED] fee.schedule.published; billing.charge.posted; invoice.issued; payment.confirmed; receipt.issued; refund.requested/posted; payer.claim.submitted/status_changed; reconciliation.closed. |
| Failure / degraded behaviour | External payer timeout/outage leaves claim PENDING/REQUIRES_REVIEW and triggers retry/reconciliation; clinical discharge continues. Duplicate payment/claim retries are idempotent. Receipt is not issued on an uncommitted/failed payment. Fee schedule overlap or maker-checker conflict blocks posting/approval. |
| Acceptance / verification | [SOURCE] FIN-001..015; BR-014..015; INT-001..010; AUD-003. Verify fee increase/decrease by effective date; historic invoices immutable; receipt/payment transactional; maker-checker, ledger and daily reconciliation; no payroll/full double-entry; payer outage not blocking discharge. |
| Open decisions / owner | [TBD] Actual official fee values and exemption rules; which hospital exceptions are delegated; payment provider contracts; refund thresholds/approvals; cashier variance tolerance; official Sehat Card claim payload/status/settlement codes and reconciliation. |
| SRS traceability | FIN-001..015; PHR-001..009; IPD-001..012; INT-001..010; REP-007..009; AUD-003; BR-014..015 |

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

# M18 — Integrations, Outbox and Notifications

**Accountable owner: **Integration Platform Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Isolate external vendors behind replaceable adapters and guarantee durable, observable processing of outbound requests and inbound callbacks. |
| In scope | Provider configuration; simulated/sandbox/official modes; NADRA/identity; Sehat Card Plus payer; SMS/OTP/push; PACS/DICOM; LIS/RIS; attendance devices where approved; FHIR outbound boundary; OutboxEvent; webhook signature/replay handling; retries/backoff/circuit breaker; dead-letter/reconciliation; notification delivery status. |
| Out of scope / boundaries | Owning patient identity, clinical, finance or imaging business rules; storing PACS images; deciding payer adjudication; internal REST API between HMS modules. |
| Actors | Integration worker/service principal; integration administrator; provider; module owner; authorized reconciliation operator; patient/staff notification recipient. |
| Screens / user surfaces | Provider config/environment; connection/health status; integration attempts; outbox backlog; dead-letter/reconciliation queue; webhook receipt history; notification status; official provider activation checklist. |
| Canonical data ownership | IntegrationProviderConfig, OutboxEvent, WebhookReceipt, IntegrationAttempt, ReconciliationCase, Notification; source module records such as PatientIdentity, PayerClaim, ImagingStudy. |
| Primary workflow | Owning module commits business event + OutboxEvent in one DB transaction -> worker claims pending event -> maps domain payload to provider schema -> calls adapter using provider idempotency where available -> records outcome/attempt/retry -> callback receiver verifies signature/replay/provider event ID -> stores receipt/enqueues processing -> worker calls shared domain command -> reconcile ambiguous/late state -> update source record and notify as allowed. |
| Business rules / validations | Provider interfaces are replaceable. Development providers must simulate success, pending, rejection, timeout, outage and malformed responses and be internally marked SIMULATED. Production enablement requires approved partner specs, credentials, legal/data-sharing authority and conformance testing. External failure degrades integration, never blocks emergency care/discharge/unrelated modules. Outbox atomicity, idempotency, webhook signature and replay protection are mandatory. SMS contains minimum necessary content. FHIR R4 outbound as initial architecture direction; inbound only if later approved. |
| Permissions / authorization | integration.provider.config.manage; integration.attempt.read; integration.reconciliation.manage; integration.dead_letter.retry_approve; webhook receipt processing by service principal. No user role can reveal provider secrets. |
| Commands / queries [PROPOSED] | [PROPOSED] processOutboxEvent; verifyAndReceiveWebhook; submitIdentityVerification; submitPayerClaim; sendNotification; reconcileProviderStatus; retryDeadLetterWithApproval; getIntegrationHealth. Provider-specific adapter methods remain internal. |
| Events [PROPOSED] | [PROPOSED] provider.request.completed; provider.callback.received; integration.reconciliation.opened; notification.delivery.updated; outbox.dead_letter.created. |
| Failure / degraded behaviour | Timeout/retry uses same idempotency key where provider supports it. Ambiguous submission is reconciled before resubmission. Exhausted retries go to dead-letter/manual review; no silent data loss. Invalid/replayed webhook is rejected and audited. Provider outage does not block core clinical workflow or unrelated modules. |
| Acceptance / verification | [SOURCE] INT-001..010; AUD-005. Test all simulation outcomes; official mode gated; outbox crash-after-commit; duplicate worker and webhook; signature/replay rejection; retries/dead-letter; no sensitive SMS content; clinical continuity. |
| Open decisions / owner | [TBD] Official provider schemas, credentials, URLs, algorithms, rate limits, timeouts, callback acknowledgement and SLA; DICOM/FHIR profiles; attendance device protocol/privacy; outbox retention/replay limits and alert thresholds. |
| SRS traceability | INT-001..010; PAT-009..018; FIN-015; RAD-001..011; AUD-005, AUD-008; NFR-AVL-001..007 |

# M19 — Audit, Security Monitoring, Dashboards and Reports

**Accountable owner: **Security / Compliance and Provincial Reporting Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Make access and operational performance measurable while protecting patient confidentiality and ensuring audit history cannot be silently changed. |
| In scope | Append-only audit event capture; sensitive read/write coverage; tamper evidence; security alerts; scoped dashboard read models; report metric catalogue; aggregate/de-identified export; module health aggregation; break-glass retrospective review. |
| Out of scope / boundaries | Executing source module workflows; general user editing/deleting audit events; patient chart access from monitoring dashboard; patient-level views for DC/monitors. |
| Actors | Provincial Super Admin; DC; Provincial Monitor; Hospital Monitor; Hospital Admin; Hospital Director/MS; Compliance Officer under assigned investigation; Security Operations; patient for own record access handled by M03/M04. |
| Screens / user surfaces | Province dashboard; district/hospital aggregate comparison; hospital operations dashboard; role-specific KPI panels; queue/doctor workload; ER/admission/bed/OT; diagnostics turnaround; pharmacy expiry/stock; maintenance/complaints; financial aggregates; audit search; security alerts; break-glass review; module health; export. |
| Canonical data ownership | AuditEvent, SecurityAlert, ModuleHealthStatus, BreakGlassAccess, PatientClinicalSummary projections and reporting aggregates; event source references. |
| Primary workflow | Every sensitive read/write/export/admin or automated operation emits audit metadata -> protected audit storage appends event/hash chain -> detection evaluates unusual access, repeated denial, large export, after-hours privilege, repeated override or suspicious merge -> scoped dashboards compute aggregate metrics from committed events/data -> user sees only permitted scope -> export is de-identified and audited -> compliance investigator gets time-limited detailed audit view if assigned. |
| Business rules / validations | DC and Provincial Monitors: province-wide aggregates, read-only, no patient-identifiable fields. Hospital Monitor: assigned hospital aggregate only. Hospital Admin/Director: assigned hospital operational reports. Super Admin: system/registry/role/health administration, not unrestricted clinical chart. Compliance Officer detailed audit only under assigned, time-limited scope. Export is separate permission; default aggregate/de-identified. All dashboard access/filter/export is audited. |
| Permissions / authorization | report.aggregate.read_province; report.aggregate.read_hospital; report.export_deidentified; audit.event.read_system; audit.investigation.read_assigned; security.alert.manage_assigned; breakglass.review; module.health.read. |
| Commands / queries [PROPOSED] | [PROPOSED] recordAuditEvent; raiseSecurityAlert; getScopedOperationalReport; getAggregateProvinceReport; getAggregateHospitalReport; exportDeidentifiedReport; openInvestigation; reviewBreakGlass; getModuleHealth. |
| Events [PROPOSED] | [PROPOSED] audit.event.recorded; security.alert.created; breakglass.reviewed; report.exported; module.health.changed. |
| Failure / degraded behaviour | Audit write failure for a sensitive operation must be handled according to fail-closed/high-risk policy; do not silently proceed without required audit evidence. Stale dashboard projection shows watermark/time. Aggregation/export jobs retry without exposing patient-level fields. |
| Acceptance / verification | [SOURCE] REP-001..009; AUD-001..011; IAM-009..010; BR-005. Test role-specific dashboard scope, no patient identifiers for DC/monitors, audit reads/writes, protected append-only log, anomaly alerts, de-identified exports and module outage health. |
| Open decisions / owner | [TBD] Metric definitions/denominators and refresh SLAs; lawful retention schedule; tamper-evidence/immutable archive implementation; alert thresholds; investigation approval/time limit; which export roles may export which report families. |
| SRS traceability | REP-001..009; AUD-001..011; IAM-009..010; BR-005; NFR-SEC-001..007; NFR-AVL-001..007 |

# 23. Department and Service Capability Catalogue — 41 Configurable Services

The following registry is the capability catalogue stated in Architecture v1.5 Appendix F. Each hospital selects the services it actually operates. The service catalogue drives department enablement, doctor/staff deployment, schedules, queues, order catalogues, rooms/equipment, pharmacy/store resources, billing codes and onboarding tests. It does not imply that every hospital offers every capability.

| **Service family** | **Configured capabilities** |
| --- | --- |
| Medical and allied specialties (11) | Cardiology; Pulmonology; Gastroenterology/Hepatology; Nephrology; Neurology; Paediatrics/Neonatology; General Medicine; Endocrinology/Diabetology; Dermatology; Psychiatry; Medical Oncology. |
| Surgical and allied specialties (12) | General Surgery; Orthopaedics; Obstetrics/Gynaecology; Neurosurgery; Urology; ENT; Ophthalmology; Anaesthesia & Critical Care; Cardiac Surgery; Plastic & Reconstructive Surgery; Paediatric Surgery; Dental & Maxillofacial. |
| Diagnostics and therapeutic support (7) | Pathology & Laboratory Medicine; Radiology & Imaging; Blood Bank & Transfusion; Dialysis Unit; Endoscopy Suite; Physiotherapy & Rehabilitation; Central Sterile Services Department (CSSD). |
| Non-clinical and hospital operations (11) | Stores & Supply Chain; Dietary & Clinical Nutrition; Quality Assurance & Infection Control; Mortuary; Ambulance & Patient Transport; Laundry & Housekeeping; Security & Access Control; EPI/Immunisation; Medical Records & Medico-Legal; HIMS/IT Support; Finance & Accounts. |

## 23.1 Service enablement contract

A service is enabled only after the hospital confirms it exists and assigns its required departments, staff deployments, qualifications, operating hours, schedules, queues, rooms/equipment and cost policy as applicable.

A disabled service must not appear in patient selection, doctor availability, appointment booking, clinical order catalogues, queue registration or billable options for that hospital.

A service may use shared software workflows. Example: Pathology uses M08 + M07 + M04; Radiology uses M09 + M07 + M04; EPI uses Patient/Encounter/Immunization capabilities; the implementation must not fork code per specialty.

Every enabled service is tested through representative end-user roles and a complete workflow at that hospital before activation.

The capability list is not a promise of identical service availability at every facility. Tertiary/DHQ/THQ configuration is evidence-based and approved per facility.

# 24. End-to-End Workflow Specifications

| **Workflow** | **Module hand-offs** | **Invariant / acceptance** |
| --- | --- | --- |
| UC-01 Normal registration and OPD | M03 creates/resolves Patient using mandatory CNIC/B-Form and permanent patientId -> M04/M06 opens an OPD Encounter and obtains enabled department -> M06 returns qualified doctors, type/specialty, duty, wait/capacity and balanced recommendation -> patient selects doctor or chooses alternate/next duty -> M07 issues durable ticket -> clinician documents consultation in M04. | No duplicate patientId; no parchi; patient choice preserved; token unique/idempotent; all encounters hospital-scoped. |
| UC-02 Unconscious/unidentified emergency | M05 creates EmergencyCase/Encounter and temporary identity -> immediate triage/treatment -> receptionist may register in parallel/after stabilization through M03 -> identity evidence later resolves to patientId without losing encounter or audit events. | Treatment cannot wait for registration/CNIC/verification provider; temporary identity clearly flagged; later merge/reconciliation protected. |
| UC-03 Cross-hospital repeat visit | M03 finds same patientId -> M04 creates a new Encounter at Hospital B -> authorized clinician reads relevant prior history projection from Hospital A under care purpose -> source encounter remains read-only to Hospital B. | No duplicate patient; no cross-tenant operational data; no modification to the originating hospital encounter. |
| UC-04 OPD to IPD conversion | Clinician uses M04 to decide/request admission -> M10 confirms admission and allocates bed -> source OPD encounter is retained and linked to inpatient episode -> nurse uses ward board. | One active assignment; no double booking; original OPD encounter retained; audit records admission decision and allocation. |
| UC-05 Laboratory order to result | Clinician creates order in M04 -> M08 worklist and M07 queue -> specimen barcode/collection/receipt -> test processing -> qualified verification -> release and notification -> patient sees released report. | Order authority and direct-access allowlist; specimen lifecycle; critical alert; correction history; no patient access before release. |
| UC-06 Imaging order to report | Clinician order -> M09 evaluates modality/procedure, priority and machine -> X-ray worklist or scheduled modality slot -> study and PACS reference -> signed/released report -> critical alert if applicable. | Maintenance hold blocks machine; no PACS binary storage; direct access only approved; report amendment preserves prior version. |
| UC-07 Emergency interrupts OPD | M05 emits interruption for affected shared doctor/resource -> M06/M07 update only affected queue/availability and patient wait information -> after configurable 15–20 minute reassessment interval clinician/manager determines whether routine OPD resumes. | 15–20 minute interval is reassessment trigger, not guaranteed maximum delay or automatic resumption; unaffected doctors continue. |
| UC-08 Elective OT waitlist | Consultant creates surgical request in M11 -> clinical priority/readiness applied -> timestamped waitlist -> scheduler checks all required resources -> earliest suitable slot published -> cancellation offered to next eligible case. | No silent priority/date/surgeon change; all reservations atomic; reason, approver, impact, notification and audit retained. |
| UC-09 Pharmacy dispense | Clinician signs medication order in M04 -> M07 pharmacy queue -> pharmacist validates order/patient/allergies/quantity -> M12 dispenses from eligible batch -> stock ledger posts in same transaction. | No negative stock; expired/quarantined batch blocked; idempotent dispense; queue state is separate from dispense state. |
| UC-10 Fee increase/decrease | Authorized finance policy/Hospital Admin creates future-effective fee version in M16 -> required approval -> new bill uses version active at transaction time -> previous invoices retain price snapshot. | No retroactive rewrite; local fee exceptions bounded by province policy; old bills stable. |
| UC-11 Patient billing complaint | Patient submits complaint in M17 -> routed to Billing Officer -> financial discrepancy investigated in M16 -> refund/adjustment request reviewed by Finance Supervisor -> patient receives status. | Support role sees minimum data; maker-checker; no silent ledger edit; complaint and finance events linked/audited. |
| UC-12 Maintenance fault | Nurse/any authorized staff creates fault via M14 -> ticket routed to correct division -> asset maintenance hold applied -> technician worklog -> independent verification -> only then release if physical state allows. | Bed/theatre/machine cannot be auto-allocated during hold; resolving ticket does not bypass cleaning or current operational status. |
| UC-13 New hospital onboarding | M02 creates registry row -> selects actual 41-catalogue capabilities -> configures departments, resources, users, roles, schedules, fees, queues and stock -> tester and role-based end users run all enabled-module tests -> training and approval -> ACTIVE. | No code branch/DB; each hospital individually tested; defects closed; activation gate enforced. |
| UC-14 Module outage | M15/M19 records a module-specific unavailable state -> user sees static maintenance page for affected module -> unrelated modules continue where dependencies permit -> restore health and reconcile affected async tasks. | No false success for uncommitted action; system-wide page only if core infrastructure is down. |
| UC-15 External provider outage | M18 adapter times out/unavailable -> OutboxEvent and pending/reconciliation state retained -> clinical workflow/discharge continues -> worker retries/reconciles after service recovers. | Never label simulated as official; no duplicate claim/payment/notification; idempotent retries and visible pending status. |

# 25. Portal and Screen Register

| **Portal** | **Screen/workspace families** | **Access rule** |
| --- | --- | --- |
| Patient Portal | Registration/profile/identity status; department/doctor booking; own queue/token; own appointments; released prescriptions/reports/discharge summaries; bills/receipts; complaint submission/status; guardian-approved child functions. | Own patientId only; guardian link restricted; released records only; OTP/verified phone or approved secure login; CNIC/B-Form not password. |
| Hospital Portal | Registration desk; ER; OPD; queue stations; clinical encounter; lab/radiology; IPD/ward/bed; OT; pharmacy/stores/CSSD; HR/roster; maintenance/IT; finance; complaints; hospital admin settings; operational reports. | Menu and actions depend on role, active deployment, specialty/qualification, task/care relationship and assigned hospital. Tenant context is server-resolved. |
| Provincial Command Centre | Hospital registry/onboarding; Super Admin role/user control; province-wide aggregate dashboards; DC and monitor views; policy-authority surfaces; provincial HR/transfer view where delegated; platform health. | Only provincial roles; aggregate/read-only for DC/monitors; Super Admin technical administration does not imply clinical-record access. Policy approval remains with designated government authority. |

# 26. Shared State, Transaction and Failure Invariants

| **Object** | **Representative states** | **Invariant** | **Owner** |
| --- | --- | --- | --- |
| Identity | PENDING, VERIFIED, FAILED, UNAVAILABLE, SIMULATED, UNVERIFIED_EMERGENCY | Normal registration requires approved identity path; emergency exception explicitly marked and reconciled. SIMULATED never shown as official. | M03/M05 |
| Encounter | OPEN, IN_PROGRESS, ADMITTED, REFERRED, DISPOSITIONED, CLOSED | Origin hospital owns encounter; retain OPD/ER source when admission created. | M04/M05/M10 |
| QueueTicket | WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED, CLOSED | Every transition audited in QueueEvent; PostgreSQL authoritative; token idempotent/unique. | M07 |
| Specimen | ORDERED, COLLECTED, RECEIVED, IN_PROCESS, REJECTED, RECOLLECTION_REQUIRED, COMPLETED, CANCELLED | Barcode-linked custody and reason for rejection/recollection. | M08 |
| ImagingOrder/Study | ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED, REPORT_PENDING, REPORTED, RELEASED, CANCELLED | PACS link/status reconciled; report sign/release separate. | M09 |
| Admission/BedAssignment | REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED, TRANSFERRED, DISCHARGED, CANCELLED; assignment ACTIVE/RELEASED/CANCELLED | At most one active assignment per bed/admission; history retained. | M10 |
| OT reservation | HELD, CONFIRMED, RELEASED, CANCELLED | All required resources within one reservation group; no partial success. | M11 |
| Maintenance | OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS, RESOLVED_PENDING_VERIFICATION, VERIFIED, CLOSED, REOPENED | Maintenance hold distinct from asset operational state; verification before release. | M14 |
| Payment/Refund | PENDING, CONFIRMED, FAILED, REVERSED; refund request separate from posting | Receipt only from committed/confirmed payment; maker-checker and immutable ledger. | M16 |
| Outbox | PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED, DEAD_LETTER, REQUIRES_REVIEW | At-least-once; idempotent consumer; atomic commit with business event. | M18 |
| Module health | HEALTHY, DEGRADED, MAINTENANCE, UNAVAILABLE | Module-specific static page; system-wide outage page for central platform failure. | M15/M19 |

## 26.1 Required atomic transactions

QueueTicket creation + QueueCounter increment + idempotency result.

Admission + BedAssignment + Bed operational state + Encounter transition.

OT procedure + every required ResourceReservation in one reservation group.

Dispense + DispenseLine + StockLedger movements.

Payment + PaymentTransaction + financial ledger posting + receipt eligibility.

Source business change + OutboxEvent row in the same PostgreSQL transaction.

Staff transfer closing/opening dated deployments and updating effective assignment state transactionally.

## 26.2 Degraded-operation principles

Provider failure degrades an integration, not core clinical flow. Identity verification may remain pending; payer claim submission/reconciliation is asynchronous; notifications retry.

A module failure displays a static maintenance page only for that module. Healthy modules continue when dependencies permit. The central static outage page is reserved for central app/database/infrastructure failure.

No physical/offline clinical write mode is included in the initial web release. For local emergency continuity, apply approved hospital downtime procedures and controlled later reconciliation; do not fabricate successful writes.

Redis/cache loss cannot lose patient identity, encounters, tokens, beds, stock, billing, audit or workflow state; rebuild from PostgreSQL.

# 27. Module Build Dependency Order and Parallel Work Rules

| **Build wave** | **Modules** | **Why this order / exit condition** |
| --- | --- | --- |
| Wave 0 — Shared foundation | M01 Identity/access/tenancy; shared contracts and Prisma migration baseline. | Freeze global/tenant identity, scope, session, permission, command/error types and migration process before feature branches. |
| Wave 1 — Hospital and patient foundations | M02 Hospital registry/onboarding; M03 Patient identity/registration; M18 provider adapter skeleton; M19 audit primitives. | Need hospitals, departments, user scope, patientId, identity states, outbox and audit before clinical workflows. Providers can be simulated. |
| Wave 2 — Encounter and front-door operations | M04 Patient care/encounters; M05 ER; M06 OPD/scheduling; M07 queue/token. | Common encounter, patient, schedule and durable queue contracts; integrate emergency interruption and OPD patient choice. |
| Wave 3 — Diagnostics and inpatient core | M08 Lab; M09 Radiology; M10 IPD/beds/discharge. | Build from Encounter/Queue; test result release, PACS reference and transactional bed assignment. |
| Wave 4 — Advanced hospital operations | M11 OT/surgery; M12 Pharmacy/stores/CSSD; M13 HR/rostering; M14 Works/maintenance; M15 IT helpdesk. | These modules consume staff, resource, stock, bed, schedule and maintenance contracts; use published foundations rather than local copies. |
| Wave 5 — Finance, complaint and province reporting completion | M16 Finance/payer; M17 Complaints/corrections/compliance; complete M18 integrations; complete M19 dashboards/reports. | Billable events and payer adapter depend on operational sources; complaints depend on owner workflows; dashboards depend on stable audited data. |
| Wave 6 — Hospital-specific activation | Configured modules for each hospital, independently tested and approved. | The codebase is shared; each hospital has its own service configuration, test evidence, UAT, training and go-live approval. |

## 27.1 Parallel development rules

Parallel developers can work on different module-owned folders only after shared names, entity ownership, request/response types, enums, permission codes and events are agreed and committed.

One module owner is the single authority for each entity and write path. Other developers consume that owner’s command/query contract and do not create a competing schema or write method.

Changes to `prisma/schema.prisma`, `contracts/`, shared enums, authorization helpers and migrations require a named integrator/technical lead; two branches must not independently redefine them.

When an upstream module is not ready, downstream developers use contract fixtures and mock implementations generated from the shared schema. They do not invent local DTOs or placeholder fields with alternate names.

Merge migrations in dependency order, regenerate Prisma client/types after schema merges, and run migration-from-empty and migration-upgrade tests before accepting dependent feature branches.

Every cross-module dependency is documented in the module card and tested at module-contract and end-to-end levels; no hidden import of another module’s private Prisma model or internal service.

Each AI coding agent receives the same architecture, SRS, data dictionary, permission matrix, API contracts, this module specification and its assigned module brief. Human review is mandatory.

# 28. Module Definition of Done and Hospital Go-Live Gate

## 28.1 Module Definition of Done

Scope and exclusions match the approved module specification; all related SRS requirements map to implementation and tests.

All user journeys/screens reflect role and scope; authorization is enforced in server-side domain commands and queries, not only in UI.

Canonical DB entities and fields are used; migration is reviewed; tenant-owned data enforces hospitalId and safe parent foreign keys.

Published command/query/event contracts are implemented from the shared package; no local aliases or duplicate DTOs.

State transitions, business validations, idempotency, concurrency and transaction invariants are covered by automated tests.

Audit reads/writes, reason/approval metadata, exports and worker/webhook actions are captured where specified.

Success, validation, permission denial, cross-tenant denial, stale state, duplicate retry, provider outage, dependency outage and recovery cases are tested as applicable.

Synthetic seed data is realistic and internally marked synthetic; no real patient data, CNIC/B-Form or production credentials appear in repository fixtures.

User-facing errors are safe and clear; module maintenance page is functional; unrelated modules are not unnecessarily blocked.

Module screens, API/command contracts, test evidence, deployment note and runbook are updated in the same reviewed PR.

## 28.2 New-hospital activation checklist

| **Gate** | **Evidence / completion requirement** |
| --- | --- |
| Facility identity | Official name, tier, district, slug, registry status and authorized owner are validated. |
| Departments/services | Only actual facility capabilities enabled from the 41-service catalogue; local service codes and work hours configured. |
| Staff and permissions | Hospital Admin/Monitor, clinical/operational staff, active deployments, departments, qualifications and role scope confirmed. |
| Resources | Wards, beds, theatres, PACU, imaging devices, lab sections, pharmacies, stores, CSSD, assets and IT support configured as applicable. |
| Schedules and queues | Doctor OPD/OT duty, capacity, queue definitions, token rules, emergency interruption and local calendar/timezone configured. |
| Finance and payer | Local fee schedule/version and delegated exceptions approved; payer/simulated provider environment correctly configured. |
| Technical validation | Tenant isolation, migrations, backups/recovery, provider adapter states, module health, audit and performance tests pass. |
| Role-based end-user test | Receptionist, patient, doctor, nurse, diagnostic, pharmacist, finance, HR, works and IT roles test every enabled workflow. |
| Defect and training gate | Critical/high defects closed; medium defects have approved remediation plan; staff training and local support contact are ready. |
| Formal approval | Hospital Director/MS and authorized provincial/government authority provide required approval; Hospital.status becomes ACTIVE only through approved command. |

**NO PARTIAL GO-LIVE BY ASSUMPTION  **A new hospital is not “ready” because the portal loads. Every enabled service and role is tested from its actual end-user viewpoint. A module or service that is not configured/tested remains disabled and unavailable to patients.

# 29. Open Decisions and Data/API Model Gaps

The following items surfaced when the Architecture, SRS, Database Dictionary, Role Matrix and API Contract were reconciled. They are explicit design-review items, not permission for developers to guess.

| **ID** | **Gap** | **Source reconciliation / decision required** | **Owner** | **Gate** |
| --- | --- | --- | --- | --- |
| MOD-TBD-01 | Patient key discrepancy | Architecture v1.5 §3.3 schema excerpt models CNIC as Patient primary key. Approved project decision, SRS PAT-001..005 and Data Dictionary v0.1 establish UUID patientId and separate PatientIdentity for CNIC/B-Form. | Data Architect / Product Owner | Use patientId UUID; mark older excerpt superseded in architecture/schema baseline before Prisma freeze. |
| MOD-TBD-02 | Queue counter authority discrepancy | Architecture v1.5 §4.1 examples mention Redis token counter. SRS BR-009 and DB dictionary state PostgreSQL is authoritative; Redis is cache/pub-sub. | Data Architect / Backend Lead | Use atomic PostgreSQL QueueCounter/QueueTicket transaction; update architecture implementation note if necessary. |
| MOD-TBD-03 | Patient authentication and CNIC handling | Confirm identity normalization, B-Form rules, official verification, guardian evidence and patient OTP/login security. | Identity / Privacy / Legal owner | Before final registration and Patient Portal acceptance. |
| MOD-TBD-04 | Emergency clinical policy | Finalize triage taxonomy, reassessment interval, Code Blue workflow, temporary identity reconciliation and clinical override permissions. | Clinical Safety Board | Before ER production acceptance. |
| MOD-TBD-05 | Doctor workload and OPD capacity | Define normalized workload calculation, consultation duration, same-day cap, wait estimates, tie-breaks, no-show/cancel policy. | Hospital Clinical Leadership | Before OPD pilot acceptance. |
| MOD-TBD-06 | Detailed clinical record model | Finalize note templates, diagnosis terminology, allergy/vitals data, encounter correction and patient-visible release profile. | Clinical Informatics Lead | Before M04 schema freeze. |
| MOD-TBD-07 | Specimen chain of custody | Confirm whether SpecimenEvent/transfer/aliquot/recollection history requires explicit event entities beyond current Specimen + LabWorklistItem model. | Pathology Lead / Data Architect | Before M08 acceptance. |
| MOD-TBD-08 | CSSD and support services completeness | Confirm whether soiled collection, cleaning/packing, waste/linen/biohazard/sharps manifests, sterile pack use and load quarantine require more entities/workflows than current DB dictionary. | CSSD / Infection Control / Data Architect | Before M12 module freeze. |
| MOD-TBD-09 | OT clinical/resource policy | Approve priority bands, duration estimate rules, anaesthesia/nursing/sterile equipment requirements, PACU and post-op bed fallback. | OT Governance / Anaesthesia / Surgery | Before M11 production use. |
| MOD-TBD-10 | HR deployment and roster policy | Set exact hard constraints, leave types, fairness weights, attendance evidence, inter-hospital transfer approver and qualification expiry rules. | Provincial HR / Hospital Director/MS | Before M13 acceptance. |
| MOD-TBD-11 | Maintenance SLAs and role catalogue | Set P1/P2/P3 SLAs and division-specific technician/verifier roles, plus asset/bed/theatre/imaging resource mappings. | Works / Biomedical / Facilities Authority | Before M14 production acceptance. |
| MOD-TBD-12 | Finance delegated authority | Approve fee values, local hospital exception limits, exemptions, refunds/adjustment thresholds, maker-checker and variance tolerance. | Provincial Finance Authority / Audit | Before M16 live financial posting. |
| MOD-TBD-13 | Integration partner contracts | Official NADRA, Sehat Card Plus, SMS/OTP, PACS, LIS/RIS and device API schemas, credentials, legal approvals, error codes, callbacks and conformance suites. | Government/Provider Integration Owners | Before enabling official production adapters. |
| MOD-TBD-14 | Reporting metric catalogue | Define each KPI numerator/denominator, inclusions/exclusions, date window, facility comparison rules, freshness/watermark and patient de-identification. | Programme Analytics / Clinical and Finance Leads | Before provincial dashboard sign-off. |
| MOD-TBD-15 | Audit retention and break-glass | Approve legal record/audit retention, archive immutability, investigation authority, break-glass expiry and retrospective review SLA. | Legal / Records / Security Authority | Before production data and privileged access. |
| MOD-TBD-16 | Hospital onboarding tiers and acceptance | Define mandatory capabilities/test scripts by tertiary/DHQ/THQ tier and who signs technical/UAT/go-live evidence. | Programme Owner / QA / Hospital Directors | Before pilot and each hospital wave. |
| MOD-TBD-17 | API contract freeze | Operation names, input/output DTOs, events and permissions in API & Module Contracts v0.1 are proposed, not final. | Technical Lead / Module Owners | Before independent module branches begin. |

# 30. SRS Traceability and Approval

| **Module** | **SRS requirement groups** |
| --- | --- |
| M01 Identity/access | IAM-001..012; ORG-006; AUD-005; BR-005..006 |
| M02 Hospital configuration | ORG-001..008; REP-006; AUD-005 |
| M03 Patient identity | PAT-001..018; IAM-003; CMP-004, CMP-007; BR-001..004; AUD-001 |
| M04 Encounter/clinical record | ENC-001..005; PAT-012..018; REP-001..002; CMP-005; AUD-002 |
| M05 ER/emergency | ER-001..006; PAT-016..018; OPD interruption requirements; BR-001, BR-008 |
| M06 OPD/doctor selection | OPD-001..010; IAM-008; BR-007..008; REP-007 |
| M07 Queue/token | QUE-001..012; BR-009..010; AUD-004 |
| M08 Laboratory | LAB-001..015; INT-001..010; CMP-005; AUD-002 |
| M09 Radiology | RAD-001..011; INT-001..010; AUD-002 |
| M10 IPD/beds/discharge | IPD-001..012; ENC-001..005; BR-011; INT-009; AUD-002 |
| M11 OT/surgery | OT-001..013; IPD-001..012; BR-013; REP-007; AUD-005 |
| M12 Pharmacy/stores/CSSD | PHR-001..009; CSSD-001; STR-001; BR-010; AUD-003 |
| M13 HR/roster | HR-001..009; IAM-007..008; AUD-005 |
| M14 Works/maintenance | MNT-001..007; BR-012; AUD-005 |
| M15 IT helpdesk/health | IT-001..003; AUD-009..011; NFR-AVL-001..007 |
| M16 Finance/payer | FIN-001..015; BR-014..015; INT-001..010; AUD-003 |
| M17 Complaints/corrections | CMP-001..008; PAT; FIN; LAB; RAD; AUD-001..008 |
| M18 Integrations/outbox | INT-001..010; PAT-009..018; FIN; RAD; AUD-005; NFR-AVL |
| M19 Audit/reports | REP-001..009; AUD-001..011; IAM-009..010; BR-005; NFR-SEC/NFR-AVL |

## 30.1 Approval checklist

| **Approval item** | **Approver / owner** | **Status** |
| --- | --- | --- |
| Architecture and module boundaries approved | Project Owner / Solution Architect | Pending |
| Clinical workflows, authority and qualification rules approved | Clinical Informatics / Clinical Safety Lead | Pending |
| Data ownership and source discrepancy resolution approved | Database Architect / Technical Lead | Pending |
| Role, privacy and scope boundaries approved | Security Lead / Product Owner | Pending |
| API commands, queries, events and DTO freeze approved | Backend Lead / Module Owners | Pending |
| Hospital configuration and service catalogue approved | Hospital Operations / Programme Owner | Pending |
| Finance, HR and maintenance policies approved | Relevant Provincial and Hospital Authorities | Pending |
| Provider integration TBDs assigned to official counterparts | Integration Lead / Government Providers | Pending |
| Test scripts, acceptance criteria and go-live gates approved | QA Lead / Hospital End-user Representatives | Pending |

**SIGN-OFF STATUS  **This is a structured v0.1 handoff baseline, not a claim that unresolved clinical, legal, government or provider policy has been approved. Module owners may begin contract-test fixtures and isolated foundations, but affected production workflows remain gated by the corresponding TBDs.

# Appendix A. Developer / AI Module Handoff Template

MODULE ASSIGNMENT
Module ID / name:
Assigned developer / AI agent:
Module owner / reviewer:
Approved source version:

READ FIRST
1. Architecture v1.5
2. SRS v0.1
3. Master Database ERD & Data Dictionary v0.1
4. Roles & Permissions Matrix v0.1
5. API & Module Contracts v0.1
6. Master Module Specifications v0.1

IMPLEMENT ONLY
- Module purpose, scope and exclusions in this module card.
- Published canonical entities, fields, role codes, permission codes and contracts.
- Approved workflow/state/validation rules and acceptance criteria.

DO NOT
- Rename shared fields or create alias fields/DTOs.
- Create duplicate database models or a second source of truth.
- Write another module's tables directly.
- Trust browser-supplied hospitalId, actorUserId or role claims.
- Mark a simulated provider response as official.
- Silently change clinical, financial, queue, identity or audit history.
- Implement a TBD as guessed behaviour.

DELIVER WITH EVERY PR
- Implementation and migration (if approved/required).
- Updated shared contract only through coordinated review.
- Unit, integration, permission, tenant and negative tests.
- Error, audit, idempotency, concurrency and degraded behaviour.
- Synthetic seed fixtures and screenshots/test evidence.
- Documentation and module runbook update.

# Appendix B. Canonical Naming and Prohibited Aliases

| **Canonical name** | **Do not introduce these variants** | **Usage** |
| --- | --- | --- |
| patientId | patientID; patient_id; CNIC as Patient PK; patientCnic FK | Permanent UUID patient key; identity document separately in PatientIdentity. |
| hospitalId | hospitalID; hospital_id; tenantId | Tenant discriminator on hospital-owned operational data. |
| staffDeploymentId | doctorId; doctorID; doctor_id; doctorDeploymentId | Hospital-specific staff deployment used for work/scheduling/authorization. |
| encounterId | visitId; encounterID; encounter_id | One hospital-specific care episode. |
| queueTicketId | tokenId; queue_ticket_id | Token number is a display sequence, not entity key. |
| imagingOrderId | radiologyRequestId; imaging_order_id | Canonical imaging order model. |
| medicationOrderId | prescriptionId as model alias; medication_order_id | Canonical medication order model; prescription is user-facing term only. |
| bedAssignmentId | admissionBedId; bed_id | Historical bed occupancy assignment. |
| paymentTransactionId | paymentId; transaction_id | Canonical payment event identifier. |
| createdAt / updatedAt | created_on; createdDateTime; updated_date | UTC timestamps; DATE fields are separate. |

# Source References

| **Source** | **Sections used** |
| --- | --- |
| Architecture v1.5 | §§1–3 platform and tenancy; §§4–5 roles and identity; §§6–10 clinical workflows/diagnostics/IPD/OT/pharmacy; §§11–14 HR/maintenance/finance/integrations; §§15–18 dashboards/security/availability/onboarding; Appendix E/F next-phase deliverables and 41 departmental/service catalogue. |
| SRS v0.1 | §§1–13; all requirement groups listed in §30; UC-01..UC-15 and TBD register. |
| Master Database ERD & Data Dictionary v0.1 | §§2–17; canonical entity and field names; ownership matrix; constraints; transactions; API command envelope; module dependencies; unresolved data model decisions. |
| Roles & Permissions Matrix v0.1 | §§1–13; role catalogue; scope model; module permissions; patient visibility; restricted operations; tests and role code appendix. |
| API & Module Contracts v0.1 | §§1–14; first-party topology; command/query/result/error shapes; event catalogue; provider adapters; webhook; module ownership and developer handoff. |

KP-HMS-MOD-001  |  v0.1  |  10 November 2026  |  Page