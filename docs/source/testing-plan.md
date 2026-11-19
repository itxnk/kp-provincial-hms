KP PROVINCIAL HMS  |  TESTING & TRACEABILITY PLAN

**TESTING ****&**
**TRACEABILITY PLAN**

**KP Provincial Hospital Management System**

E8 engineering deliverable • requirement-to-test matrix • QA strategy • clinical simulation • security • performance • recovery • UAT

**DOCUMENT STATUS  **Version 0.1 — planned test and traceability baseline. It maps every numbered SRS requirement to a planned test reference and defines test levels, suites, evidence and release gates. No test execution or pass status is claimed; implementation, test environments, pilot selection and policy approvals are still pending.

**Document ID: **KP-HMS-TST-001

**Version / date: **v0.1 / 11 November 2026

**Deliverable: **Architecture Appendix E — E8 Testing and Traceability

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5, 10 November 2026

**Requirements baseline: **KP Provincial HMS Software Requirements Specification v0.1

**Data baseline: **Master Database ERD & Data Dictionary v0.1

**Authorization baseline: **Roles & Permissions Matrix v0.1

**Interface baseline: **API & Module Contracts v0.1

**Functional test baseline: **Master Module Specifications v0.1

**Configuration baseline: **Configuration Catalogue v0.1

**Infrastructure baseline: **Infrastructure & Deployment Design v0.1

**Primary audience: **Project Owner, QA/Test Lead, module owners, developers, clinical reviewers, security, DevOps and pilot-hospital users

# Document Control and Interpretation

| **Control** | **Definition** |
| --- | --- |
| Purpose | Define how each requirement, workflow, permission, transaction, provider integration, configuration, infrastructure control and hospital acceptance is verified and evidenced. |
| Traceability target | All 252 numbered SRS entries are mapped to planned test references in Section 8. Mapping is not execution or proof of passing. |
| Coverage | Unit, component, module contract, integration, end-to-end, clinical simulation, security/privacy, tenant isolation, concurrency, performance, resilience/restore, migration, usability and UAT. |
| Test status | PLANNED, NOT_RUN, IN_PROGRESS, PASS, FAIL, BLOCKED, NOT_APPLICABLE_WITH_APPROVAL. No case begins as PASS. |
| Source labels | [SOURCE] = stated in controlling document; [PROJECT DECISION] = explicitly approved in project discussions/SRS; [PROPOSED] = QA governance detail for approval; [TBD] = decision or value still required. |
| Scope principle | All SRS baseline requirements are traceable. Delivery order follows Architecture phases and gates; not every module is required in the first pilot release. |
| Execution condition | Clinical policy-dependent tests may use approved clinical simulations only. Live production tests require clinical/security/operations sign-off and approved test windows. |

# 1. Source hierarchy and test governance

Architecture v1.5 and its accepted ADRs control platform topology, scope, privacy decisions, hospital onboarding, availability, rollout phases and gates. Its Appendix E explicitly defines E8 as requirement-to-test matrix and test suites across unit, integration, E2E, security, concurrency, clinical simulation, performance, restore, failure/retry and UAT.

SRS v0.1 controls the 252 numbered requirement statements, their own verification/acceptance evidence, use cases, business rules, NFRs and TBD register.

Database ERD & Data Dictionary v0.1 controls canonical model identifiers, relational constraints, state machines, transactions, tenancy and persistence invariants tested here.

Roles & Permissions Matrix v0.1 controls role/scope/data visibility and minimum authorization test expectations. Deny-by-default and care/operational relationship checks apply server-side.

API & Module Contracts v0.1 controls shared DTO/event validation, idempotency, tenant isolation, RBAC/privacy, concurrency, outbox, webhooks, provider failure fixtures and contract tests.

Master Module Specifications v0.1 supplies the 19 module acceptance boundaries and 15 end-to-end workflows. Configuration Catalogue v0.1 supplies CFG-T01..CFG-T15; E7 supplies INF-T01..INF-T18.

The architecture examples superseded by accepted ADRs are not test oracles. In particular, use patientId UUID (not CNIC as technical PK), PostgreSQL as queue/token authority (Redis as acceleration only), and one logical PostgreSQL database/schema.

**IMPORTANT  **A traceability row is a promise that a test will be designed and executed. It is not a claim that the requirement is implemented, clinically approved, government-approved or passed.

# Contents

2. Testing Objectives, Scope and Principles

3. Test Levels and Test Types

4. Test Environments, Data and Privacy

5. Traceability Model and Test Identification

6. Test Roles, Responsibilities and Independence

7. Module and Cross-Module Coverage

8. Complete SRS Requirement-to-Test Matrix (252 entries)

9. End-to-End Workflow Test Catalogue (15 scenarios)

10. Authorization, Role and Patient-Privacy Suite

11. API, Contract, Provider and Outbox Testing

12. Database Integrity, State and Concurrency Suite

13. Clinical Simulation and Safety Validation

14. Configuration and Hospital Onboarding Testing

15. Infrastructure, Availability and Recovery Testing

16. Performance, Scalability and Operational Verification

17. Defect Severity, Retest and Regression

18. Test Execution Evidence and Reporting

19. Release Gates and Phase Exit Criteria

20. TBD Dependencies and Approval Register

Appendix A. Test Case Record Template

Appendix B. Traceability Coverage Report Template

Appendix C. Source References

# 2. Testing Objectives, Scope and Principles

## 2.1 Objectives

Demonstrate that the platform meets every numbered SRS requirement and every accepted architecture decision through repeatable evidence.

Prove that one hospital cannot read or mutate another hospital’s operational records, while the patient identity remains province-wide and authorized clinicians can read relevant prior history under care-purpose rules.

Verify that roles see and do only what they are authorized to do; administrators and monitors do not gain default clinical-chart access; DC and monitors remain aggregate/read-only.

Verify critical clinical and operational pathways under success, failure, retry, duplicate, conflict, interruption and recovery conditions.

Prove transactional invariants under concurrent requests: no duplicate queue token, active bed assignment, OT resource booking, stock overdraw, payment or external provider effect.

Demonstrate graceful degradation when a provider or individual module fails, and safe system-level handling when shared infrastructure is unavailable.

Provide measurable evidence for performance, security, recovery, usability and hospital-specific readiness before the architecture’s G0–G6 gates are passed.

## 2.2 In scope

All 19 software modules, shared identity/tenancy, three web portals, all enabled departmental capabilities, configuration and new-hospital onboarding.

SRS functional requirements, business rules, state transitions, external interfaces, audit obligations and non-functional requirements.

All role-specific access surfaces, including Patient/Guardian, reception, clinicians, diagnostic/pharmacy/finance/HR/works/IT staff, Hospital Admin/Monitor, Director/MS, Provincial Super Admin, DC and Provincial Monitors.

Database and migration integrity; API/DTO/event contracts; provider adapters and webhooks; background workers/outbox; configuration publication; dashboards and exports.

Infrastructure HA/DR, independent backup/restore, TLS/encryption/secrets, observability, module/system outage pages, release/rollback and hospital connectivity loss.

## 2.3 Initial-release boundaries

Responsive browser Patient Portal, Hospital Portal and Provincial Command Centre are tested. Physical kiosk hardware and kiosk-specific offline synchronization are deferred from the initial web release.

Clinical writes require live server connectivity in the initial release. Emergency downtime follows approved local procedure and is reconciled after recovery; no browser offline clinical write is silently assumed.

Development/test providers are simulated and internally marked SIMULATED. Official NADRA, Sehat Card Plus, SMS, PACS, LIS/RIS and other provider conformance is deferred until authorized partner specifications, credentials, approvals and test environments exist.

Payroll and full double-entry government accounting are outside the initial HMS scope. Attendance/deployment exports and operational billing/fees/reconciliation remain in scope as specified.

A feature/module can be deferred from a particular pilot phase only by approved scope decision; its requirement must remain traceable and its deferred status/impact recorded.

## 2.4 Governing test principles

| **Principle** | **Required practice** |
| --- | --- |
| Requirement-led | Every test has a requirement, rule, module contract, architecture decision, security control or approved risk reference. No orphan test is used as a substitute for requirements coverage. |
| Positive and negative | Every command/query path includes valid, invalid, unauthorized, wrong-scope, stale, duplicate and failure cases as applicable. |
| Server-authoritative | Browser state is never the source of truth. Test Server Actions, shared domain commands, workers and webhook entry points, not only the visible UI. |
| Tenant isolation first | Every tenant-owned read/write and parent-child relationship is exercised with at least two hospitals and cross-hospital negative cases. |
| Synthetic by default | All lower-environment patient, staff, financial and operational records are synthetic. Never use real CNIC/B-Form, biometric, clinical data, production credentials or identifiable logs. |
| Clinical authority | The software is tested against approved clinical protocols; testers do not invent triage, treatment, reference-range or surgery-priority rules. |
| Reproducible evidence | Every execution records build/commit, environment, test data version, actor/role, steps, expected/actual result, logs/trace IDs and evidence reference. |
| No false pass | A skipped, blocked, unapproved TBD-dependent or environment-unavailable test is not counted as passed. |

# 3. Test Levels and Test Types

| **Level** | **What must be verified** | **Accountable execution** |
| --- | --- | --- |
| L0 Static / source validation | TypeScript strict compile, lint, Prisma schema validation/generation, migration checks, shared contract schema, dependency/secret scans, code boundary rules. | Developer / CI |
| L1 Unit | Pure business policies, validation, state machines, priority functions, fee version selection, eligibility, workload scoring and mapping. | Module developer; reviewed by module owner |
| L2 Component / domain service | Server-side command/query authorization, tenant context, transaction rollback, audit, idempotency, outbox and typed errors. | Module developer + QA |
| L3 Contract / consumer compatibility | Command/query DTOs, enum values, event payload versions, provider adapters, published/consumed event fixtures and module ownership. | Backend lead + module owners |
| L4 Integration | Cross-module hand-offs, PostgreSQL, Redis, workers, webhook receivers, external provider simulators and shared transactions. | QA / integration owner |
| L5 End-to-end / system | Full patient and operational workflows across portals and modules from initial event through final state, report or receipt. | QA + representative end users |
| L6 Security / privacy | Authentication, MFA, RBAC, scope, deployment/qualification, patient privacy, break-glass, audit integrity, exports, tenant/RLS and secret hygiene. | Independent security tester + QA |
| L7 Concurrency / resilience | Parallel requests, row locks, optimistic versions, failover, cache loss, worker duplication, retries, circuit breaker and recovery. | QA / DB / platform |
| L8 Clinical simulation | Scripted emergency, OPD, diagnostic, admission, medication and OT situations using synthetic cases and clinically approved expected outcomes. | Clinical Safety / relevant specialty lead + QA |
| L9 Performance / scale | Workload model, peak/burst/soak tests, p50/p95 wait/latency, throughput, resource saturation, database/worker headroom and additional tenants. | Performance engineer / DevOps |
| L10 UAT / site acceptance | Role-based user testing at pilot hospital and later each hospital; configuration, training, support and operational sign-off. | Hospital end users + Product Owner / QA |
| L11 Release / migration / DR | From-empty and upgrade migrations, staging promotion, rollback, DB failover, geographic DR, independent restore and key recovery. | DevOps / DBA / security / QA |

## 3.1 Test suite catalogue

| **Suite code** | **Suite** | **Core coverage** | **Execution trigger** |
| --- | --- | --- | --- |
| UNIT | Unit and business-rule tests | All domain policies/state transitions; positive and negative branches. | Per command/policy change; CI required. |
| CONTRACT | Shared API/module contract tests | DTOs, enums, errors, events and version compatibility. | Per contract change; publisher and consumer replay. |
| INTEGRATION | Module and provider integration | Shared database, workers, webhooks, provider simulators, cross-module hand-offs. | Per module release and integration change. |
| E2E | End-to-end workflow suite | 15 workflows in Section 9, plus scoped portal and role paths. | Per release candidate; all in-scope critical paths. |
| AUTH / SEC | Authorization, privacy and security | Role/scope/relationship deny paths, MFA, audit, RLS, secrets, data minimization. | Every protected module; full regression before G4. |
| DATA / CON | Database, state and concurrency | Uniqueness, locks, idempotency, versioning, atomic commits, stock/bed/OT/payment invariants. | Per migration and critical command; load concurrency tests. |
| CLIN | Clinical simulation | Approved clinical scenarios and safety invariants. | Clinical review before clinical UAT. |
| CFG | Configuration/onboarding | CFG-T01..CFG-T15; service capability and go-live gating. | Every pilot/new hospital and relevant configuration change. |
| INF | Infrastructure/recovery | INF-T01..INF-T18 from E7. | Staging/hardening and periodic recovery drill. |
| PERF | Performance/scalability | Tertiary/DHQ/THQ workload model, bursts, queue/dashboard and workflow p95. | Before load sign-off and material expansion. |
| UAT | User/site acceptance | Role-based testing for every enabled service and hospital. | Pilot and each facility wave. |
| REG | Regression | Re-run impacted tests and critical safety/security baseline. | Every release; scope based on change impact. |

# 4. Test Environments, Data and Privacy

| **Environment** | **Purpose** | **Data / providers** | **Boundary** |
| --- | --- | --- | --- |
| Developer/local | Unit, component, schema and basic workflow tests. | Synthetic fixtures; provider simulators; isolated DB. | No production network/credentials/data. |
| CI / ephemeral | Lint/type/build, unit, migration-from-empty, contract, tenant and core negative tests. | Automated seed/reset synthetic fixtures. | Environment is disposable and repeatable. |
| Integration test | Cross-module workflows, API/provider contract fixtures, webhook/outbox and concurrency. | Multiple synthetic hospitals; simulated providers with success/pending/rejection/timeout/outage/malformed fixtures. | No official provider calls. |
| Staging / pre-production | Production-shaped topology, UAT rehearsal, performance, migration, failover/restore, security and release drills. | Synthetic data at scale; approved sandbox only where authorized. | Same immutable image digest intended for production. |
| Production verification | Controlled smoke/health verification after release, without altering live patient data or performing unsafe clinical tests. | Approved operational checks and masked synthetic service accounts only. | Change approval and clinical/operations window required. |
| DR / restore environment | Isolated backup restore, data integrity, tenant isolation and recovery rehearsal. | Synthetic datasets or separately approved masked data only. | Restricted access and recovery evidence retained. |

## 4.1 Synthetic data and privacy controls

Use the upcoming E10 Synthetic Data Pack and version its seed/reset scripts with a declared schema/data-fixture version. E8 defines how to test the data; it does not replace E10.

Patient IDs and all other entity IDs are synthetic UUIDs. Never use real patient names, CNIC/B-Form, phone numbers, addresses, biometric templates, patient records, clinical notes, production logs or real government credentials.

Synthetic CNIC/B-Form values must be clearly test-only and must not be valid real identities. Use a reserved non-routable fixture strategy approved by the data/privacy owner; do not fabricate realistic values that might belong to citizens.

Seed hospitals, tiers, districts, enabled departments, staff deployments, doctors/qualifications, schedules, queues, wards/beds, OT resources, diagnostics, pharmacy batches, fee versions, maintenance assets, roles and users in coherent relationships.

Support deterministic reset to known states: clean baseline, duplicate-identity review, emergency pending identity, concurrent queue/bed/OT/stock/payments, provider outage, corruption/restore and new-hospital onboarding.

Development/staging must not connect to official production provider endpoints. Simulated identity/payer outcomes must be flagged SIMULATED and never represented as official verification/adjudication.

Mask or omit sensitive values in logs and screenshots. Test evidence is stored in approved restricted repository paths, not consumer AI chats or unapproved personal storage.

**PATIENT IDENTITY TEST ORACLE  **The canonical internal Patient key is `patientId` UUID. CNIC/B-Form is a protected, searchable identity attribute in PatientIdentity and is mandatory for normal registration; it is not the technical PK or a login secret. Emergency temporary identity is an explicit exception.

# 5. Traceability Model and Test Identification

## 5.1 Traceability chain

Architecture objective / accepted ADR
        ↓
SRS requirement / business rule / NFR
        ↓
Module owner + canonical data / permission / API contract
        ↓
Test design (unit → contract → integration → E2E / security / resilience / UAT)
        ↓
Test execution record + evidence + build/environment/test-data version
        ↓
Defect / retest / regression result
        ↓
Phase gate decision and accountable sign-off

## 5.2 Test ID convention

| **Pattern** | **Meaning** | **Example** |
| --- | --- | --- |
| T-<SRS-ID> | Requirement-level trace test reference. One planned reference per numbered SRS requirement. | T-ORG-001; T-NFR-SEC-004; T-BR-008 |
| AUTH-Tnn | Role, scope, patient privacy and permission negative suite. | AUTH-T07 Hospital A admin cannot administer Hospital B. |
| API-Tnn | DTO/event schema, provider adapter, webhook and outbox contract suite. | API-T06 invalid/replayed webhook. |
| DATA-Tnn | Relational integrity, state, transaction and concurrency invariants. | DATA-T05 concurrent bed allocation. |
| CLIN-Tnn | Clinically approved simulation scenario. | CLIN-T01 unidentified emergency is treated immediately. |
| E2E-nn | Cross-module end-to-end user workflow. | E2E-05 laboratory order-to-released-result. |
| CFG-Tnn | Configuration Catalogue acceptance case; reuse existing code. | CFG-T14 hospital go-live gate. |
| INF-Tnn | Infrastructure E7 acceptance case; reuse existing code. | INF-T04 geographic site-loss recovery. |
| PERF-Tnn / CI-Tnn | Performance and CI/migration suite. | PERF-T02 tertiary/DHQ/THQ workload; CI-T02 migration from empty DB. |
| UAT-<SITE>-nn | Pilot/site-specific role acceptance test. | UAT-PILOT-REC-01 receptionist registration. |

## 5.3 Traceability and coverage rules

Every numbered SRS requirement receives exactly one primary T-<SRS-ID> reference in Section 8. A test may verify multiple requirements, but every requirement remains individually reportable.

Business rules (BR) receive explicit negative/invariant tests even when the rule is also covered by an E2E workflow.

A requirement may have additional tests for roles, tenancy, concurrency, providers, configuration, or performance. The primary test reference does not limit additional coverage.

A test case can be PASS only when expected results and objective evidence exist for the exact build, environment, synthetic data version and scope. Test execution is repeatable and identified by Test Run ID.

Not Applicable requires documented rationale and approval. A TBD-dependent case is BLOCKED or NOT_RUN until the approved clinical/legal/provider value is supplied; it is not silently marked N/A.

Traceability reports distinguish requirements MAPPED, TEST_DESIGNED, EXECUTED, PASSED, FAILED, BLOCKED and APPROVED_DEFERRED. Coverage percentage uses executed/passed requirements, not merely mapped cases.

# 6. Test Roles, Responsibilities and Independence

| **Role** | **Responsibility** | **Evidence / sign-off** | **Source** |
| --- | --- | --- | --- |
| Project Owner / Product Owner | Approve scope, priority, acceptance criteria and deferred requirements; accept business UAT; cannot override clinical or legal approval. | Requirement acceptance and release gate. | [PROPOSED] |
| QA / Test Lead | Own test strategy, traceability matrix, test run records, defect triage, regression, evidence quality and readiness report. | Independent test governance and phase exit recommendation. | [PROPOSED] |
| Module Owner / Developer | Design unit/component tests; provide testability, fixtures, logs and fixes; run tests on own module; resolve technical defects. | Unit and module test execution; fixes; technical sign-off. | API/Module docs |
| Backend / Data Architect | Validate schema, migration, transactions, locking, RLS and cross-module contracts. | Data integrity and migration evidence. | DB/API docs |
| Security Tester / Security Lead | Execute independent RBAC, tenant, privacy, penetration, audit integrity, secrets and export tests. | Security assurance for G4. | Architecture/SRS |
| Clinical Safety / Clinical Informatics | Approve triage, emergency, diagnostic, medication, admission/discharge, OT and critical-result scenario oracles. | Clinical simulation and clinical UAT sign-off. | SRS TBD owners |
| Hospital Director / Medical Superintendent | Coordinate hospital UAT, local operating readiness, staff training and local procedure approval. | Hospital acceptance and site go-live recommendation. | Architecture/Config |
| Representative end users | Execute role-specific journeys using synthetic cases; record usability and workflow failures. | User acceptance by enabled role/service. | SRS NFR-USE |
| DevOps / SRE / DBA | Operate CI, staging, load, backup, failover, observability and production-like recovery tests. | Infrastructure, recovery and release evidence. | E7 |
| Government / Provider counterpart | Supply official specs, test endpoints, conformance rules and acceptance; sign external integration certification. | Official partner activation only. | SRS/API TBDs |
| DC / Provincial / Hospital Monitors | May participate in read-only dashboard UAT only. | Verify aggregate-only view and no operational actions. | Approved role matrix |

**INDEPENDENCE RULE  **The developer who fixes a defect does not self-approve the independent security, clinical, financial or hospital acceptance evidence for that defect. The competent owner/tester must re-run and sign the relevant case.

# 7. Module and Cross-Module Coverage

| **Module** | **Ownership** | **Requirement coverage** | **Required test focus** |
| --- | --- | --- | --- |
| M01 | Identity, authentication, authorization and tenancy | IAM, ORG-006, AUD-005, BR-005/006; NFR-SEC | AUTH + SEC + tenant negative + session freshness. |
| M02 | Hospital registry, configuration and onboarding | ORG-001..008; REP-006; BR-018 | CFG-T01..15; E2E-13; hospital UAT. |
| M03 | Patient identity, registration and guardian access | PAT-001..018; IAM-003; BR-001..004 | Identity match, duplicate review, emergency reconcile, guardian/patient privacy. |
| M04 | Patient care, encounters and longitudinal record | ENC-001..005; PAT; REP-001/002; AUD-002 | E2E-01..06; clinical note/sign/amend; cross-hospital read-only. |
| M05 | Emergency arrival, triage and emergency workflow | ER-001..006; PAT-011..014; BR-001/008 | CLIN-T01..03; E2E-02/07; identity outage test. |
| M06 | OPD, doctor choice, scheduling and capacity | OPD-001..010; IAM-008; BR-007/008 | E2E-01/07; schedule version and capacity concurrency. |
| M07 | Queue and token management | QUE-001..012; BR-009/010; AUD-004 | DATA-T04; queue state/priority/no-show/Redis rebuild. |
| M08 | Laboratory and pathology | LAB-001..015; INT-001..010; AUD-002 | E2E-05; specimen state; direct-access; verification/release/critical alert. |
| M09 | Radiology and imaging | RAD-001..011; INT-001..010; AUD-002 | E2E-06; modality, resource maintenance, PACS reference/report release. |
| M10 | IPD, wards, beds, transfers and discharge | IPD-001..012; ENC; BR-011; INT-009 | E2E-04; DATA-T05; transfer, discharge and cleaning/hold checks. |
| M11 | OT scheduling and surgical waiting list | OT-001..013; BR-013; REP-007 | E2E-08; DATA-T06; resource bundle, waiting list, cancellation/reoffer. |
| M12 | Pharmacy, stores, supply chain and CSSD | PHR-001..009; CSSD-001; STR-001; BR-010 | E2E-09; DATA-T07; batch/expiry, ledger, sterile-load quarantine. |
| M13 | HR, staff deployment, attendance and rostering | HR-001..009; IAM-007/008; AUD-005 | Roster constraints/fairness; human approval; staff transfer and session revocation. |
| M14 | Works, assets and maintenance | MNT-001..007; BR-012; AUD-005 | E2E-12; maintenance hold and independent verification; P1/P2/P3 target tests. |
| M15 | IT helpdesk and module health | IT-001..003; AUD-009..011; NFR-AVL | E2E-14; INF-T12/13; static page and unrelated module availability. |
| M16 | Finance, billing, fees, cashier and payer | FIN-001..015; BR-014/015; INT; AUD-003 | E2E-10/11; DATA-T08/09; maker-checker and payer failure. |
| M17 | Complaints, patient support, record corrections and compliance | CMP-001..008; PAT/FIN/LAB/RAD; AUD | E2E-11; correction ownership, minimum necessary view and investigation expiry. |
| M18 | Integrations, outbox and notifications | INT-001..010; BR-016/017; NFR-AVL-005 | API-T01..12; outbox, webhook, simulated response and failure/reconciliation. |
| M19 | Audit, security monitoring, dashboards and reports | REP-001..009; AUD-001..011; IAM-009/010; BR-005 | AUTH/SEC; report aggregates, export de-identification and audit append-only. |

# 8. Complete SRS Requirement-to-Test Matrix

**COVERAGE COUNT  **The matrix below was generated from SRS v0.1 and contains 252 unique numbered requirement entries: functional requirements, business rules and non-functional requirements. Each row has a deterministic planned test reference. Execution status remains NOT_RUN until implementation and evidence exist.

The source acceptance evidence is retained in the matrix as the primary verification oracle. The planned method adds the minimum test level expected; module owners may add more cases through change-controlled traceability, but must not weaken the SRS acceptance condition.

| **SRS ID** | **Source verification / acceptance evidence** | **Planned test reference** | **Primary method** |
| --- | --- | --- | --- |
| ORG-001 | Duplicate IDs/slugs are rejected; a new registry record can be created by authorized Super Admin. | T-ORG-001 | CFG / E2E / UAT |
| ORG-002 | Required fields validated; authorized user can view/change according to scope. | T-ORG-002 | CFG / E2E / UAT |
| ORG-003 | Add a test hospital using configuration only; existing hospitals continue functioning. | T-ORG-003 | CFG / E2E / UAT |
| ORG-004 | Disabled services cannot be selected or booked at that hospital. | T-ORG-004 | CFG / E2E / UAT |
| ORG-005 | Checklist status is saved and each configured resource is testable. | T-ORG-005 | CFG / E2E / UAT |
| ORG-006 | Assignments are scoped to the new hospital and audited. | T-ORG-006 | CFG / E2E / UAT |
| ORG-007 | Hospital cannot enter operational status until all mandatory go-live gates pass. | T-ORG-007 | CFG / E2E / UAT |
| ORG-008 | Reviewers can inspect configuration, tests, user acceptance and approvals. | T-ORG-008 | CFG / E2E / UAT |
| IAM-001 | No plaintext password is stored; login tests pass. | T-IAM-001 | SEC / RBAC negative |
| IAM-002 | MFA is enforced for each configured privileged account. | T-IAM-002 | SEC / RBAC negative |
| IAM-003 | Identity number alone cannot authenticate a patient. | T-IAM-003 | SEC / RBAC negative |
| IAM-004 | Role assignment scope is validated and queryable. | T-IAM-004 | SEC / RBAC negative |
| IAM-005 | Assignment changes take effect and are audited. | T-IAM-005 | SEC / RBAC negative |
| IAM-006 | No fixed cardinality constraint blocks additional valid assignments. | T-IAM-006 | SEC / RBAC negative |
| IAM-007 | Hospital Admin cannot change another hospital deployment. | T-IAM-007 | SEC / RBAC negative |
| IAM-008 | Schedule updates use versioning, authority checks and audit. | T-IAM-008 | SEC / RBAC negative |
| IAM-009 | DC can view province-wide aggregates but all mutation actions and patient-identifiable views are denied. | T-IAM-009 | SEC / RBAC negative |
| IAM-010 | Attempts to edit, approve or manage are rejected server-side. | T-IAM-010 | SEC / RBAC negative |
| IAM-011 | Suspended/transferred/revoked user cannot use old session to perform protected operation. | T-IAM-011 | SEC / RBAC negative |
| IAM-012 | Audit event exists for each tested administrative action. | T-IAM-012 | SEC / RBAC negative |
| PAT-001 | All encounters and longitudinal patient links use patientId. | T-PAT-001 | API / E2E / privacy |
| PAT-002 | Identity type and value are stored separately from the patient primary key. | T-PAT-002 | API / E2E / privacy |
| PAT-003 | Normal registration cannot complete without required identity. | T-PAT-003 | API / E2E / privacy |
| PAT-004 | Duplicate identity registration is rejected or routed to duplicate review; no second patient is silently created. | T-PAT-004 | API / E2E / privacy |
| PAT-005 | Search in a second hospital resolves the existing patient. | T-PAT-005 | API / E2E / privacy |
| PAT-006 | Patient can have multiple hospital encounters linked to one patientId. | T-PAT-006 | API / E2E / privacy |
| PAT-007 | Staff can register patients who cannot use the portal. | T-PAT-007 | API / E2E / privacy |
| PAT-008 | Guardian can access only approved child functions with active relationship evidence. | T-PAT-008 | API / E2E / privacy |
| PAT-009 | States include pending/unverified/verified/failed/unavailable and source is recorded. | T-PAT-009 | API / E2E / privacy |
| PAT-010 | Test environment indicates simulated provider internally; no official verification claim is generated. | T-PAT-010 | API / E2E / privacy |
| PAT-011 | Emergency case and encounter can be created with temporary reference and pending identity. | T-PAT-011 | API / E2E / privacy |
| PAT-012 | Workflow test confirms care actions are available before identity completion. | T-PAT-012 | API / E2E / privacy |
| PAT-013 | Parallel and post-stabilization paths preserve one emergency case. | T-PAT-013 | API / E2E / privacy |
| PAT-014 | Reconciliation records evidence and preserves orders/results/timestamps. | T-PAT-014 | API / E2E / privacy |
| PAT-015 | Ambiguous matches require manual authorized review. | T-PAT-015 | API / E2E / privacy |
| PAT-016 | Original identity/link history is preserved. | T-PAT-016 | API / E2E / privacy |
| PAT-017 | Patient cannot view another patientId. | T-PAT-017 | API / E2E / privacy |
| PAT-018 | Patient view lists allowed access events without disclosing protected staff/security details. | T-PAT-018 | API / E2E / privacy |
| ENC-001 | A patient visiting two hospitals has one patientId and separate encounters. | T-ENC-001 | INT / E2E clinical |
| ENC-002 | IPD admission is linked to the originating encounter; origin is not overwritten. | T-ENC-002 | INT / E2E clinical |
| ENC-003 | Invalid transitions are rejected and recorded. | T-ENC-003 | INT / E2E clinical |
| ER-001 | Queue order follows configured clinical acuity rules. | T-ER-001 | CLIN / E2E emergency |
| ER-002 | Escalation repositions queue according to policy and is audited. | T-ER-002 | CLIN / E2E emergency |
| ER-003 | Emergency workflow functions without prior identity record. | T-ER-003 | CLIN / E2E emergency |
| ER-004 | Authorized activation sends alerts and reserves configured resources; policy is site-approved. | T-ER-004 | CLIN / E2E emergency |
| ER-005 | Affected OPD queue is suspended/updated without losing tokens; unaffected doctors continue. | T-ER-005 | CLIN / E2E emergency |
| ER-006 | Interval can be configured by authority; continuation/resumption is clinically controlled. | T-ER-006 | CLIN / E2E emergency |
| ENC-004 | Each action is linked to encounter and audit. | T-ENC-004 | INT / E2E clinical |
| ENC-005 | Referral has destination, reason, urgency and status. | T-ENC-005 | INT / E2E clinical |
| OPD-001 | Only configured services are shown. | T-OPD-001 | E2E / concurrency |
| OPD-002 | Displayed list matches current roster and configured service eligibility. | T-OPD-002 | E2E / concurrency |
| OPD-003 | Recommendation is explainable and excludes ineligible doctors. | T-OPD-003 | E2E / concurrency |
| OPD-004 | Selection creates appointment/token for that doctor. | T-OPD-004 | E2E / concurrency |
| OPD-005 | Patient sees alternatives and selection is recorded. | T-OPD-005 | E2E / concurrency |
| OPD-006 | A non-full doctor with a queue remains selectable. | T-OPD-006 | E2E / concurrency |
| OPD-007 | Emergency and suitability tests demonstrate priority precedence. | T-OPD-007 | E2E / concurrency |
| OPD-008 | Authorized changes take effect with version and audit history. | T-OPD-008 | E2E / concurrency |
| OPD-009 | Changes recalculate estimates and display updates. | T-OPD-009 | E2E / concurrency |
| OPD-010 | Different doctors/hospitals can use different weekly patterns. | T-OPD-010 | E2E / concurrency |
| QUE-001 | Ticket is persisted before it is displayed as issued. | T-QUE-001 | CON / state / integration |
| QUE-002 | Retry/crash tests do not create duplicate active tickets. | T-QUE-002 | CON / state / integration |
| QUE-003 | Database constraint rejects duplicates. | T-QUE-003 | CON / state / integration |
| QUE-004 | Only valid transitions are permitted. | T-QUE-004 | CON / state / integration |
| QUE-005 | Complete event history is queryable. | T-QUE-005 | CON / state / integration |
| QUE-006 | Priority rules can be validated per queue. | T-QUE-006 | CON / state / integration |
| QUE-007 | Recall preserves original token history and configured priority. | T-QUE-007 | CON / state / integration |
| QUE-008 | Cancelled ticket remains searchable/auditable. | T-QUE-008 | CON / state / integration |
| QUE-009 | Unauthorized override rejected; approved override audited. | T-QUE-009 | CON / state / integration |
| QUE-010 | Redis rebuild test restores queue displays and token state. | T-QUE-010 | CON / state / integration |
| QUE-011 | Reports reconcile to underlying queue events. | T-QUE-011 | CON / state / integration |
| QUE-012 | Closing/serving a queue ticket does not falsely set dispensing status and vice versa. | T-QUE-012 | CON / state / integration |
| LAB-001 | Test appears only where enabled and configured. | T-LAB-001 | INT / clinical simulation |
| LAB-002 | Unapproved direct test request is rejected. | T-LAB-002 | INT / clinical simulation |
| LAB-003 | Only allowlisted services can be directly requested. | T-LAB-003 | INT / clinical simulation |
| LAB-004 | Order relationships and status are validated. | T-LAB-004 | INT / clinical simulation |
| LAB-005 | Worklist receives order without paper handoff. | T-LAB-005 | INT / clinical simulation |
| LAB-006 | Barcode maps to one order/specimen. | T-LAB-006 | INT / clinical simulation |
| LAB-007 | State transitions are validated and timestamped. | T-LAB-007 | INT / clinical simulation |
| LAB-008 | Chain-of-custody events are visible. | T-LAB-008 | INT / clinical simulation |
| LAB-009 | Result validation enforces required fields for test type. | T-LAB-009 | INT / clinical simulation |
| LAB-010 | Unverified result is not released to patient. | T-LAB-010 | INT / clinical simulation |
| LAB-011 | Test scenario triggers correct alert and acknowledgement tracking. | T-LAB-011 | INT / clinical simulation |
| LAB-012 | Rejected specimen remains traceable and replacement sample is linked. | T-LAB-012 | INT / clinical simulation |
| LAB-013 | Original result remains retrievable and amendment is audited. | T-LAB-013 | INT / clinical simulation |
| LAB-014 | Unreleased results are not exposed to patient portal. | T-LAB-014 | INT / clinical simulation |
| LAB-015 | Order remains open until final result or authorized closure. | T-LAB-015 | INT / clinical simulation |
| RAD-001 | A hospital enables only its available modalities. | T-RAD-001 | INT / clinical simulation |
| RAD-002 | Non-allowlisted direct imaging request is rejected. | T-RAD-002 | INT / clinical simulation |
| RAD-003 | Unavailable/unsafe slot cannot be booked. | T-RAD-003 | INT / clinical simulation |
| RAD-004 | Scheduling mode can be configured by service type. | T-RAD-004 | INT / clinical simulation |
| RAD-005 | Required checklist cannot be bypassed except documented emergency override. | T-RAD-005 | INT / clinical simulation |
| RAD-006 | HMS record links to PACS reference. | T-RAD-006 | INT / clinical simulation |
| RAD-007 | Report is attributed and attached to the correct order. | T-RAD-007 | INT / clinical simulation |
| RAD-008 | Amendment history is retained. | T-RAD-008 | INT / clinical simulation |
| RAD-009 | Alert delivery and acknowledgement are visible. | T-RAD-009 | INT / clinical simulation |
| RAD-010 | Unreleased report or unauthorized PACS access is denied. | T-RAD-010 | INT / clinical simulation |
| RAD-011 | Out-of-service machine is not offered for booking. | T-RAD-011 | INT / clinical simulation |
| IPD-001 | Original encounter remains preserved and linked. | T-IPD-001 | CON / transaction / E2E |
| IPD-002 | Required admission data is validated. | T-IPD-002 | CON / transaction / E2E |
| IPD-003 | Concurrent last-bed test yields one successful assignment only. | T-IPD-003 | CON / transaction / E2E |
| IPD-004 | Historical assignments remain after discharge/transfer. | T-IPD-004 | CON / transaction / E2E |
| IPD-005 | Database or equivalent transactional constraint prevents two active assignments. | T-IPD-005 | CON / transaction / E2E |
| IPD-006 | Resolve-ticket action cannot incorrectly set an occupied/cleaning bed available. | T-IPD-006 | CON / transaction / E2E |
| IPD-007 | Fallback test requires valid approved bed class. | T-IPD-007 | CON / transaction / E2E |
| IPD-008 | Old and new assignments are both retained. | T-IPD-008 | CON / transaction / E2E |
| IPD-009 | Discharge summary linked to encounter and signed by authorized clinician. | T-IPD-009 | CON / transaction / E2E |
| IPD-010 | Bed not reusable until cleaning and maintenance holds clear. | T-IPD-010 | CON / transaction / E2E |
| IPD-011 | Payer outage test does not prevent discharge transaction. | T-IPD-011 | CON / transaction / E2E |
| IPD-012 | Follow-up task/appointment is linked to encounter and rule version. | T-IPD-012 | CON / transaction / E2E |
| OT-001 | Different schedule patterns can be configured. | T-OT-001 | CON / constraint / E2E |
| OT-002 | Unauthorized schedule change is rejected and audit recorded. | T-OT-002 | CON / constraint / E2E |
| OT-003 | Impact list and notifications are recorded. | T-OT-003 | CON / constraint / E2E |
| OT-004 | Request cannot be scheduled without required clinical fields. | T-OT-004 | CON / constraint / E2E |
| OT-005 | No slot is committed if a required resource conflicts. | T-OT-005 | CON / constraint / E2E |
| OT-006 | Recommendation is traceable to policy and resource availability. | T-OT-006 | CON / constraint / E2E |
| OT-007 | Policy tests demonstrate intended ordering. | T-OT-007 | CON / constraint / E2E |
| OT-008 | Every entry has original request time and status history. | T-OT-008 | CON / constraint / E2E |
| OT-009 | Cancellation creates offer event and preserves original list. | T-OT-009 | CON / constraint / E2E |
| OT-010 | Referral option only appears when capability and clinical suitability are configured. | T-OT-010 | CON / constraint / E2E |
| OT-011 | Configured threshold produces alert. | T-OT-011 | CON / constraint / E2E |
| OT-012 | Reason, approver, old/new values and notifications are retained. | T-OT-012 | CON / constraint / E2E |
| OT-013 | Estimate method/version and manual adjustment reason are recorded. | T-OT-013 | CON / constraint / E2E |
| PHR-001 | Medicine can be configured per hospital. | T-PHR-001 | CON / transaction |
| PHR-002 | Hospital A cannot modify Hospital B stock. | T-PHR-002 | CON / transaction |
| PHR-003 | Receipt creates auditable stock ledger event. | T-PHR-003 | CON / transaction |
| PHR-004 | Both ends reconcile. | T-PHR-004 | CON / transaction |
| PHR-005 | Invalid or insufficient dispense is blocked or routed to authorized review. | T-PHR-005 | CON / transaction |
| PHR-006 | Concurrent dispense cannot oversell the same batch. | T-PHR-006 | CON / transaction |
| PHR-007 | Expired batch is excluded from eligible stock. | T-PHR-007 | CON / transaction |
| PHR-008 | No silent quantity edit. | T-PHR-008 | CON / transaction |
| PHR-009 | Reports reconcile to stock ledger. | T-PHR-009 | CON / transaction |
| CSSD-001 | Failed cycle quarantines affected load and prevents issue. | T-CSSD-001 | workflow / safety |
| STR-001 | Stock movement chain is auditable. | T-STR-001 | inventory / integrity |
| HR-001 | Staff transfer does not create duplicate account. | T-HR-001 | constraint / E2E / UAT |
| HR-002 | Active deployment controls hospital workspace scope. | T-HR-002 | constraint / E2E / UAT |
| HR-003 | Roster solver excludes unavailable staff. | T-HR-003 | constraint / E2E / UAT |
| HR-004 | Invalid assignments are not published. | T-HR-004 | constraint / E2E / UAT |
| HR-005 | Fairness output can be reviewed. | T-HR-005 | constraint / E2E / UAT |
| HR-006 | Infeasibility report identifies uncovered slots. | T-HR-006 | constraint / E2E / UAT |
| HR-007 | Draft not visible as official schedule until approved. | T-HR-007 | constraint / E2E / UAT |
| HR-008 | Staff receive schedule notice; prior version retained. | T-HR-008 | constraint / E2E / UAT |
| HR-009 | Attendance can be recorded/configured without kiosk hardware. | T-HR-009 | constraint / E2E / UAT |
| MNT-001 | A nurse can create a ticket for a faulty bed; other authorized staff can report assigned assets. | T-MNT-001 | workflow / fault / recovery |
| MNT-002 | Ticket has ID, asset, hospital, reporter, priority and assigned queue. | T-MNT-002 | workflow / fault / recovery |
| MNT-003 | Only valid state transitions are allowed. | T-MNT-003 | workflow / fault / recovery |
| MNT-004 | Allocator excludes held asset. | T-MNT-004 | workflow / fault / recovery |
| MNT-005 | Occupied bed remains occupied after repair closure. | T-MNT-005 | workflow / fault / recovery |
| MNT-006 | Unverified asset remains unavailable. | T-MNT-006 | workflow / fault / recovery |
| MNT-007 | Cleaning status cannot be closed by technical repair alone. | T-MNT-007 | workflow / fault / recovery |
| IT-001 | Staff can create and track IT tickets. | T-IT-001 | workflow / availability |
| IT-002 | Unresolved ticket can be escalated with history. | T-IT-002 | workflow / availability |
| IT-003 | Clinical queries are masked/denied in IT role tests. | T-IT-003 | workflow / availability |
| FIN-001 | Fee version can be published with effective date and approval. | T-FIN-001 | CON / ledger / reconciliation |
| FIN-002 | Unauthorized rate change is rejected. | T-FIN-002 | CON / ledger / reconciliation |
| FIN-003 | New transaction uses applicable active fee version after effective date. | T-FIN-003 | CON / ledger / reconciliation |
| FIN-004 | Changing current fee does not alter previous bill. | T-FIN-004 | CON / ledger / reconciliation |
| FIN-005 | Applicable exemption/coverage is recorded with rule source. | T-FIN-005 | CON / ledger / reconciliation |
| FIN-006 | Ledger traceable to the encounter and service. | T-FIN-006 | CON / ledger / reconciliation |
| FIN-007 | No receipt without a committed payment event. | T-FIN-007 | CON / ledger / reconciliation |
| FIN-008 | Transaction record validates totals and method. | T-FIN-008 | CON / ledger / reconciliation |
| FIN-009 | Cashier cannot approve own refund where segregation applies. | T-FIN-009 | CON / ledger / reconciliation |
| FIN-010 | Original and correcting entries remain visible. | T-FIN-010 | CON / ledger / reconciliation |
| FIN-011 | Expected versus counted cash is calculated. | T-FIN-011 | CON / ledger / reconciliation |
| FIN-012 | Threshold breach creates ticket and status. | T-FIN-012 | CON / ledger / reconciliation |
| FIN-013 | Daily report identifies unmatched totals. | T-FIN-013 | CON / ledger / reconciliation |
| FIN-014 | Billing scope exposes necessary billing details only. | T-FIN-014 | CON / ledger / reconciliation |
| FIN-015 | Boundary reflected in implementation backlog. | T-FIN-015 | CON / ledger / reconciliation |
| CMP-001 | Complaint receives unique ticket number. | T-CMP-001 | workflow / privacy / approval |
| CMP-002 | Ticket lifecycle is traceable. | T-CMP-002 | workflow / privacy / approval |
| CMP-003 | No broad chart access. | T-CMP-003 | workflow / privacy / approval |
| CMP-004 | Demographic correction workflow is role-protected. | T-CMP-004 | workflow / privacy / approval |
| CMP-005 | Unauthorized amendment blocked. | T-CMP-005 | workflow / privacy / approval |
| CMP-006 | Dispute and adjustment linked but separately authorized. | T-CMP-006 | workflow / privacy / approval |
| CMP-007 | Amendment history is immutable to ordinary users. | T-CMP-007 | workflow / privacy / approval |
| CMP-008 | Investigation scope expires and all detailed access is audited. | T-CMP-008 | workflow / privacy / approval |
| REP-001 | Cross-patient access denied. | T-REP-001 | RBAC / privacy / aggregation |
| REP-002 | Cross-hospital history projection returns relevant authorized information only. | T-REP-002 | RBAC / privacy / aggregation |
| REP-003 | No identifiable patient fields; no mutation actions. | T-REP-003 | RBAC / privacy / aggregation |
| REP-004 | No patient-identifiable information or write capability. | T-REP-004 | RBAC / privacy / aggregation |
| REP-005 | Hospital scope enforced. | T-REP-005 | RBAC / privacy / aggregation |
| REP-006 | Cross-hospital administrative access denied. | T-REP-006 | RBAC / privacy / aggregation |
| REP-007 | Metric calculation traceable to committed data and policy. | T-REP-007 | RBAC / privacy / aggregation |
| REP-008 | Export contains no patient identifiers by default. | T-REP-008 | RBAC / privacy / aggregation |
| REP-009 | Audit record generated for each export/access event. | T-REP-009 | RBAC / privacy / aggregation |
| INT-001 | Business workflow depends on internal contract, not one vendor implementation. | T-INT-001 | contract / failure injection |
| INT-002 | Contract test suite covers each scenario. | T-INT-002 | contract / failure injection |
| INT-003 | No user-facing statement claims official verification without official response. | T-INT-003 | contract / failure injection |
| INT-004 | Production activation blocked until approval checklist complete. | T-INT-004 | contract / failure injection |
| INT-005 | Failure-injection tests pass. | T-INT-005 | contract / failure injection |
| INT-006 | Crash-after-commit test proves event cannot be lost. | T-INT-006 | contract / failure injection |
| INT-007 | Repeated processing creates no duplicate external business effect. | T-INT-007 | contract / failure injection |
| INT-008 | Invalid/replayed webhook is rejected. | T-INT-008 | contract / failure injection |
| INT-009 | Payer/SMS/identity outage tests preserve core clinical operations. | T-INT-009 | contract / failure injection |
| INT-010 | No diagnosis or sensitive clinical details in standard SMS payload. | T-INT-010 | contract / failure injection |
| AUD-001 | Events contain actor, target, scope, action, time and outcome. | T-AUD-001 | audit integrity / security |
| AUD-002 | Read and write access is traceable. | T-AUD-002 | audit integrity / security |
| AUD-003 | Financial and stock movements link to actor and references. | T-AUD-003 | audit integrity / security |
| AUD-004 | Queue event history is complete. | T-AUD-004 | audit integrity / security |
| AUD-005 | Administrative and automated actions are attributable. | T-AUD-005 | audit integrity / security |
| AUD-006 | Tamper attempts fail and are detected. | T-AUD-006 | audit integrity / security |
| AUD-007 | Audit viewer accesses create new audit events. | T-AUD-007 | audit integrity / security |
| AUD-008 | Configured alert scenarios generate security alerts. | T-AUD-008 | audit integrity / security |
| AUD-009 | Module state is visible to IT/admin according to scope. | T-AUD-009 | audit integrity / security |
| AUD-010 | Radiology failure does not disable OPD or pharmacy if dependencies are healthy. | T-AUD-010 | audit integrity / security |
| AUD-011 | Static page loads without dependent application/database services. | T-AUD-011 | audit integrity / security |
| BR-001 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-001 | cross-module invariant / negative |
| BR-002 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-002 | cross-module invariant / negative |
| BR-003 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-003 | cross-module invariant / negative |
| BR-004 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-004 | cross-module invariant / negative |
| BR-005 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-005 | cross-module invariant / negative |
| BR-006 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-006 | cross-module invariant / negative |
| BR-007 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-007 | cross-module invariant / negative |
| BR-008 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-008 | cross-module invariant / negative |
| BR-009 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-009 | cross-module invariant / negative |
| BR-010 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-010 | cross-module invariant / negative |
| BR-011 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-011 | cross-module invariant / negative |
| BR-012 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-012 | cross-module invariant / negative |
| BR-013 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-013 | cross-module invariant / negative |
| BR-014 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-014 | cross-module invariant / negative |
| BR-015 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-015 | cross-module invariant / negative |
| BR-016 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-016 | cross-module invariant / negative |
| BR-017 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-017 | cross-module invariant / negative |
| BR-018 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-018 | cross-module invariant / negative |
| BR-019 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-019 | cross-module invariant / negative |
| BR-020 | Verify the rule as a negative/invariant test across every applicable module; record the observed blocked or preserved state. | T-BR-020 | cross-module invariant / negative |
| NFR-SEC-001 | Network test verifies encrypted connections. | T-NFR-SEC-001 | security / negative |
| NFR-SEC-002 | Infrastructure configuration and restore test evidence. | T-NFR-SEC-002 | security / negative |
| NFR-SEC-003 | Repository scan and auth review. | T-NFR-SEC-003 | security / negative |
| NFR-SEC-004 | Negative security tests cover each path. | T-NFR-SEC-004 | security / negative |
| NFR-SEC-005 | Cross-tenant isolation and pool-leak tests. | T-NFR-SEC-005 | security / negative |
| NFR-SEC-006 | Emergency access test and audit review. | T-NFR-SEC-006 | security / negative |
| NFR-SEC-007 | Data handling process and environment scans. | T-NFR-SEC-007 | security / negative |
| NFR-AVL-001 | Node loss test maintains service. | T-NFR-AVL-001 | availability / recovery |
| NFR-AVL-002 | Failover, site-loss and restore drills. | T-NFR-AVL-002 | availability / recovery |
| NFR-AVL-003 | Measured DR evidence; no claim before test. | T-NFR-AVL-003 | availability / recovery |
| NFR-AVL-004 | Redis loss/rebuild test. | T-NFR-AVL-004 | availability / recovery |
| NFR-AVL-005 | Failure injection tests. | T-NFR-AVL-005 | availability / recovery |
| NFR-AVL-006 | Fault isolation tests. | T-NFR-AVL-006 | availability / recovery |
| NFR-AVL-007 | Static page test without database. | T-NFR-AVL-007 | availability / recovery |
| NFR-PERF-001 | Onboarding load test with additional tenants. | T-NFR-PERF-001 | load / benchmark |
| NFR-PERF-002 | Approved workload model and repeatable benchmark. | T-NFR-PERF-002 | load / benchmark |
| NFR-PERF-003 | Load test and query analysis. | T-NFR-PERF-003 | load / benchmark |
| NFR-PERF-004 | Operational dashboard reconciles to source events. | T-NFR-PERF-004 | load / benchmark |
| NFR-PERF-005 | No unverified numeric service promise. | T-NFR-PERF-005 | load / benchmark |
| NFR-MNT-001 | CI report on each protected branch merge. | T-NFR-MNT-001 | CI / maintainability |
| NFR-MNT-002 | Configuration review and test. | T-NFR-MNT-002 | CI / maintainability |
| NFR-MNT-003 | Security UI/error test. | T-NFR-MNT-003 | CI / maintainability |
| NFR-USE-001 | Usability tests at supported viewport sizes. | T-NFR-USE-001 | usability / accessibility |
| NFR-USE-002 | End-user acceptance by each enabled role. | T-NFR-USE-002 | usability / accessibility |
| NFR-USE-003 | Usability and failure-path tests. | T-NFR-USE-003 | usability / accessibility |
| NFR-OPS-001 | Operational readiness review. | T-NFR-OPS-001 | operational readiness / release |
| NFR-OPS-002 | Release rehearsal and rollback test. | T-NFR-OPS-002 | operational readiness / release |

# 9. End-to-End Workflow Test Catalogue (15 scenarios)

These scenarios reproduce the Module Specifications v0.1 UC-01..UC-15 hand-offs. Test data must be synthetic; clinical expected outcomes must be approved by the relevant clinical owner. The listed steps are condensed execution paths; every run must record actual steps, actors and evidence.

| **Test ID / workflow** | **Actors / modules** | **Execution path** | **Expected invariants** |
| --- | --- | --- | --- |
| E2E-01 Normal registration and OPD | Patient / receptionist; M03-M07-M04 | Register/find by mandatory identity -> resolve permanent patientId -> choose enabled department -> show eligible doctor type/specialty/duty/workload -> patient chooses preferred or alternative/next duty -> issue queue ticket -> consultation note. | One patient identity; one hospital encounter; doctor choice preserved; token unique/idempotent; no paper slip hand-off. |
| E2E-02 Unconscious/unidentified emergency | Receptionist, triage nurse, emergency clinician; M05/M03/M04/M07 | Create temporary emergency case -> triage and begin treatment immediately -> receptionist registers in parallel or after stabilization -> reconcile identity once evidence is available. | Treatment does not wait for registration/CNIC/provider; one emergency encounter; identity reconciliation preserves orders, times and audit. |
| E2E-03 Cross-hospital repeat treatment | Registration officer and treating clinician at Hospitals A and B; M03/M04 | Register patient at A -> create encounter A -> find same patientId at B -> create encounter B -> treating clinician reads relevant source history under care-purpose authorization. | One patientId and separate encounters; B cannot alter A encounter; monitor/admin do not gain chart access. |
| E2E-04 OPD to IPD conversion and discharge | Consultant, admission/bed officer, nurse; M04/M10/M16 | Consultant decides admission -> admission/bed transaction -> nurse ward workflow -> transfer if needed -> clinician signs discharge summary -> release bed to cleaning -> housekeeping verifies turnover. | Original OPD encounter retained; one active bed assignment; discharge is clinical; billing/payer outage does not block discharge; bed unavailable until safe turnover. |
| E2E-05 Laboratory order to released result | Clinician, collection staff, lab technician/verifier, patient; M04/M07/M08 | Clinical order or approved direct-access test -> queue/worklist -> barcode collection/receipt -> processing/result -> qualified verification -> release -> critical alert if applicable. | Order policy enforced; specimen custody and rejection history preserved; unverified result not patient-visible; result amendment auditable. |
| E2E-06 Imaging order to signed/released report | Clinician, technologist, radiologist, patient; M04/M07/M09 | Order -> modality eligibility/preparation -> X-ray worklist or booked modality slot -> perform study -> attach PACS reference -> sign/release report -> critical finding alert. | Only enabled modality; maintenance hold blocks resource; PACS image bytes remain external; signed report amendment preserves prior version. |
| E2E-07 Emergency interrupts OPD | Emergency clinician, OPD doctor, queue staff; M05/M06/M07 | Emergency needs shared doctor/resource -> affected queue/resource interruption -> patient-facing wait status -> reassessment at configured 15–20 minute interval -> authorized clinical decision on resumption. | Only affected queue/resource suspended; unaffected doctors continue; interval is reassessment trigger, not maximum wait/automatic resumption. |
| E2E-08 Elective OT waiting list and cancellation | Surgeon, scheduler, anaesthesia, PACU/bed teams; M11/M10/M13/M14 | Create surgical request/readiness -> approved clinical priority -> timestamped waitlist -> compute earliest suitable slot -> reserve all resources -> cancel a slot -> offer next eligible patient. | Priority transparent; surgeon/theatre/anaesthesia/equipment/PACU/bed all available; atomic reservation; no silent changes; next eligible offered. |
| E2E-09 Medication order to dispense | Prescriber, pharmacist, cashier if billable; M04/M07/M12/M16 | Signed medication order -> pharmacy queue -> pharmacist validation -> select eligible batch -> dispense -> stock ledger commit -> payment/receipt where applicable. | No negative/expired/quarantined stock; dispense and queue state separate; transaction/idempotency avoids duplicate dispense. |
| E2E-10 Fee increase/decrease and historical invoice | Finance policy owner, Hospital Admin (delegated), Billing Officer, cashier; M16 | Create future-effective fee version -> approved publication -> post bill before/after effective time -> inspect existing invoices. | Only delegated actor changes local fees; prospective effective date; old invoice price snapshot unchanged; every change audited. |
| E2E-11 Patient billing complaint and correction routing | Patient, Support Officer, Billing Officer, Finance Supervisor; M17/M16 | Submit complaint -> triage/assign -> investigate minimum billing details -> create adjustment/refund request -> maker-checker approval/post -> close with patient response. | Patient Support does not see full chart; only finance authority posts adjustment; no silent ledger edit; audit chain complete. |
| E2E-12 Maintenance fault and resource hold | Nurse/reporting staff, Works dispatcher, technician, verifier; M14/M10/M11/M09 | Report unsafe bed/machine -> ticket routes by division -> apply hold -> technician worklog -> submit for verification -> verifier approves/rejects. | Bed/theatre/imaging resource excluded from allocation while held; resolve does not override occupancy/cleaning; verified release only. |
| E2E-13 New hospital onboarding and activation | Super Admin, Hospital Admin, testers and end users; M02/all enabled modules | Create registry record -> enable only actual 41-catalogue capabilities -> configure resources/staff/schedules/fees/queues -> execute technical/security tests -> role-based UAT/training -> authorized approval. | No code/database fork; activation blocked until required tests/evidence/approval; each enabled service individually tested. |
| E2E-14 Module-specific outage and restoration | IT Support, module owner, affected end user; M15/M19 | Mark one module unavailable -> show module-specific static page -> verify unrelated healthy modules -> restore module -> reconcile outstanding work. | No false success; unrelated modules work where dependencies permit; restoration health and regression evidence recorded. |
| E2E-15 External provider outage and reconciliation | Integration operator, module owner, worker service; M18 | Provider times out/rejects/malformed -> business state + OutboxEvent persisted -> worker retries/opens review -> provider recovers/callback arrives -> reconcile and notify. | Clinical care/discharge continues; retries idempotent; no duplicate payment/claim/message; SIMULATED never represented as official. |

# 10. Authorization, Role and Patient-Privacy Suite

| **Test ID** | **Scenario** | **Execution** | **Pass condition** | **Trace** |
| --- | --- | --- | --- | --- |
| AUTH-T01 | Staff account credentials | Attempt successful and unsuccessful staff login; inspect stored credential record. | Password is never stored as plaintext; approved hash verification is used; failure response is safe. | IAM-001 |
| AUTH-T02 | Privileged MFA | Login as Super Admin, DC, Provincial Monitor, Hospital Monitor and Hospital Admin with/without second factor. | MFA is enforced for all privileged categories in configured policy. | IAM-002 |
| AUTH-T03 | Patient login is not CNIC-only | Attempt portal login with only CNIC/B-Form; then use verified phone + OTP fixture. | Identity number alone fails; approved secure authentication succeeds. | IAM-003 |
| AUTH-T04 | Role/scope validation | Attempt PROVINCE/DISTRICT/HOSPITAL assignments with valid and invalid scope references. | Valid scope is persisted; invalid pairing or cross-scope assignment is denied. | IAM-004 |
| AUTH-T05 | Super Admin assignment control | Create, assign, suspend and remove Hospital Admin/Monitor assignments. | Only approved authority can mutate; change takes effect and audit records metadata. | IAM-005 |
| AUTH-T06 | Expandable admin/monitor counts | Assign additional Hospital Admins, Hospital Monitors and Provincial Monitors beyond initial counts. | No hard-coded cap blocks valid assignments; all assignments retain correct scope. | IAM-006 |
| AUTH-T07 | Hospital Admin tenant isolation | Hospital A Admin reads/edits own configuration and attempts identical operation against Hospital B. | Own scope works; Hospital B operation is denied server-side even with forged browser values. | IAM-007/BR-006 |
| AUTH-T08 | DC is aggregate-only and read-only | DC opens province-wide metrics then attempts to drill into patient name, CNIC, chart, report, queue token or mutation. | Aggregate dashboard allowed; identifiable patient access and all mutations denied. | IAM-009/BR-005 |
| AUTH-T09 | Provincial/Hospital Monitor restrictions | Attempt view aggregate plus create/edit/approve/assign/change role/configuration and patient-record reads. | Aggregate read only within assigned scope; all operational actions and patient data denied. | IAM-010/REP-003..005 |
| AUTH-T10 | Hospital Admin has no default chart access | Attempt open patient clinical notes/results for administrative task without care relationship/explicit approved need. | Administrative role alone does not grant chart access; denial logged. | Approved role/privacy decision; Roles Matrix |
| AUTH-T11 | Clinician cross-hospital care-purpose read | Assigned treating clinician at Hospital B opens relevant history from A; then attempts source encounter write. | Relevant history read only under purpose/relationship check; source encounter write denied. | PAT-005/ENC/REP-002/BR-004 |
| AUTH-T12 | Patient self-record boundary | Patient A attempts read records/results/prescriptions of Patient B and unreleased reports of A. | Only own permitted released subset is visible; other patient and unreleased record denied. | PAT-017/REP-001 |
| AUTH-T13 | Guardian relationship boundary | Active guardian reads approved child functions; expired/revoked/unauthorized guardian tries expanded chart. | Only approved child functions within active relationship are allowed; all broader access denied. | PAT-008 |
| AUTH-T14 | Stale session after role/deployment change | Suspend account, revoke assignment or transfer deployment while old session remains. | Protected action rechecks current assignment/deployment/status and is denied. | IAM-011 |
| AUTH-T15 | Break-glass access lifecycle | Authorized clinician invokes emergency access with reason/scope; wait to expiry; attempt later reuse. | Temporary minimum scope; reason and audit/security event; automatic expiry; retrospective review. | NFR-SEC-006 |
| AUTH-T16 | Detailed audit access/export controls | Search detailed audit and export with authorized investigator then unauthorized staff/DC/monitor. | Detailed investigator scope is limited and time-bound; all reads/exports audited; default report exports de-identified. | AUD-006/007; REP-008/009 |

# 11. API, Contract, Provider and Outbox Testing

| **Test ID** | **Scenario** | **Execution** | **Pass condition** |
| --- | --- | --- | --- |
| API-T01 | Schema/type validation | Validate all command/query DTOs and event payloads; send invalid type, missing required field and unknown enum. | Reject invalid/unknown values; generated shared types compile; canonical identifiers enforced. |
| API-T02 | ActionResult and error mapping | Trigger VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, STALE_VERSION, CAPACITY_EXCEEDED, RESOURCE_UNAVAILABLE, POLICY_BLOCKED, PROVIDER_UNAVAILABLE and INTERNAL_ERROR. | Typed stable error code; safe message; no patient identity, SQL, secret or stack trace leak. |
| API-T03 | Module publisher/consumer compatibility | Publish current event fixture; replay additive optional fields and missing optional fields to consumer; reject incompatible contract. | Producer schema valid; consumer tolerant only to approved additive evolution; incompatible change is versioned/rejected. |
| API-T04 | Provider simulator outcome coverage | For identity, payer, SMS, PACS/LIS/RIS simulators return success, pending, rejection, timeout, outage and malformed payload. | Each outcome maps to defined internal state; all SIMULATED outcomes visibly marked internally; no official result claims. |
| API-T05 | Outbox atomicity | Force process crash after business DB transaction commits and before worker dispatch. | Business record and OutboxEvent both persist or both roll back; no lost event. |
| API-T06 | Duplicate worker delivery / idempotency | Deliver same outbox event more than once, including concurrent workers and same idempotency key. | Only one business effect; attempts and outcome recorded; conflicting idempotency-key reuse rejected. |
| API-T07 | Retry, backoff, circuit breaker and dead letter | Simulate transient 5xx/timeout/rate limit, permanent validation/auth error, repeated failure and exhausted attempts. | Only retryable outcomes retry; backoff bounded; circuit state observable; exhausted/ambiguous items enter dead-letter/review. |
| API-T08 | Webhook signature and timestamp | Send valid, invalid signature, stale timestamp and wrong provider identity callback. | Only valid current provider callback accepted; invalid request rejected and audited. |
| API-T09 | Webhook replay and duplicate provider event | Replay same signed callback/provider event ID and concurrent duplicate receipt. | Duplicate cannot cause second business effect; receipt/replay outcome traceable. |
| API-T10 | No inline long-running webhook execution | Send callback whose follow-on operation is slow. | Receiver validates, records/enqueues and responds; domain processing runs through worker/shared command, not inline callback. |
| API-T11 | Provider outage continuity | Disable one provider and execute emergency care, clinical discharge and unrelated module workflows. | Provider-dependent step remains pending/retryable; core emergency/discharge and unrelated work continue. |
| API-T12 | Consumer contract fixture replay | Replay versioned contracts for all module hand-offs from shared fixtures. | Consumers handle approved contract version; no duplicate DTO/enum/error alias; all fixture cases pass. |

**OFFICIAL INTEGRATION GATE  **API tests now use simulated provider fixtures. Official partner conformance test packs, credentials and live integration approval are a separate future evidence set. Production activation remains blocked until official partner specifications and approvals are supplied.

# 12. Database Integrity, State and Concurrency Suite

| **Test ID** | **Invariant** | **Execution** | **Pass condition** | **Trace** |
| --- | --- | --- | --- | --- |
| DATA-T01 | Hospital and tenant uniqueness | Create duplicate hospitalId/slug, duplicate local code and a row with mismatched parent hospitalId. | Unique constraints reject duplicate; all tenant parent/child links remain in one hospital. | ORG-001/DB scope |
| DATA-T02 | Patient identity uniqueness and duplicate review | Register same normalized CNIC/B-Form concurrently across two hospitals; test ambiguous identity. | One patientId only; duplicate blocked/reviewed; no name-only auto-merge. | PAT-001..005/015/016 |
| DATA-T03 | Cross-hospital patient continuity | Same patientId has encounters at A and B with each encounter owned by one hospital. | Patient identity is global; encounters and local operational data remain hospital-owned. | PAT-005/006; ENC-001; BR-003/004 |
| DATA-T04 | Queue token concurrent allocation | Launch parallel ticket creation and retry same idempotency key; restart Redis. | Unique token within hospital/queue/service date; one ticket per idempotent action; PostgreSQL remains authority. | QUE-001..003/010; BR-009 |
| DATA-T05 | Bed concurrent allocation | Two admissions target same eligible bed simultaneously; also two beds contend for one admission. | At most one active BedAssignment per bed and per admission; loser receives conflict/current options; history retained. | IPD; BR-011 |
| DATA-T06 | OT resource bundle conflict | Parallel OT bookings request same theatre/surgeon/equipment/recovery slot/bed. | Only conflict-free full reservation group commits; no partial reservation; schedule override audited. | OT; BR-013 |
| DATA-T07 | Stock dispense / transfer / expiry concurrency | Parallel dispense against low stock; attempt expired/quarantined batch; simulate transfer acknowledgement. | No negative balance or double dispense; StockLedger atomic and append-only; FEFO/eligibility rules respected. | PHR/STR; BR-010 |
| DATA-T08 | Payment/receipt idempotency | Retry payment command after uncertain network; submit same idempotency key concurrently. | One confirmed payment and eligible receipt; no duplicate charge/payment; failure state safe. | FIN; API idempotency |
| DATA-T09 | Fee version effective-date integrity | Publish price changes with overlap/stale expectedVersion; post invoice before and after effective date. | Invalid overlapping/stale change blocked; old invoice price snapshot unchanged; new charges use active approved version. | FIN; BR-014 |
| DATA-T10 | Financial adjustment maker-checker | Creator attempts own approval; unauthorized role posts adjustment; approved reversal. | Maker-checker separation; only authorized approver posts; original ledger remains immutable. | FIN; BR-015 |
| DATA-T11 | Outbox crash-after-commit | Crash process after business record and OutboxEvent write. | Transaction preserves both or neither; retry processes once. | BR-016; INT-006/007 |
| DATA-T12 | Optimistic version conflict | Two users update same hospital config/schedule/fee version with same expectedVersion. | One change wins; stale update returns STALE_VERSION and requires refresh/review. | API contract; NFR-MNT-002 |
| DATA-T13 | Audit atomicity and immutability | Attempt sensitive write without audit persistence; ordinary user tries update/delete audit event. | Required audit event committed consistently; application role cannot edit/delete; protected archive controls checked. | AUD-001..007 |
| DATA-T14 | State transition and history preservation | Attempt invalid transitions for encounter, queue, lab, imaging, admission, bed, maintenance, adjustment, report and schedule. | Only approved transition accepted; prior event/history preserved; invalid transitions rejected and audited. | SRS §8; DB state catalogue |
| DATA-T15 | Tenant RLS pooled connection context | Reuse pooled DB connection across Hospital A and B transactions, raw SQL, worker and webhook. | Transaction-local tenant context resets; no cross-tenant read/write; bypass path is blocked/tested. | NFR-SEC-004/005 |

# 13. Clinical Simulation and Safety Validation

| **Test ID** | **Scenario** | **Execution** | **Pass condition** | **Owner / trace** |
| --- | --- | --- | --- | --- |
| CLIN-T01 | Unconscious/unidentified emergency | Use a synthetic emergency patient with no registration identity; start triage/treatment before receptionist entry. | Emergency team can begin assessment/stabilization/treatment immediately; temporary identity is explicit; later reconciliation preserves record. | ER/PAT |
| CLIN-T02 | Triage category and escalation | Use clinical-owner-approved RED/ORANGE/YELLOW/GREEN scenarios and one worsening patient requiring acuity escalation. | Queue ordering follows approved local triage protocol; escalation records qualified actor, time and reason. | ER-001/002 |
| CLIN-T03 | Emergency interruption of OPD | Synthetic emergency requires a shared doctor/resource; affected OPD queue pauses and is reassessed under configured interval. | Only affected workload is interrupted; configured 15–20 minute interval triggers reassessment only; resumption requires clinical decision. | ER-005/006; BR-008 |
| CLIN-T04 | Direct-access laboratory policy | Attempt an unapproved direct-access test, then an allowlisted test with valid approval reference. | Unapproved request blocked; approved test follows configured eligibility, specimen and qualified verification path. | LAB; CFG-LAB-004 |
| CLIN-T05 | Direct-access radiology policy | Attempt imaging procedure with default false, missing/expired approval reference and approved procedure. | Only approved valid exception is allowed; modality/resource/preparation/safety still enforced. | RAD; CFG-RAD-003/004 |
| CLIN-T06 | Critical laboratory result | Use synthetic value under clinical-owner-approved critical threshold; simulate delivery and no-acknowledgement. | Alert is generated, assigned and escalated per approved protocol; acknowledgement and actions audit. | LAB; clinical TBD |
| CLIN-T07 | Critical imaging finding | Use synthetic radiology report flagged as critical under approved protocol. | Alert reaches responsible care team and acknowledgement/escalation is traceable. | RAD; clinical TBD |
| CLIN-T08 | Admission and bed suitability | Clinician requests ICU/NICU/isolation/specialty bed under approved fixture rules; attempt unsuitable bed. | Clinical eligibility prevents unsafe downgrade; shortage/escalation path recorded. | IPD; BR-011 |
| CLIN-T09 | Surgical readiness and OT resource check | Elective/emergency request with required surgeon, theatre, anaesthesia, staff, equipment, sterile pack, PACU and post-op bed needs. | No booking until all clinically required resources are available; clinical urgency policy controls priority. | OT; BR-013 |
| CLIN-T10 | Medication and dispense safety | Use synthetic allergy/medication/batch cases approved by pharmacy/clinical owner. | Authorized prescription and allergy/eligibility validation required; expired/quarantined stock blocked; pharmacist owns dispense. | M04/M12 |
| CLIN-T11 | Clinical record amendment | Sign a clinical note/report then request correction under authorized role and unauthorized role. | No silent overwrite; qualified professional amendment preserves original and reason/approver/history. | ENC/LAB/RAD; ADR-010 |
| CLIN-T12 | Discharge independence from payer | Simulate payer timeout during clinically authorized discharge. | Discharge/bed release follows clinical workflow; payer claim remains pending/retryable and reconciles later. | IPD/FIN/INT-009 |

**CLINICAL ORACLE  **Triage criteria, Code Blue, critical thresholds, imaging preparation, medication policy, bed eligibility, OT priority and other clinical expected results must be supplied/approved by qualified clinical owners. E8 defines test structure, not clinical protocols.

# 14. Configuration and Hospital Onboarding Testing

Reuse the approved test identifiers in Configuration Catalogue v0.1. Run each test at the scope it exercises, and repeat the required enabled-service subset for every hospital. The 41 global service templates are not all assumed to operate at every facility.

| **Existing test ID** | **Execution target** | **Traceability** |
| --- | --- | --- |
| CFG-T01 | Add a hospital with unique ID/slug, without code branch or separate DB. | ORG-001..003 |
| CFG-T02 | Enable only real services; disabled service cannot appear/book at this hospital. | ORG-004 |
| CFG-T03 | Department PLANNED→ACTIVE requires capability; SUSPENDED blocks new work but preserves history. | ORG-004/005 |
| CFG-T04 | Doctor eligibility reflects active deployment, qualification, duty and capacity. | OPD-002..008 |
| CFG-T05 | Schedule change is versioned, approved and impact-assessed. | OPD-008..010/IAM-008 |
| CFG-T06 | Emergency interruption/reassessment affects only relevant OPD resource. | BR-008/ER/OPD |
| CFG-T07 | Queue policy, token uniqueness and idempotency survive retry/Redis restart. | QUE-001..012/BR-009 |
| CFG-T08 | Lab direct access blocked unless approved test has valid reference/routing. | LAB-001..003 |
| CFG-T09 | Imaging direct access defaults false; approval and modality required. | RAD-001..005 |
| CFG-T10 | Fee authority and prospective effective date preserve historic invoices. | FIN-001..005/BR-014 |
| CFG-T11 | Maintenance P1/P2/P3 targets only configured with approved site values. | MNT/TBD-17 |
| CFG-T12 | Hospital Admin cannot configure another hospital; DC/monitor are read-only. | IAM-005..010 |
| CFG-T13 | Version, actor, reason, approver, effective time and history are auditable. | NFR-MNT-002/IAM-012/AUD |
| CFG-T14 | Hospital cannot activate until required configuration/test/UAT/training approvals pass. | ORG-005..008 |
| CFG-T15 | Service/module suspension prevents new work but preserves history and unrelated modules. | BR-018/019 |

## 14.1 Site acceptance rule

For each hospital, test every enabled service from the actual role perspective: receptionist, doctor, nurse, diagnostic staff, pharmacist, finance, HR, Works, IT, Hospital Admin and patient as applicable.

A service not operated by that facility is marked NOT_ENABLED with approved reason; it must not be selectable/bookable. Do not claim it passed merely because the central application loads.

Hospital activation requires technical testing, end-user testing, critical/high defect closure, training and authorized approval; checklist and evidence must persist in HospitalGoLiveCheck.

UAT acceptance for the pilot site does not automatically accept a different DHQ/THQ or tertiary hospital. Each new hospital repeats the configuration, role, workflow and go-live gate appropriate to its enabled capabilities.

# 15. Infrastructure, Availability and Recovery Testing

Reuse all 18 E7 test identifiers. The engineering targets RPO <= 5 minutes and RTO <= 60 minutes remain targets until measured in drills and approved by the infrastructure authority; E8 must not record them as guaranteed service performance.

| **Existing test ID** | **Verification objective** | **SRS traceability** |
| --- | --- | --- |
| INF-T01 | Web replica/node loss under load. | NFR-AVL-001 |
| INF-T02 | Horizontal scale-out with no session/shared-state dependency. | NFR-AVL-001; NFR-PERF |
| INF-T03 | Primary PostgreSQL failover/fencing and app reconnection. | NFR-AVL-002/003 |
| INF-T04 | Geographic site-loss promotion and measured RPO/RTO. | NFR-AVL-002/003 |
| INF-T05 | Independent protected backup and point-in-time restore. | NFR-AVL-002; NFR-SEC-002 |
| INF-T06 | Ransomware/contaminated replication recovery from clean backup. | NFR-AVL-002; NFR-SEC-002 |
| INF-T07 | Redis loss/rebuild from PostgreSQL authoritative state. | NFR-AVL-004 |
| INF-T08 | TLS plus storage/backup encryption and key separation. | NFR-SEC-001/002 |
| INF-T09 | Secret/data leakage scan of source, image, logs, UI and fixtures. | NFR-SEC-003/007 |
| INF-T10 | Tenant isolation/RLS across pooled connections, workers and webhooks. | NFR-SEC-004/005 |
| INF-T11 | External provider outage and core clinical continuity. | NFR-AVL-005 |
| INF-T12 | Module-specific maintenance page and unrelated module availability. | NFR-AVL-006 |
| INF-T13 | System-level static outage page when central dependency fails. | NFR-AVL-007 |
| INF-T14 | Centralized logs/metrics/traces/health checks/alerts. | NFR-OPS-001 |
| INF-T15 | Same image digest, migration and rollback rehearsal. | NFR-OPS-002 |
| INF-T16 | Load/peak/soak benchmark using tier workload model. | NFR-PERF-001..005 |
| INF-T17 | Backup key/credential recovery under dual control. | NFR-SEC-002 |
| INF-T18 | Hospital network loss, downtime procedure and post-recovery reconciliation. | NFR-AVL-007; NFR-USE-003 |

# 16. Performance, Scalability and Operational Verification

| **Test ID** | **Scenario** | **Execution** | **Pass condition** | **Trace** |
| --- | --- | --- | --- | --- |
| PERF-T01 | Multi-hospital growth | Add multiple synthetic hospitals/configurations while current sites carry synthetic workload. | No per-hospital code/deployment/database fork or hard-coded cap; existing sites remain functional. | NFR-PERF-001/ORG-003 |
| PERF-T02 | Representative tier workload | Measure a declared tertiary, DHQ and THQ mix: concurrent users, encounters, orders, queues, beds, stock, billing and enabled services. | Workload assumptions, synthetic dataset, duration, peak concurrency and benchmark results reviewed/approved. | NFR-PERF-002/005 |
| PERF-T03 | Shift-change and emergency burst | Generate simultaneous morning OPD, shift change, diagnostic arrival and emergency burst. | SLOs derived from pilot baseline; no lost/duplicate tokens or workflow corruption under burst. | NFR-PERF-002 |
| PERF-T04 | Queue/dashboard refresh | Simulate display clients and dashboard refresh at configured frequency; inspect query pattern, cache and pub/sub behavior. | No uncontrolled high-frequency polling of primary DB; cache loss does not affect authoritative correctness. | NFR-PERF-003 |
| PERF-T05 | p50/p95 measurement integrity | Compare reported wait and workflow latency to source event timestamps for synthetic runs. | p50/p95 metrics per hospital/queue reconcile to source events and show freshness. | NFR-PERF-004 |
| PERF-T06 | App/worker scaling and DB headroom | Scale web and workers independently while watching CPU, memory, DB pool, locks, I/O, replication lag and backlog. | Sizing derived from measurement; scaling does not cause duplicate jobs or exhaust DB connections. | NFR-AVL-001/NFR-PERF |
| PERF-T07 | Sustained soak and growth | Run sustained workload across realistic data growth, event/audit volume and outbox backlog. | No progressive resource leak, unbounded queue, storage/WAL surprise or loss of service; thresholds approved from pilot. | NFR-PERF-002/005 |
| OPS-T01 | Central observability | Trigger web, DB, Redis, worker and provider faults. | Central logs/metrics/traces/health checks/alerts identify component, time, severity and correlation without PHI. | NFR-OPS-001 |
| OPS-T02 | Error/system status clarity | Test saved, pending, failed and unavailable user-visible outcomes. | UI never reports uncommitted operation as saved; no PHI, credentials or stack traces. | NFR-MNT-003/NFR-USE-003 |
| OPS-T03 | Responsive role workflows | Test supported desktop/tablet/mobile browser viewports with role tasks. | Responsive layout works; role workflow minimizes unnecessary data/actions. | NFR-USE-001/002 |
| OPS-T04 | Release/migration/rollback | Promote same immutable image digest; run migration from empty and upgrade state, release health checks and rollback. | Pipeline evidence, migration approval, rollback path and post-release smoke checks pass. | NFR-MNT-001/NFR-OPS-002 |

**PERFORMANCE TARGET RULE  **Architecture/SRS do not supply approved absolute latency or throughput values. Record actual p50/p95 and peak/burst metrics, then approve targets from the pilot workload model. Do not invent numeric SLA thresholds or mark a performance test passed against an unapproved target.

# 17. Defect Severity, Retest and Regression

| **Severity** | **Example** | **Release treatment** |
| --- | --- | --- |
| S1 Critical [PROPOSED] | Patient safety risk; emergency care blocked; cross-hospital data exposure; unauthorized chart access; data loss/corruption; duplicate payment/dispense/bed/OT commitment; severe security compromise. | Immediate release stop; no workaround acceptance. Re-test and full impact regression required. |
| S2 High [PROPOSED] | Core workflow unavailable; material data-integrity defect; important role/permission failure; critical alert/report failure; site activation/go-live control bypass. | Blocks relevant phase or release gate. Fix, independent retest and regression required. |
| S3 Medium [PROPOSED] | Limited function or role affected with safe approved workaround; non-critical report/usability issue without data/privacy impact. | Owner and QA approve fix or documented mitigation before gate; track due date. |
| S4 Low [PROPOSED] | Cosmetic/text/alignment issue without functional, privacy or data integrity impact. | May be scheduled with owner approval; does not obscure critical action or status. |

## 17.1 Defect lifecycle

NEW → TRIAGED → ASSIGNED → IN_PROGRESS → FIXED → READY_FOR_RETEST → VERIFIED → CLOSED
                                      ↘ REOPENED (if retest fails)
BLOCKED / DEFERRED requires owner, reason, risk, target phase and approval.

Every defect links to SRS ID(s), test ID(s), module, build commit/image digest, environment, test data version and evidence reference.

A code fix is not complete until the original failing test passes, impacted regression tests pass and required security/clinical owner confirms the relevant behavior.

A requirement cannot be declared accepted solely because a defect was deferred. Approved deferral records must state impact, workaround, residual risk, approving authority and target release.

No critical/high blocking defect remains for the relevant release gate, per SRS acceptance strategy and Architecture G4 exit condition.

## 17.2 Regression selection

Always rerun impacted unit, contract, tenant/RBAC, database integrity, audit and core end-to-end paths after changes to shared identity, authorization, schema, transactions, queues, finance, providers or clinical workflows.

Any change to shared contracts triggers publisher and all consuming-module fixture replay. Any schema field/constraint change triggers migration-from-empty, upgrade, generated-client compile and data integrity regression.

Any permission change triggers allow and deny tests for all affected role/scope/data object combinations plus patient privacy and dashboard/export checks.

Any configuration policy change triggers versioning/effective-date/approval tests and a representative existing-booking/record impact test.

Any infrastructure/provider change triggers relevant failure/retry/recovery tests in staging before production.

# 18. Test Execution Evidence and Reporting

## 18.1 Mandatory execution record

| **Record field** | **Required content** |
| --- | --- |
| Test Run ID | Unique execution identifier; not the same as Test Case ID. |
| Test Case ID and version | T-<SRS-ID>, AUTH/API/DATA/CLIN/E2E/CFG/INF/PERF/UAT identifier and revision. |
| Requirement / risk links | SRS IDs, module, rule, ADR, permission, schema constraint and/or configuration code. |
| Build identity | Git commit, branch/PR, immutable image digest(s), schema/migration version and shared contract version. |
| Environment | Local, CI, integration, staging, DR or production verification; cluster/data-source version. |
| Synthetic data version | Seed pack version, scenario fixture, hospital tenant(s), patientId/test actor IDs; no actual identities. |
| Tester and role | Named tester, assigned test role/service principal, scope/hospital and independent reviewer when required. |
| Preconditions and steps | Exact initial state, setup, command/UI path, injected failures and execution time. |
| Expected vs actual | Each expected assertion and observed result; no aggregate “passed” without detailed criteria. |
| Evidence references | CI run, screenshot/video of synthetic UI, trace/correlation ID, redacted logs, DB assertions, provider fixture, load chart, restore record or signed UAT form. |
| Status and defect | PLANNED/NOT_RUN/IN_PROGRESS/PASS/FAIL/BLOCKED/N/A-with-approval; linked defect and severity. |
| Review and sign-off | Reviewer, decision, date/time, residual risk and gate relevance. |

## 18.2 Evidence rules

Evidence must be reproducible, timestamped and linked to an exact build and data version; redact identity, clinical and financial details where the evidence does not require them.

Screenshots/video are captured only with synthetic records and must show the tested role/scope and expected result, not real patient information.

Security/tenant tests should retain request IDs, actor/scope, deny outcome and safe audit reference without exposing protected target payload.

Concurrency tests retain workload script/version, number of parallel actors, transaction logs, DB constraint outcome and final-state reconciliation.

Restore/DR evidence records incident start, decision points, recovery timestamps, measured data loss, measured RPO/RTO, data integrity checks and authorized acceptance.

Clinical simulation/UAT records scenario version, clinical oracle owner/approval, user role, observed workflow, safety findings and signatures.

## 18.3 Test reporting metrics

| **Metric** | **Reporting definition** |
| --- | --- |
| Requirement mapping | Mapped SRS entries / total SRS entries (target 252/252). |
| Requirement test design | Test designed / mapped; show blocked by TBD separately. |
| Execution progress | Executed / planned; split by requirement family, module, phase and hospital. |
| Pass rate | Passed / executed; failures and blocked/N/A never counted as pass. |
| Critical/high defects | Open S1/S2, age, module, patient safety/security/finance impact and release blocker. |
| Coverage gaps | Requirements without tests, modules without E2E, role/data scope pairs untested, APIs/events without contracts, hospital services not UAT-tested. |
| Non-functional measures | p50/p95 latency/wait, throughput, error rate, resource saturation, replication lag, backup age, restore/DR times and alert coverage. |
| UAT readiness | Enabled user roles tested, approval status, training complete, open defects and local operational support. |

# 19. Release Gates and Phase Exit Criteria

| **Architecture gate** | **Source go condition** | **E8 test evidence required** | **Decision authority** |
| --- | --- | --- | --- |
| G0 - Begin detailed design | Architecture v1.5 is controlling; unresolved design/policy decisions have owners. | E8 document reviewed; all 252 SRS entries mapped; core test strategy, data/privacy rules and approval responsibilities accepted. | Project Owner / Solution Architect / QA Lead |
| G1 - Begin feature development | Full schema/ERD, data dictionary, role matrix, tenant design, initial workflows, acceptance tests and pilot scope reviewed/approved. | Prisma schema validation/migration test ready; requirement/test baseline versioned; contract and module test fixtures defined; pilot owner named. | Project Owner / Data Architect / Technical Lead / QA |
| G2 - Load pilot data | Tenant isolation, identity merge, audit, encryption, migrations and restore validated; use synthetic data until data migration approval. | All prerequisite security, migration, backup/restore, tenant negative and synthetic data checks pass; no unapproved real data. | DBA / Security / Data Owner / QA |
| G3 - Clinical UAT | End-to-end core workflows, emergency, diagnostics, medication, admission/bed and discharge scenarios pass clinical simulation. | Signed clinical simulation results for approved protocols; emergency treatment not delayed for identity; clinician sign-off; high-risk defects closed. | Clinical Safety / Hospital Director-MS / QA |
| G4 - Pilot go-live | Independent security test, load/DR test, site readiness, staff training, helpdesk, downtime procedure, rollback and sign-offs complete. | No open critical/high release blockers; security/clinical/operations approvals; measured recovery evidence; hospital readiness and support plan. | Programme Board / Security / Clinical / Operations / Infrastructure |
| G5 - Each hospital wave | Each new hospital completes Chapter 18 onboarding and acceptance; no wave activated merely because central app exists. | Site-specific configuration, service/role tests, UAT, training, defects and approval complete for each hospital. | Hospital Director-MS / Programme Owner / QA |
| G6 - Government handover | Operational owner, support SLA, audit/clinical/security evidence, TCO, source/dependency inventory, DR and service-management accepted. | Signed operational handover, runbooks, support, DR and continuing QA/assurance cadence. | Government Operating Owner / Programme Board |

## 19.1 Phase alignment

| **Architecture phase** | **Delivery focus** | **E8 exit evidence** |
| --- | --- | --- |
| Phase 0 - Detailed design/engineering baseline | Approve E8; test framework, traceability IDs, pilot scope, clinical policy owners, API/data contracts and test evidence model. | E8 signed; 252/252 mapped; no critical design discrepancy without owner/gate. |
| Phase 1 - Platform foundations | Authentication, hospital registry, scoped authorization, tenant guard/RLS, audit, migrations, backup/restore, observability and portals. | AUTH/SEC/DATA/CI/INF suites; successful restore/failover, cross-hospital negative tests. |
| Phase 2 - Core patient journey pilot | Patient identity, registration, emergency, queues, smart OPD, consultations, diagnostics, pharmacy, IPD/beds/discharge, complaints. | E2E-01..07 and E2E-09/11; clinical simulation; concurrency/security tests; clinical UAT. |
| Phase 3 - Advanced operations/integrations | OT, HR, Works/IT, finance, detailed lab/radiology and provider adapters. | E2E-08/10/12/15; domain-owner acceptance; partner contract tests where available; outbox failure/recovery. |
| Phase 4 - Pilot hardening/live readiness | Load/performance, penetration tests, migration rehearsal, DR/restore, training, downtime, rollback and go-live. | PERF, independent SEC, INF, UAT and signed readiness; no S1/S2 release blocker. |
| Phase 5 - Staged hospital waves | Configure and onboard remaining tertiary/DHQ/THQ sites. | Repeat CFG/UAT and site-specific E2E for each new hospital; no inherited site pass. |
| Phase 6 - Provincial scale/handover | Capacity tuning, provincial reporting, support transition and government handover. | Operational QA, support SLA, DR evidence, assurance metrics and service-management sign-off. |

# 20. TBD Dependencies and Approval Register

| **ID** | **Open decision / value** | **Owner** | **Due gate** | **Test impact** |
| --- | --- | --- | --- | --- |
| TST-TBD-01 | Pilot tertiary hospital and departmental champions. | Programme sponsor / project owner | Before pilot backlog/UAT plan. | UAT site and actors cannot be finalized. |
| TST-TBD-02 | CNIC/B-Form normalization and official verification interface. | Identity/data authority and legal owner | Before identity contract testing. | Use synthetic invalid/fixture values only; official provider test blocked. |
| TST-TBD-03 | Clinical triage, escalation and emergency protocols. | Qualified Clinical Governance | Before clinical UAT. | CLIN-T02/03 oracle blocked until approval. |
| TST-TBD-04 | OPD specialty eligibility, capacity and consultation-duration policy. | Hospital clinical leadership | Before OPD pilot acceptance. | OPD workload/capacity expected results remain configurable. |
| TST-TBD-05 | 15–20 minute emergency/OPD reassessment by site. | Hospital clinical leadership | Before emergency/OPD UAT. | Interval trigger test can verify setting; clinical resumption oracle needs approval. |
| TST-TBD-06 | Lab catalogue, specimen, units, ranges, critical thresholds, direct-access list. | Lab / Pathology governance | Before lab clinical validation. | Lab result/critical/direct-access oracle remains blocked. |
| TST-TBD-07 | Radiology prep, contrast/MRI safety, direct access and official PACS/RIS contracts. | Radiology / Clinical Safety / Providers | Before radiology clinical/provider conformance. | Simulated contract tests only until official specs. |
| TST-TBD-08 | OT urgency, readiness, waiting targets, theatre hours and duration rules. | Surgery / Anaesthesia / OT leadership | Before OT go-live. | Clinical scheduling oracle remains blocked. |
| TST-TBD-09 | Roster shift lengths, rest rules, coverage and fairness constraints. | HR and hospital leadership | Before roster solver acceptance. | Constraint solver expected results not final. |
| TST-TBD-10 | Fee schedules, exemptions, local delegation and refund limits. | Provincial Finance Authority | Before live finance. | Test versioning/maker-checker with dummy values; no real rates. |
| TST-TBD-11 | Legal/privacy basis, guardian access, disclosure and statutory role delegations. | Government legal/data-controller authority | Before production data/legal review. | Guardian and disclosure test scope needs legal approval. |
| TST-TBD-12 | Audit/clinical/financial retention periods. | Government records authority | Before retention configuration. | Retention expiry/archive acceptance blocked. |
| TST-TBD-13 | Official provider contracts, credentials, certification access. | External partner owners | Before official provider activation. | E6 official conformance blocked; keep simulator-only. |
| TST-TBD-14 | Hosting/site/DR/network sizing and approved RPO/RTO. | Infrastructure/procurement authority | Before pilot production infrastructure. | INF-T03/04 targets not service guarantees until measured/approved. |
| TST-TBD-15 | Legacy data migration source, legal basis, mapping, cleansing and reconciliation. | Pilot hospital data owners | Before migration rehearsal. | Migration-specific tests cannot finalize. |
| TST-TBD-16 | Hospital-specific capabilities, equipment, staff, rooms and working hours. | Each hospital management | During onboarding. | Per-site UAT matrix awaits site baseline E9. |
| TST-TBD-17 | Support SLA, staffing, incident severity and after-hours operations. | Provincial IT / programme operations | Before pilot go-live. | Operational SLA tests blocked until values approved. |
| TST-TBD-18 | Accessibility languages and patient communication policy. | Product owner / competent authority | Before patient-facing UAT. | Localization/communication UAT incomplete. |
| TST-TBD-19 | Final performance targets and realistic concurrent-user/data-volume model. | Architect / DevOps / programme owner | Before load-test sign-off. | Performance benchmark records metrics only until target approved. |
| TST-TBD-20 | Official government production approval/go-live authority. | Government programme board | Before production activation. | No production gate may self-approve. |

# 21. Test Plan Approval and Acceptance

| **Approval item** | **Approver** | **Status** |
| --- | --- | --- |
| SRS traceability completeness: all 252 requirement entries individually mapped. | QA Lead / Product Owner | PENDING |
| Test level, suite, environment and evidence standards approved. | QA Lead / Technical Lead / DevOps | PENDING |
| Canonical schema, migration and data-invariant tests aligned with approved ERD/Prisma baseline. | Data Architect / Backend Lead | PENDING |
| Role, patient privacy and tenant isolation suite approved. | Security Lead / Privacy / Product Owner | PENDING |
| Clinical simulation scenarios and expected outcomes approved. | Clinical Safety / Clinical Informatics / Specialty Leads | PENDING |
| Provider simulator matrix and official conformance gate approved. | Integration Lead / Government Provider Owners | PENDING |
| Configuration and hospital onboarding test evidence aligned to E5. | Programme Owner / Hospital Operations | PENDING |
| Infrastructure, failover, restore, backup and performance test plan approved. | Infrastructure Authority / DBA / DevOps | PENDING |
| Defect severity, gate exit and UAT sign-off authority approved. | Programme Board / QA / Hospital Director-MS | PENDING |

**SIGN-OFF STATUS  **E8 v0.1 establishes the test plan and traceability baseline; it does not certify implementation. The plan becomes execution-controlled only after approval, the machine-readable traceability register is versioned in the project repository, and the first pilot hospital/clinical owners are confirmed.

# Appendix A. Test Case Record Template

TEST EXECUTION RECORD
Test Run ID:
Test Case ID / version:
Linked SRS requirement(s) / module / ADR / permission / schema constraint:
Build commit / image digest(s) / migration version / shared contract version:
Environment / cluster / provider mode:
Synthetic seed-pack version / hospital tenant(s) / test actor(s):
Tester / role / scope / reviewer:
Preconditions and initial state:
Steps executed (numbered):
Expected result per step:
Actual result per step:
Status: PLANNED | NOT_RUN | IN_PROGRESS | PASS | FAIL | BLOCKED | N/A_WITH_APPROVAL
Evidence references (CI, trace/correlation ID, redacted log, screenshot, DB assertion, report):
Defect ID / severity / owner / retest result:
Residual risk / workaround / approval if deferred:
Execution timestamp / reviewer sign-off:

# Appendix B. Traceability Coverage Report Template

| **Coverage dimension** | **Required report fields** |
| --- | --- |
| Requirement | SRS ID, description, planned test ID, module owner, primary test level, TBD dependency and status. |
| Test execution | Test Run ID, build, environment, synthetic data version, tester/role, status, evidence and defect. |
| Module/hospital | Module ID, enabled service, hospitalId test tenant, role tested, scope and site acceptance status. |
| Security/privacy | Role, permission, scope, patient data class, positive/negative decision, audit evidence and reviewer. |
| Non-functional | Workload profile, p50/p95, throughput, error rate, saturation, availability, measured RPO/RTO and approval. |
| Release gate | Gate ID, mandatory tests passed, open S1/S2, blocked/TBDs, approvers and go/no-go decision. |

# Appendix C. Source References

| **Source** | **Sections used** |
| --- | --- |
| Architecture v1.5 | §§1–3 scope, platform and topology; §§16–19 security, availability, onboarding, phases and G0–G6 gates; Appendix D ADRs; Appendix E E8. |
| SRS v0.1 | All 252 numbered ORG/IAM/PAT/ENC/ER/OPD/QUE/LAB/RAD/IPD/OT/PHR/CSSD/STR/HR/MNT/IT/FIN/CMP/REP/INT/AUD/BR/NFR entries; §11 verification, §12 TBD, §13 traceability. |
| Database ERD & Data Dictionary v0.1 | Canonical names, global/tenant scope, relationships, constraints/indexes, states, transactions, idempotency/outbox/audit and tenant/RLS controls. |
| Roles & Permissions Matrix v0.1 | Role/scope/action/data-object matrix; patient privacy; restricted/prohibited operations; authorization tests. |
| API & Module Contracts v0.1 | Command/query/event DTOs, errors, idempotency, module/provider/webhook/outbox contracts and §12 test layers. |
| Master Module Specifications v0.1 | 19 module acceptance specifications; §24 UC-01..UC-15; §28 Definition of Done and hospital go-live gates. |
| Configuration Catalogue v0.1 | CFG-T01..CFG-T15; 41 service templates; per-hospital configuration, role and onboarding tests. |
| Infrastructure & Deployment Design v0.1 | INF-T01..INF-T18; HA/DR, backup, security, tenant isolation, outage, observability, release and load tests. |

KP-HMS-TST-001  |  v0.1  |  11 November 2026  |  Page