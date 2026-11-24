**KP PROVINCIAL HMS  |  DELIVERY BACKLOG**

KP PROVINCIAL HOSPITAL MANAGEMENT SYSTEM

**DELIVERY**
**BACKLOG**

Prioritised epics • implementation stories • dependencies • acceptance criteria • sprint sequence • Definition of Done

| **DOCUMENT STATUS  │  VERSION 0.1** Working engineering backlog derived from Architecture v1.5 and the current project baselines. It is prepared for product, architecture, clinical, security and module-owner review. It is not a signed MVP, a committed delivery schedule, proof of implementation, or authorization for production use. |
| --- |

| **Control** | **Value** |
| --- | --- |
| Document ID | KP-HMS-DEL-001 |
| Version / date | v0.1 / 11 November 2026 |
| Deliverable | Architecture Appendix E — E11 Delivery Backlog |
| Controlling architecture | KP Provincial HMS Final Architecture v1.5 |
| Requirements baseline | KP Provincial HMS SRS v0.1 (252 numbered entries) |
| Functional baseline | Master Module Specifications v0.1 (19 modules; 41 service capabilities) |
| Supporting baselines | Database ERD/Data Dictionary; Roles & Permissions Matrix; API & Module Contracts; Configuration Catalogue; E7; E8; E9; E10 handoff |
| Primary audience | Programme Sponsor, Product Owner, Solution Architect, module owners, developers, QA, Clinical Safety, Security, DevOps and pilot-hospital representatives |

Prepared from project files available on 11 November 2026. Owner approval and backlog refinement are required before sprint commitment.

# Document control and reading guide

| **Control** | **Rule** |
| --- | --- |
| Purpose | Translate the approved architecture and SRS into prioritised, owned, dependency-aware implementation work with demonstrable acceptance evidence. |
| Status language | All story statuses begin as Proposed / Not Started unless the delivery team records a verified implementation state. Creating a document does not complete a software story. |
| Priority | P0 = safe start or release-gate blocker; P1 = required for the initial pilot baseline; P2 = later-wave or lower-priority capability that remains in scope unless formally changed. |
| Scope principle | All SRS requirements remain baseline scope unless a documented authority approves deferral, exclusion or change. Release order does not remove scope. |
| Estimate policy | No story points, person-days or delivery dates are invented. Estimate after owners refine acceptance criteria, confirm dependencies and establish team capacity/velocity. |
| Authority | Project owner/product owner controls priority and scope; clinical, privacy/legal, security, finance and government/provider owners approve decisions in their domains. |
| Change control | Changes to entities, fields, roles, permissions, APIs, events, workflows or acceptance tests require a tracked impact analysis and coordinated updates. |

# Executive summary

This backlog contains 64 proposed implementation stories grouped into 16 epics. It follows the module build dependency order in Master Module Specifications v0.1 and the delivery gates in Architecture v1.5. No story is represented as implemented or passed.

| **READINESS RULE** Complete the G0 recovery and approval gate before feature coding. The authoritative Prisma schema (E2), shared contract freeze, tenant/access controls and reproducible migrations are critical path prerequisites. Downstream modules may use approved contract fixtures while upstream components are being built, but may not invent alternate field names, DTOs or write paths. |
| --- |

# 1. Scope and architecture guardrails

One centrally operated modular monolith, one shared PostgreSQL schema/cluster and one codebase. The 19 modules are ownership boundaries, not independently deployed microservices.

Hospital-specific departments, services, schedules, capacity, fees and resources are configuration data. The 41 departmental/service capabilities are not 41 applications or code branches.

PostgreSQL is authoritative for patient identity, encounters, queue tokens, beds, stock, finance, audit and workflow state. Redis is rebuildable acceleration, not the system of record.

Use canonical names and field shapes from the Database ERD/Data Dictionary. The permanent patient key is patientId; hospital-owned rows use hospitalId; staff deployments use staffDeploymentId.

Server Actions, workers and webhook handlers use the same server-side domain command layer, authorization, tenant context, validation, audit, idempotency and outbox controls.

No initial physical-kiosk hardware or kiosk-specific offline workflow. Hospital downtime procedures are distinct from pretending that an offline write succeeded.

Official NADRA, payer, PACS/LIS/RIS, messaging or other provider contracts are not invented. Use SIMULATED fixtures until competent providers supply specifications, credentials, approvals and conformance access.

Clinical policy and triage decisions belong to qualified clinical authorities. The software must not infer or autonomously approve clinical protocols.

# 2. Baseline documents and status

| **Baseline / deliverable** | **Current working status** | **Backlog treatment** |
| --- | --- | --- |
| E1 — Master Database ERD & Data Dictionary v0.1 | Draft exists | Canonical logical naming and relationship baseline; schema still requires E2 implementation and validation. |
| E2 — Authoritative Prisma Schema | Remaining | P0 critical path; must compile, migrate from empty DB and pass tenant/relational tests. |
| E3 — Roles & Permissions Matrix v0.1 | Draft exists | Review and approve before enforcing permission grants. |
| E4 — Master Module Specifications v0.1 | Draft exists | Controls 19 module boundaries, dependencies and module DoD; approval remains required. |
| E5 — Configuration Catalogue v0.1 | Draft exists | Use service templates and configuration governance; site-specific values require evidence. |
| E6 — API & Module Contracts v0.1 | Draft exists; not frozen | Review internal contracts and fixtures; official provider conformance remains external dependency. |
| E7 — Infrastructure & Deployment Design v0.1 | Draft exists | Provision, rehearse and evidence the design; document existence is not hosting readiness. |
| E8 — Testing & Traceability Plan v0.1 | Draft exists | 252 requirements are mapped to planned tests; execute tests and capture results. |
| E9 — Pilot Site Baseline v0.1 | Dossier exists; site not selected/surveyed | Select one tertiary site and complete the evidence-backed survey. |
| E10 — Synthetic Data Pack | Reported prepared and validated in prior work; artifact not independently located in Library during this turn | Verify package manifest, schema version, deterministic identifiers and environment guards before CI/staging use. |
| E11 — Delivery Backlog | This document v0.1 | Requires Product Owner and architecture/module-owner refinement and approval. |

The project tracker reviewed for this backlog is an earlier snapshot. It records 21 architecture blockers, including 11 P0, as open at the time it was prepared. The project-control owner must refresh every status and exit-evidence link before treating any blocker as current or closed.

# 3. Backlog conventions

| **Field** | **Meaning / rule** |
| --- | --- |
| Story ID | Stable identifier used across backlog, code issue, PR, test and release evidence. |
| User story | Outcome framed as a user or system actor need, not merely a technical task title. |
| Acceptance criteria | Observable conditions that must all be met before the story is accepted; tests must cover positive, negative and failure paths as relevant. |
| Priority | P0, P1 or P2 as defined above. Reprioritisation requires Product Owner rationale and impact review. |
| Owner | Accountable role. Assign a named person only in the live project tracker after authority and capacity are confirmed. |
| Dependencies | Upstream stories, approvals, documents or external prerequisites that must be satisfied before the story is Ready. |
| Status | Proposed, Ready, In Progress, Blocked, In Review, Accepted, Deferred (approved). Never infer Accepted from a document draft. |
| Evidence | PR/build, migration, tests, clinical/security review, approval record, site survey, or gate decision appropriate to the story. |

# 4. Epic register

| **Epic** | **Outcome** | **Priority** | **Accountable owner** |
| --- | --- | --- | --- |
| EP-00 | Programme governance and G0 closure | P0 | Product Owner / Programme Sponsor |
| EP-01 | Authoritative database and migrations | P0 | Data Architect / Backend Lead |
| EP-02 | Shared platform, identity and access | P0 | Technical Lead / Security Lead |
| EP-03 | Hospital registry and configuration | P1 | Hospital Operations / Product Owner |
| EP-04 | Patient identity and access | P1 | Patient Identity Owner |
| EP-05 | Encounter and front-door workflows | P1 | Clinical / OPD / Queue Owners |
| EP-06 | Diagnostics and inpatient core | P1 | Diagnostics / IPD Owners |
| EP-07 | OT and surgical waiting list | P1 | OT / Clinical Owners |
| EP-08 | Pharmacy, stores and CSSD | P1/P2 | Pharmacy / Stores / CSSD Owners |
| EP-09 | HR and workforce operations | P1 | HR Owner |
| EP-10 | Works, assets and IT operations | P1 | Works / IT Operations |
| EP-11 | Finance, fees and payer | P1 | Finance Owner |
| EP-12 | Complaints, integrations, audit and reporting | P1 | Compliance / Integration / Reporting Owners |
| EP-13 | Test execution and quality evidence | P0/P1 | QA / Clinical Safety / Security |
| EP-14 | Infrastructure and production operations | P0/P1 | DevOps / DBA / Security |
| EP-15 | Pilot site readiness and go-live | P0/P1 | Programme Board / Hospital Director |

# 5. Detailed implementation stories

The story cards below are the initial delivery backlog. Their acceptance criteria are intentionally specific enough for refinement and test design, but they do not replace clinical, legal, finance, security or government policy approval.

## EP-00 — Programme governance and G0 closure

### GOV-01  |  Freeze pilot MVP, scope and exclusions

**Priority: **P0   |   **Owner: **Product Owner + Programme Sponsor

**Dependencies: **Sponsor appointment; E9 candidate decision inputs

**User story: **As the programme sponsor, I need one signed pilot scope so delivery teams build a testable first release rather than an uncontrolled province-wide feature set.

**Acceptance criteria**

One tertiary pilot is named by the competent sponsor; candidate alternatives are closed or recorded as deferred.

In-scope personas, services, workflows, non-goals, integrations, data migration boundaries and acceptance outcomes are approved.

Every requirement is tagged pilot, later wave, configurable, excluded or blocked, with a change-control route.

Clinical, finance, privacy and operational acceptance owners are named; no clinical rule is inferred by developers.

**Evidence / traceability: **Signed MVP baseline, prioritised requirement set and approved change-control record.  Source: ORG-001..008; NFR; Architecture §§1,18,19.

### GOV-02  |  Assign accountable product, clinical, data, security and module owners

**Priority: **P0   |   **Owner: **Programme Manager

**Dependencies: **Governance mandate and sponsor availability

**User story: **As a delivery team, we need named accountable owners so unresolved decisions and acceptance evidence have an authority and escalation path.

**Acceptance criteria**

Each M01–M19 module has one accountable owner and a named reviewer/backup.

Clinical safety, privacy/legal, data governance, infrastructure, QA, finance and external integration authorities are assigned.

Approval powers, escalation path and expected review turnaround are recorded; names are not assumed in this backlog.

Each owner accepts their role before stories depending on their decisions enter a sprint.

**Evidence / traceability: **Owner register with written acceptance and escalation matrix.  Source: Architecture §§4,16,18; MOD §30.

### GOV-03  |  Reconcile and close Gate 0 architecture blockers

**Priority: **P0   |   **Owner: **Solution Architect + Technical Lead

**Dependencies: **GOV-01, GOV-02; post-mortem and blocker register

**User story: **As the architecture board, I need every P0 blocker closed or explicitly risk-accepted so feature development does not repeat known failure modes.

**Acceptance criteria**

Prior failure/post-mortem is completed with evidence and prevention actions.

Identity, global/tenant scope, tenant guard, authoritative schema, clinical protocols, official interface dependencies, privacy and test strategy blockers have owners and exit evidence.

No blocker is marked closed merely because a planning document exists; required tests, approvals or external evidence are attached.

Any accepted exception has scope, compensating control, owner, expiry/review date and approving authority.

**Evidence / traceability: **Updated blocker register; signed G0 decision; closure evidence for each P0 or explicit approved exception.  Source: Architecture §§19, Appendix C/D; Project Tracker G0.

### GOV-04  |  Approve clinical, legal, privacy and financial policy decisions

**Priority: **P0   |   **Owner: **Clinical Safety Lead + Legal/Privacy + Finance Authority

**Dependencies: **Named authorities; GOV-02

**User story: **As a domain owner, I need policy-dependent rules approved before implementation so software does not invent clinical, legal or financial authority.

**Acceptance criteria**

Triage/escalation, OPD eligibility/capacity, clinical overrides, consent, minors/guardian, break-glass, retention and record correction policies have named approving authorities.

Fee schedule, exemption, payer, refund, cashier and reconciliation rules have documented authority and effective dates.

Unapproved values remain configurable/TBD and are not hard-coded.

Approval records are versioned and linked to affected SRS IDs, module stories and tests.

**Evidence / traceability: **Approved policy decisions and linked change records; affected tests updated.  Source: SRS §12; E8 TBD register; E9 TBD register; MOD §29.

## EP-01 — Authoritative database and migrations

### DB-01  |  Produce the authoritative Prisma schema from the canonical ERD

**Priority: **P0   |   **Owner: **Data Architect + Backend Lead

**Dependencies: **GOV-03; E1 ERD baseline review; E3 permission review

**User story: **As a developer, I need one authoritative executable Prisma schema so every module shares the same canonical models, fields and relationships.

**Acceptance criteria**

Every in-scope entity, field, type, relation, global/tenant scope and lifecycle state is mapped from DB-001 v0.1.

Canonical identifiers are preserved, including patientId, userId, hospitalId, staffDeploymentId, encounterId and queueTicketId.

Conflicts, missing fields and unsupported examples are logged as data change requests; no private aliases or shortcut JSON models are introduced.

Prisma format, validate and generate complete without error; owners sign the schema freeze.

**Evidence / traceability: **Reviewed schema.prisma, ERD-to-Prisma mapping and successful generated-client output.  Source: DB-001..; MOD §27 Wave 0; E8 DATA suites.

### DB-02  |  Enforce tenant scope and relational integrity

**Priority: **P0   |   **Owner: **Data Architect + Security Lead

**Dependencies: **DB-01; IAM design

**User story: **As a security owner, I need every tenant-owned record and relationship to be hospital-scoped so cross-hospital data leakage is prevented.

**Acceptance criteria**

All tenant-owned tables have required hospitalId and tenant-safe parent relationships; global entities remain global.

Composite foreign keys/unique constraints prevent cross-hospital parent references.

Prisma access paths and reviewed raw SQL rules are documented; PostgreSQL RLS is assessed and applied where approved.

Adversarial tests cover every model, unique lookup, bulk/nested write and raw SQL exception; cross-tenant access is denied.

**Evidence / traceability: **Tenant model inventory, migration constraints, negative test report and independent security review.  Source: DB scope/constraint catalogue; SRS IAM/ORG; E8 tenant suites.

### DB-03  |  Implement state machines and atomic transaction invariants

**Priority: **P0   |   **Owner: **Data Architect + Backend Lead + QA Lead

**Dependencies: **DB-01; shared command contracts

**User story: **As a domain owner, I need critical state transitions and multi-record operations to be atomic so concurrency and partial failures cannot corrupt operational state.

**Acceptance criteria**

Queue token/counter/idempotency; admission/bed/encounter; OT resource group; dispense/stock ledger; payment/ledger; staff transfer; and business-event/outbox invariants are implemented.

Unique constraints, row locking or equivalent concurrency controls are justified and tested.

Illegal transitions and stale-version writes return stable, safe errors.

Crash/retry and concurrent-request tests prove no partial reservation, duplicate posting or lost outbox event.

**Evidence / traceability: **State-transition catalogue, migration/constraint review, concurrency and crash-injection results.  Source: DB §§12–14; MOD §26; E8 DATA/CON suites.

### DB-04  |  Build migration and generated-client release pipeline

**Priority: **P0   |   **Owner: **Backend Lead + DevOps

**Dependencies: **DB-01..03; repository bootstrap

**User story: **As a delivery team, we need repeatable migrations and generated types so schema changes are reproducible and safe across environments.

**Acceptance criteria**

Fresh database migration and upgrade from the prior baseline both pass in CI.

Prisma client/types are generated from the merged schema and never edited manually.

Migration changes include rollback/forward recovery notes and expand/contract sequencing where production data requires it.

CI blocks dependent merges on schema validation, type generation, tenant-negative tests or migration failure.

**Evidence / traceability: **CI logs, clean-database migration report, upgrade test, generated-client build evidence.  Source: SRS §11; DB §14; INF CI/CD; E8 CI-T suite.

## EP-02 — Shared platform, identity and access

### PLT-01  |  Establish repository, branching and CI quality gates

**Priority: **P0   |   **Owner: **Technical Lead + DevOps

**Dependencies: **GOV-03; DB contract freeze for schema checks

**User story: **As an engineering team, we need one controlled repository and automated quality pipeline so parallel work cannot silently diverge.

**Acceptance criteria**

Repository layout follows the shared app/domain/contracts/providers/workers/prisma structure.

CI runs formatting, lint, strict TypeScript, unit tests, contract checks, Prisma validation/generation and migration tests.

Branch protection requires reviewed pull requests and named ownership for shared contracts/migrations.

Build artifacts are versioned and reproducible; secrets and patient data are absent from Git and CI logs.

**Evidence / traceability: **Repository standards, protected-branch settings, reproducible CI run and pipeline owner sign-off.  Source: API §11; DB §14; MOD §27.

### IAM-01  |  Implement authentication, account lifecycle and session safeguards

**Priority: **P0   |   **Owner: **Identity Module Owner + Security Lead

**Dependencies: **DB-01; GOV-02

**User story: **As an authorized user, I need secure sign-in, session management and account lifecycle controls so access is attributable and promptly revocable.

**Acceptance criteria**

Login and account recovery follow approved credential/MFA policy; privileged-role MFA is enforced where required.

Suspension, termination, role removal and deployment expiry revoke or invalidate active access as defined.

Session expiry, rate limiting, safe recovery and suspicious-login controls are tested.

No CNIC/B-Form is used as a patient login secret; no sensitive data is exposed in logs.

**Evidence / traceability: **Authentication test suite, security review and account lifecycle audit evidence.  Source: IAM-001..012; Roles Matrix; E8 AUTH.

### IAM-02  |  Enforce role, permission, scope and care-relationship authorization

**Priority: **P0   |   **Owner: **Identity Module Owner + Security Lead

**Dependencies: **DB-01; IAM-01; E3 matrix approval

**User story: **As a user, I need each action to be checked against my active role, scope and relationship so seeing a screen never grants unauthorized data access.

**Acceptance criteria**

Every command/query evaluates authenticated principal, permission, scope, active staff deployment, target record relationship and purpose where required.

DC/monitor access is read-only aggregate/de-identified; hospital admin has no automatic clinical chart access; Super Admin has no default unrestricted chart access.

Patient/guardian/care-team access is limited to approved records and time-bounded relationships.

Positive and negative tests cover view, create, update, approve, export, break-glass and cross-hospital requests.

**Evidence / traceability: **Permission-to-code trace, role/scope negative test suite and security sign-off.  Source: IAM-001..012; SEC matrix; E8 AUTH.

### PLT-02  |  Implement trusted tenant context and guarded data access

**Priority: **P0   |   **Owner: **Backend Lead + Security Lead

**Dependencies: **DB-02; IAM-02

**User story: **As a backend service, I need hospital context derived from trusted session/deployment and route data so clients cannot choose another hospital by changing a request.

**Acceptance criteria**

Browser-supplied hospitalId is never trusted; server resolves active authorized hospital context.

Every tenant query/write path uses the shared guard or a reviewed tenant-qualified query.

Webhook and worker service principals receive explicit tenant/global scope and audited identity.

Automated tests cover all Prisma operations, nested writes, raw SQL exceptions, background jobs and webhook handlers.

**Evidence / traceability: **Tenant guard inventory, adversarial suite and independent review report.  Source: ORG/IAM; DB tenant rules; MOD §1.1.

### PLT-03  |  Create shared domain command/query layer for all write paths

**Priority: **P0   |   **Owner: **Backend Lead + Module Owners

**Dependencies: **API contract freeze; IAM-02; PLT-02

**User story: **As a platform team, I need Server Actions, workers and webhooks to call the same domain services so validation, authorization and business invariants are consistent.

**Acceptance criteria**

Server Actions remain thin adapters; domain services own validation and writes.

Workers and webhooks reuse the same command layer with explicit service-principal context.

Cross-domain transactions identify orchestration owner, locks, events, failure and rollback semantics.

No module writes another module’s tables directly or duplicates private DTOs.

**Evidence / traceability: **Published command/query interfaces, module ownership map and contract tests.  Source: API §§2,11; MOD §1.3/§27.

### PLT-04  |  Implement audit, idempotency and transactional outbox primitives

**Priority: **P0   |   **Owner: **Platform Lead + Integration Lead

**Dependencies: **DB-03; PLT-03

**User story: **As an operator, I need sensitive actions and external side effects to be durably recorded and safely retried so failures are traceable and do not create duplicate business effects.

**Acceptance criteria**

Audit records capture actor/service principal, action, target, scope, reason/approval and correlation ID as required.

Idempotency keys prevent duplicate create/post operations and preserve a replayable outcome.

Outbox rows commit in the same transaction as the source business change.

Workers retry with bounded backoff, dead-letter/review states and reconciliation; delivery is at-least-once with idempotent consumers.

**Evidence / traceability: **Audit assertions, duplicate/replay tests, outbox crash test and reconciliation evidence.  Source: AUD-001..011; INT-001..010; BR; MOD §26.

### PLT-05  |  Deliver responsive role-based application shells

**Priority: **P1   |   **Owner: **Frontend Lead + UX Lead

**Dependencies: **IAM-01/02; ORG config contract

**User story: **As a patient, hospital user or provincial user, I need a responsive role-aware portal so I can reach only the workflows relevant to my authority.

**Acceptance criteria**

Patient, hospital and provincial command-centre surfaces use the shared application core.

Navigation and actions reflect assigned roles but server authorization remains authoritative.

Keyboard, mobile-responsive, multilingual-ready and accessible patterns are tested with representative users.

Kiosk hardware and kiosk-specific offline flows are not added to the initial release without approved scope change.

**Evidence / traceability: **Screen inventory, accessibility/usability review and role-based navigation tests.  Source: SRS portals; MOD screen register.

## EP-03 — Hospital registry and configuration

### ORG-01  |  Implement provincial hospital and district registry

**Priority: **P1   |   **Owner: **Hospital Configuration Owner

**Dependencies: **DB-01; IAM-02

**User story: **As a programme administrator, I need a governed provincial hospital registry so new tertiary, DHQ and THQ facilities can be configured without code forks.

**Acceptance criteria**

Hospital and district records use approved identifiers, tier, status and slug rules.

Hospital count and hospital names are data-driven; no fixed list or hospital-specific code branch exists.

Global registry edits require role/scope checks and audit evidence.

New facilities begin in a non-active state until all activation gates pass.

**Evidence / traceability: **Registry integration tests, audit evidence and approved registry code list.  Source: ORG-001..008; MOD M02.

### ORG-02  |  Configure the 41 service capabilities per hospital

**Priority: **P1   |   **Owner: **Hospital Operations Owner + Product Owner

**Dependencies: **ORG-01; Configuration Catalogue approval

**User story: **As a hospital configuration owner, I need to enable only services the facility actually operates so the provincial service catalogue does not imply unsupported local capacity.

**Acceptance criteria**

All 41 service templates are represented as configurable capability data inside the 19 software modules.

Each enabled capability has an authority, status, responsible department, hours and required resource/staff evidence as applicable.

Unverified or unsupported services remain disabled or marked pending; no invented facility capability is shown as active.

Configuration changes are versioned, audited and tested against dependent workflows.

**Evidence / traceability: **41-service catalogue mapping and hospital-specific configuration validation report.  Source: ORG-001..008; CFG-T01..15; E9.

### ORG-03  |  Configure staff deployments, roles, schedules and resource capacity

**Priority: **P1   |   **Owner: **HR Owner + Hospital Operations Owner

**Dependencies: **ORG-01/02; HR baseline; IAM-02

**User story: **As a hospital administrator, I need staff, qualifications, deployments, schedules and resource capacity configured so service allocation reflects actual approved capacity.

**Acceptance criteria**

Global user identity is separate from each dated staffDeployment and scoped role assignment.

Departments, specialties, qualifications, duty schedules, doctor capacity and OT sessions are versioned configuration.

Bed, ward, theatre, PACU, equipment and diagnostic-resource availability is configured from evidence.

Changes preserve history and require delegated approval where policy specifies.

**Evidence / traceability: **Configuration fixtures, deployment-scope tests and schedule/capacity review.  Source: ORG-005..008; HR; OPD; OT; MOD M02/M13.

### ORG-04  |  Configure queue, fee, SLA and service operating policies

**Priority: **P1   |   **Owner: **Product Owner + Finance/Operations Owners

**Dependencies: **ORG-02/03; policy approvals GOV-04

**User story: **As a delegated policy owner, I need hospital and provincial defaults for queues, fees and SLAs so local variation is governed and historical transactions remain reproducible.

**Acceptance criteria**

Queue rules, service calendars, capacity, reassessment intervals and SLA targets are configurable only by authorized roles.

Fee schedules use versioned provincial defaults and approved hospital exceptions; historical invoices retain price snapshots.

Every policy version has effective dates, approving actor and audit trail.

Values without an authority decision remain TBD and block only the affected workflow.

**Evidence / traceability: **Versioned configuration tests and approval/audit trail.  Source: ORG; QUE; FIN; NFR; Configuration Catalogue.

### ORG-05  |  Implement hospital onboarding and activation gates

**Priority: **P1   |   **Owner: **Programme Manager + Hospital Director/MS

**Dependencies: **E9 survey, ORG-01..04, E7 infrastructure

**User story: **As a hospital director, I need an evidence-based activation workflow so a facility cannot go live before its users, services, resources and tests are ready.

**Acceptance criteria**

Checklist verifies identity, service capability, staff permissions, resources, schedules, finance, technical validation and role-based UAT.

Incomplete required evidence blocks activation; waivers require authorized reason and expiry.

Director/MS and provincial approvals are recorded with timestamp and evidence references.

Every hospital receives its own tests, training and go-live decision even though the codebase is shared.

**Evidence / traceability: **Completed sample onboarding pack and enforced activation gate tests.  Source: ORG-001..008; MOD §28.2; E9.

## EP-04 — Patient identity and access

### PAT-01  |  Implement normal patient registration and protected identity storage

**Priority: **P1   |   **Owner: **Patient Identity Owner + Data Architect

**Dependencies: **DB-01; IAM-02; approved identity policy

**User story: **As a receptionist or authorized registrar, I need to register a patient with a permanent internal identifier and protected identity details so the provincial record remains stable.

**Acceptance criteria**

Patient.patientId is the immutable internal UUID; CNIC/B-Form is stored in protected PatientIdentity data, never as primary key or login secret.

Normal registration enforces the approved mandatory identity requirement and validation rules.

Identity lookup uses protected searchable/hash strategy from DB baseline; plaintext is not exposed in logs.

Registration and identity changes are audited and linked to the responsible actor/hospital.

**Evidence / traceability: **Registration tests including normal adult/child cases and protected-data review.  Source: PAT-001..018; BR-001..004; DB identity rules.

### PAT-02  |  Add duplicate detection, review and controlled identity merge

**Priority: **P1   |   **Owner: **Patient Identity Owner + Clinical Records Owner

**Dependencies: **PAT-01; approved match policy

**User story: **As an identity steward, I need possible duplicates placed into a review workflow so records are not silently merged or fragmented.

**Acceptance criteria**

Potential matches are flagged using approved protected matching attributes; automated matching does not silently merge records.

Authorized reviewers compare evidence and record decision/reason.

Approved merge preserves immutable source lineage, encounters, audit and correction history.

Concurrent registration and identity correction scenarios are tested.

**Evidence / traceability: **Duplicate review and merge test pack with lineage assertions.  Source: PAT-004..009; BR; E8 identity scenarios.

### PAT-03  |  Support emergency temporary identity and later reconciliation

**Priority: **P1   |   **Owner: **Patient Identity Owner + Clinical Safety Lead

**Dependencies: **PAT-01; ER workflow; emergency approval

**User story: **As an emergency clinician, I need unidentified or unconscious patients to receive a temporary identity so treatment can proceed without waiting for normal registration.

**Acceptance criteria**

Emergency case and temporary identity can be created with minimum safe information and an auditable reason.

Clinical treatment is not delayed by missing CNIC/B-Form; emergency pathway cannot be used for routine registration.

Identity reconciliation can link the temporary case to a verified Patient without deleting history.

Clinical and privacy owners approve the workflow and simulated scenarios pass.

**Evidence / traceability: **Clinician-approved emergency simulation, reconciliation tests and audit evidence.  Source: PAT-011..014; ER-001..006; BR-001/008.

### PAT-04  |  Implement guardian access and protected longitudinal patient view

**Priority: **P1   |   **Owner: **Patient Portal Owner + Privacy Lead

**Dependencies: **PAT-01; IAM-02; legal consent/minor rules

**User story: **As a patient or verified guardian, I need controlled access to permitted records so longitudinal care is available without granting blanket access.

**Acceptance criteria**

Guardian links are verified, scoped, time-bound and revocable under approved policy.

Cross-hospital history is read for legitimate care purposes; source encounter remains owned by its hospital.

Patient/guardian views exclude restricted information according to approved data-class rules.

All reads/exports and revocations are logged and tested.

**Evidence / traceability: **Privacy review, guardian lifecycle tests and cross-hospital access tests.  Source: PAT; IAM; CMP; DB patient history.

## EP-05 — Encounter and front-door workflows

### CARE-01  |  Implement encounter lifecycle and longitudinal clinical record

**Priority: **P1   |   **Owner: **Clinical Records Owner

**Dependencies: **PAT-01; IAM-02; DB baseline

**User story: **As a clinician, I need a hospital-owned encounter with versioned clinical entries so care actions are attributable and linked to the correct patient and facility.

**Acceptance criteria**

Encounter links one patientId to one owning hospitalId and follows approved state transitions.

Clinical entries, diagnoses, vitals and notes have author, timestamp, status and amendment history as specified.

Only authorized care teams can write; cross-hospital access is read-only to relevant source history.

Clinical signatures, corrections and amendments preserve immutable audit/history.

**Evidence / traceability: **Encounter E2E tests, clinical review and source-record immutability assertions.  Source: ENC-001..005; PAT; AUD-002; MOD M04.

### ER-01  |  Implement nurse-confirmed emergency arrival, triage and escalation

**Priority: **P1   |   **Owner: **Emergency Clinical Owner

**Dependencies: **CARE-01; PAT-03; queue foundation; clinical protocols

**User story: **As an emergency nurse/clinician, I need risk-based triage and escalation governed by approved clinical protocols so urgent patients are not routed by an unapproved software rule.

**Acceptance criteria**

Arrival can create a temporary emergency case when identity is unavailable.

Triage assessment and acuity are recorded by qualified staff; kiosk or software flags do not replace professional triage.

Emergency override/interruption, reassessment, deterioration, stabilization and handover states follow approved protocol.

Clinical scenarios, override reasons and downtime behavior are approved and tested.

**Evidence / traceability: **Signed clinical protocol, scenario simulation results and role/override audit evidence.  Source: ER-001..006; BR-001/008; CLIN-T01..03.

### OPD-01  |  Implement OPD appointments, doctor choice and capacity-aware scheduling

**Priority: **P1   |   **Owner: **OPD Clinical/Product Owner

**Dependencies: **CARE-01; ORG-03; HR schedules

**User story: **As a patient or authorized scheduler, I need available clinicians and appointment options based on configured schedules and capacity so bookings are transparent and feasible.

**Acceptance criteria**

Only active staff deployments, approved specialties and configured working sessions are selectable.

Capacity, leave, schedule version and service rules are checked at booking and rechecked before confirmation.

Patient choice and any eligibility restrictions follow approved policy, not hard-coded assumptions.

Conflicts, cancellations and stale schedule versions return clear outcomes and are audited.

**Evidence / traceability: **Schedule concurrency tests and role-based OPD UAT.  Source: OPD-001..010; IAM-008; BR-007/008.

### QUE-01  |  Implement durable queue ticketing and token allocation

**Priority: **P1   |   **Owner: **Queue Module Owner

**Dependencies: **PAT/CARE/ER/OPD contracts; DB atomic counter

**User story: **As a patient and service operator, I need durable queue tokens and live status so service order is transparent and survives cache failure.

**Acceptance criteria**

Ticket creation, counter increment and idempotency outcome commit atomically in PostgreSQL.

Uniqueness is enforced by hospital, service/queue and service date according to approved model.

Redis is rebuildable and never the authority for ticket/queue state.

Concurrent check-in, retry, Redis loss, recall and token rebuild tests pass.

**Evidence / traceability: **DATA-T04 and queue E2E test evidence.  Source: QUE-001..012; BR-009/010; AUD-004.

### QUE-02  |  Implement queue transitions, emergency priority and cancellation/requeue

**Priority: **P1   |   **Owner: **Queue Module Owner + Clinical/Operations Owners

**Dependencies: **QUE-01; approved queue policy; ER/OPD

**User story: **As a queue operator, I need controlled call, recall, no-show, cancel and priority transitions so patients are handled fairly and queue state remains accurate.

**Acceptance criteria**

Legal status transitions and actor permissions are published for each queue type.

Emergency interruption and return-to-queue behavior follow approved clinical/operational rules.

No-show, recall, cancellation, duplicate call and reopening are auditable and idempotent.

Queue wait metrics derive from durable timestamps and exclude invalid or duplicate events.

**Evidence / traceability: **State machine tests, audit assertions and end-user acceptance.  Source: QUE-001..012; BR-009/010; E8 queue tests.

## EP-06 — Diagnostics and inpatient core

### LAB-01  |  Implement laboratory ordering, specimen custody and worklists

**Priority: **P1   |   **Owner: **Laboratory Module Owner

**Dependencies: **CARE-01; queue; ORG service configuration; INT skeleton

**User story: **As a laboratory user, I need orders, barcode-linked specimens and worklists so every sample can be traced from collection to verified result.

**Acceptance criteria**

Orders validate patient, encounter, authorized test catalogue and direct-access policy.

Specimen collection, barcode, custody, rejection and recollection follow a legal state machine with reasons.

Worklists are scoped to hospital, lab section, role and current assignment.

Provider/LIS failures leave a clear pending/degraded state and do not fabricate completion.

**Evidence / traceability: **Lab E2E tests, specimen state tests and lab user UAT.  Source: LAB-001..015; INT; AUD-002; MOD M08.

### LAB-02  |  Implement result verification, release and critical-result escalation

**Priority: **P1   |   **Owner: **Laboratory Clinical Owner

**Dependencies: **LAB-01; approved result/critical-value policy

**User story: **As an authorized verifier, I need results reviewed and released under role policy so unverified results are not presented as final.

**Acceptance criteria**

Entry, verification, correction, release and amendment are separate states with authorized roles.

Critical result alerts are routed and acknowledged under approved escalation policy.

Patient release and downstream clinical visibility occur only after authorized release.

Corrections preserve original value, actor, reason and audit record.

**Evidence / traceability: **Critical-result simulations, negative permission tests and immutable amendment evidence.  Source: LAB-001..015; CMP; AUD-002; CLIN.

### RAD-01  |  Implement imaging orders, resource booking and PACS-linked reports

**Priority: **P1   |   **Owner: **Radiology Module Owner

**Dependencies: **CARE-01; ORG resources; WRK maintenance; INT skeleton

**User story: **As a radiology user, I need imaging requests, resource scheduling and report release linked to PACS so HMS coordinates workflows without becoming the image archive.

**Acceptance criteria**

Orders check modality, room/device capacity, staff and maintenance availability.

Appointments, arrival, study state and PACS reference are linked with retry/reconciliation semantics.

Images remain in PACS; HMS stores the approved study reference, metadata and report.

Report verification/release, critical alert and correction paths are audited.

**Evidence / traceability: **Radiology contract/E2E tests and simulated PACS outage/reconciliation evidence.  Source: RAD-001..011; INT; AUD-002.

### IPD-01  |  Implement admission requests and atomic bed allocation

**Priority: **P1   |   **Owner: **IPD Module Owner + Hospital Operations

**Dependencies: **CARE-01; ORG beds; finance policy as required

**User story: **As an admission operator, I need a draft admission and atomic bed assignment so a bed cannot be allocated twice or required before the decision is made.

**Acceptance criteria**

Admission request can exist before bed allocation; the workflow does not require a bedId prematurely.

Bed assignment, bed state and encounter transition commit atomically with concurrency protection.

Clinical/operational eligibility, isolation and resource constraints follow approved rules.

Failed or duplicate allocation leaves no partial admission/bed state.

**Evidence / traceability: **Concurrent same-bed tests, migration/schema assertions and admission E2E evidence.  Source: IPD-001..012; BR-011; DATA-T05.

### IPD-02  |  Implement ward transfer, discharge and bed turnover

**Priority: **P1   |   **Owner: **IPD Module Owner + Nursing/Operations

**Dependencies: **IPD-01; pharmacy/finance dependencies; clinical discharge policy

**User story: **As a ward team, I need controlled transfers and discharge with bed turnover so occupancy and patient location remain correct.

**Acceptance criteria**

Transfer history is retained; only one active assignment exists where required.

Discharge checklist, summary, medication reconciliation and financial dependencies follow approved authority.

Bed release is not equivalent to immediate availability; cleaning/housekeeping and maintenance holds are respected.

Concurrent transfer/discharge and interrupted transaction tests pass.

**Evidence / traceability: **Transfer/discharge E2E, bed turnover state tests and clinical sign-off.  Source: IPD-001..012; INT-009; BR-011.

## EP-07 — OT and surgical waiting list

### OT-01  |  Implement surgical request and clinically governed waiting list

**Priority: **P1   |   **Owner: **Surgical Services Owner + Clinical Safety Lead

**Dependencies: **IPD resource model; staff schedules; policy approval

**User story: **As a surgical coordinator, I need elective cases ranked by approved urgency and waiting-time rules while emergency cases receive clinical priority.

**Acceptance criteria**

Elective requests are placed transparently using owner-approved urgency and waiting-time rules.

Emergency cases receive clinically determined priority; no software-only diagnosis is used to set clinical urgency.

Waiting-list state, reason, responsible service and elapsed wait are visible to authorized users.

Overdue thresholds are configurable and trigger alerts to responsible owners.

**Evidence / traceability: **Clinical governance approval, waiting-list test set and audit/alert evidence.  Source: OT-001..013; BR-013; REP-007.

### OT-02  |  Implement OT session scheduling and complete resource reservation

**Priority: **P1   |   **Owner: **OT Module Owner + Theatre/Clinical Owners

**Dependencies: **OT-01; ORG schedules/resources; HR; IPD; WRK

**User story: **As an OT scheduler, I need every requested resource checked together so a booking is confirmed only when the whole care pathway can be supported.

**Acceptance criteria**

Bookings validate surgeon, theatre, anaesthesia, equipment, recovery/PACU and bed/resource needs.

Doctor duty schedules and OT sessions are configurable, not hard-coded.

All required reservations commit as one reservation group; partial reservations are rolled back.

Conflicts, maintenance holds and stale schedules block confirmation with a clear reason.

**Evidence / traceability: **Resource bundle concurrency tests, clinician approval and end-to-end OT booking evidence.  Source: OT-001..013; BR-013; DATA-T06.

### OT-03  |  Implement cancellation, slot reoffer and emergency override

**Priority: **P1   |   **Owner: **OT Module Owner + Theatre Operations

**Dependencies: **OT-02; approved waiting-list and emergency policies

**User story: **As an OT scheduler, I need cancelled slots offered to the next eligible patient and emergency overrides documented so capacity is reused fairly without bypassing safety checks.

**Acceptance criteria**

Cancelled slots trigger eligibility recalculation and offer to the next suitable case.

Offer, accept, decline, timeout and reallocation states are recorded and notified.

Emergency override records clinical authority, rationale and impact on elective cases.

Alternative suitable government hospital referral is considered only under approved policy and availability evidence.

**Evidence / traceability: **Cancellation/reoffer test evidence, alert audit and owner sign-off.  Source: OT-001..013; BR-013; E8 E2E-08.

## EP-08 — Pharmacy, stores and CSSD

### PHR-01  |  Implement prescribing, formulary checks and safe dispensing

**Priority: **P1   |   **Owner: **Pharmacy Owner + Clinical Lead

**Dependencies: **CARE-01; ORG pharmacy; IAM; DB stock model

**User story: **As a pharmacist, I need authorized prescriptions checked against the local formulary and dispensed through a traceable workflow so medication supply is safe and accountable.

**Acceptance criteria**

Prescriptions identify patient, encounter, prescriber and approved formulary item.

Dispense validates pharmacist permission, allergy/interaction policy where specified, stock/expiry and partial-dispense rules.

Dispense, lines and stock ledger movements commit atomically.

Reversal/return is a compensating ledger movement; prior transactions are not silently deleted.

**Evidence / traceability: **Pharmacy E2E, negative authorization and atomic stock ledger tests.  Source: PHR-001..009; BR-010; E8 E2E-09.

### PHR-02  |  Implement stores, batch inventory, transfer and expiry controls

**Priority: **P1   |   **Owner: **Stores/Pharmacy Owner

**Dependencies: **DB inventory schema; ORG pharmacies/stores; FIN as needed

**User story: **As a storekeeper, I need batch-level stock, expiry and transfer controls so stock balances remain reconcilable across hospital locations.

**Acceptance criteria**

Stock receipts, reservations, transfers, dispensing, returns and adjustments post immutable ledger entries.

Batch, expiry, location, unit and quantity are validated; negative stock policy is explicit.

Concurrent reservations/dispense cannot oversell stock.

Periodic reconciliation identifies and routes discrepancies; no silent balance overwrite.

**Evidence / traceability: **Inventory concurrency tests, ledger reconciliation and expiry scenario evidence.  Source: STR-001; PHR; CSSD; DB inventory constraints.

### CSSD-01  |  Implement sterile-set lifecycle and quarantine

**Priority: **P2   |   **Owner: **CSSD Owner + Infection Prevention

**Dependencies: **ORG CSSD capability; asset/resource model; clinical policy

**User story: **As a CSSD operator, I need sterile loads and instrument sets tracked through release and quarantine so unavailable or unsafe sets cannot be issued.

**Acceptance criteria**

Load/pack/sterilization/release states and responsible operator are recorded.

Failed cycle or quality exception places affected sets on hold/quarantine.

Issue to procedure is blocked until authorized release and traceability is present.

Recall and audit scenarios are tested with infection-prevention approval.

**Evidence / traceability: **CSSD traceability, quarantine test and infection-prevention sign-off.  Source: CSSD-001; BR; E8 simulation.

## EP-09 — HR and workforce operations

### HR-01  |  Implement staff deployments, attendance, leave and training records

**Priority: **P1   |   **Owner: **HR Module Owner

**Dependencies: **M01/M02; approved HR data and privacy policy

**User story: **As an HR operator, I need dated hospital deployments and workforce records so staffing authority follows the current approved assignment.

**Acceptance criteria**

Global user and dated StaffDeployment are separate; transfers close/open deployments transactionally.

Attendance, leave and training are linked to the correct deployment and authorized role.

Session/permission revocation follows suspension, end date or transfer policy.

HR data visibility is limited to approved administrative scope and audited.

**Evidence / traceability: **Staff transfer and role revocation tests; HR owner acceptance.  Source: HR-001..009; IAM-007/008; AUD-005.

### HR-02  |  Implement constraint-based roster generation and approval

**Priority: **P1   |   **Owner: **HR Product Owner + Roster Technical Owner

**Dependencies: **HR-01; schedules/capacity; approved policy

**User story: **As a roster planner, I need duty assignments generated against hard constraints and documented fairness rules so coverage is safe and explainable.

**Acceptance criteria**

Hard constraints include qualification, availability, rest/leave and required coverage as approved.

Soft objectives/fairness weights and tie-breakers are documented and configurable by authority.

Infeasible plans are reported with reasons; the system does not hide gaps behind a greedy assignment.

Human approval, manual override reason and published version are audited.

**Evidence / traceability: **Benchmark fixtures, infeasibility tests, fairness report and HR/representative approval.  Source: HR-001..009; BR; E8 roster tests.

## EP-10 — Works, assets and IT operations

### WRK-01  |  Implement asset registry, maintenance holds and repair verification

**Priority: **P1   |   **Owner: **Works/Biomedical Owner

**Dependencies: **ORG resources; M13 staff; module/clinical dependencies

**User story: **As a works operator, I need asset faults to create controlled holds and verified repairs so unsafe equipment or beds are not returned to service prematurely.

**Acceptance criteria**

Assets are linked to hospital, division, location and operational state.

Maintenance hold is separate from operational state; severity and asset type control hold policy.

Repair resolution requires independent verification where policy requires it before release.

Bed/theatre/equipment availability is not reset automatically when a ticket closes.

**Evidence / traceability: **Fault/repair state tests, resource-availability integration and works owner sign-off.  Source: MNT-001..007; BR-012; AUD-005.

### IT-01  |  Implement IT helpdesk and module/system health

**Priority: **P1   |   **Owner: **IT Operations Owner

**Dependencies: **M01/M02; observability; M18/M19

**User story: **As a hospital IT operator, I need support tickets and module-health status so incidents are triaged without unnecessarily disabling unrelated services.

**Acceptance criteria**

Tickets have priority, assignment, updates, resolution evidence and escalation.

Module states distinguish HEALTHY, DEGRADED, MAINTENANCE and UNAVAILABLE.

Module-specific faults show a module page while unrelated healthy modules remain usable where dependencies permit.

Central infrastructure outages use the approved system-wide outage behavior.

**Evidence / traceability: **Incident simulation, health transition tests and operations runbook acceptance.  Source: IT-001..003; AUD-009..011; NFR-AVL.

## EP-11 — Finance, fees and payer

### FIN-01  |  Implement versioned fee schedules, charges and billing

**Priority: **P1   |   **Owner: **Finance Module Owner + Provincial Finance

**Dependencies: **ORG configuration; DB ledger; policy approval

**User story: **As a finance operator, I need centrally governed fee schedules and auditable billing so charges are reproducible and valid exemptions are applied.

**Acceptance criteria**

Provincial default fee schedule and approved hospital-specific exceptions are versioned with effective dates.

Invoice lines store immutable price snapshots used at posting time.

Charges derive from verified operational events; unauthorized users cannot alter posted financial records.

Exemptions, adjustments and reversals require approved reason and maker-checker where specified.

**Evidence / traceability: **Fee-version tests, invoice calculation cases and finance authority approval.  Source: FIN-001..015; BR-014/015.

### FIN-02  |  Implement payments, refunds, cashier shifts and reconciliation

**Priority: **P1   |   **Owner: **Finance Module Owner + QA

**Dependencies: **FIN-01; payment interfaces; outbox; approved finance rules

**User story: **As a cashier and finance reviewer, I need posted payments and refunds reflected in an immutable ledger so cash and digital transactions can be reconciled.

**Acceptance criteria**

Payment status and financial posting are distinct; receipt eligibility follows confirmed committed payment.

Payment, transaction, ledger posting and receipt eligibility commit atomically.

Refund requests use maker-checker approval and post compensating entries; original records remain immutable.

Cashier shift close and daily reconciliation show totals, discrepancies and resolution evidence.

**Evidence / traceability: **Payment retry/duplicate tests, refund approval tests and reconciliation report.  Source: FIN-001..015; BR-014/015; AUD-003.

### FIN-03  |  Implement payer claims and asynchronous reconciliation

**Priority: **P1   |   **Owner: **Finance/Payer Owner + Integration Lead

**Dependencies: **FIN-01/02; E6 partner pack; M18 outbox

**User story: **As a payer-claims operator, I need claims submitted and reconciled asynchronously so provider outages do not block discharge or lose claim work.

**Acceptance criteria**

Claim intent/outbox event is persisted atomically with the source business transaction.

Provider adapter is SIMULATED outside authorized partner environments and clearly marked as such.

Retries are idempotent; acknowledgements, rejection, timeout and reconciliation cases are traceable.

Production use is blocked until official schemas, credentials, legal approval and partner conformance are accepted.

**Evidence / traceability: **Simulated contract fixture suite, crash/retry proof and official-provider gate evidence.  Source: FIN; INT-001..010; NFR-AVL; BR.

## EP-12 — Complaints, integrations, audit and reporting

### CMP-01  |  Implement complaints, patient support and record correction workflow

**Priority: **P1   |   **Owner: **Patient Support/Compliance Owner

**Dependencies: **PAT/CARE; finance/diagnostics; IAM/AUD

**User story: **As a patient support officer, I need complaints and record-correction requests routed through accountable review so concerns are resolved without silently rewriting finalized records.

**Acceptance criteria**

Complaint categories, assignment, response, escalation and closure have a versioned state machine.

Record correction requests are distinct from direct record edits; approvals, amendments and before/after references are retained.

Complainant identity and clinical/financial details are visible only to authorized reviewers.

Appeal/reopen and response-time monitoring are auditable.

**Evidence / traceability: **Complaint lifecycle tests, immutable amendment evidence and compliance approval.  Source: CMP-001..008; PAT; FIN; LAB; RAD; AUD.

### INT-01  |  Freeze internal API, module and event contracts

**Priority: **P0   |   **Owner: **Technical Lead + Module Owners

**Dependencies: **DB schema freeze; permission matrix review; GOV-02

**User story: **As a module owner, I need stable shared command/query/event contracts so teams can implement modules in parallel without incompatible DTOs or hidden writes.

**Acceptance criteria**

Every proposed command, query, event, error and permission identifier is reviewed and frozen or explicitly marked deferred.

Contract names and payload fields match canonical DB/role documents; no local aliases or duplicate DTOs remain.

Publisher/consumer ownership, transaction boundaries, event versioning and compatibility rules are documented.

Contract schema tests and replay fixtures pass before dependent module branches start.

**Evidence / traceability: **Signed contract freeze, versioned shared package and consumer contract suite.  Source: API §14; MOD §29/30; E8 API suites.

### INT-02  |  Build provider adapters, webhook receipts and reconciliation

**Priority: **P1   |   **Owner: **Integration Lead

**Dependencies: **INT-01; official provider owners; M18 baseline

**User story: **As an integration operator, I need replaceable provider adapters and authenticated webhook processing so external services can be connected without coupling core workflows to vendor payloads.

**Acceptance criteria**

Provider ports and simulated fixtures cover success, pending, rejection, timeout, outage and malformed responses.

Official provider wire schemas are held separately and versioned only when supplied by the competent provider.

Webhook authentication, replay protection, receipt persistence, idempotent processing and reconciliation are implemented.

Production endpoints remain disabled until credentials, legal approvals and conformance evidence are obtained.

**Evidence / traceability: **Adapter conformance harness, webhook replay tests and partner sign-off when available.  Source: INT-001..010; API provider/webhook; E8 API-T.

### SEC-01  |  Implement audit views, security alerts and access review

**Priority: **P1   |   **Owner: **Security/Compliance Owner

**Dependencies: **PLT-04; IAM; module audit events

**User story: **As a security reviewer, I need tamper-evident audit access and security alerts so sensitive access and privileged changes can be investigated.

**Acceptance criteria**

Sensitive reads/writes, exports, approvals, break-glass, permission changes and service-principal actions are recorded.

Alerts cover suspicious access, abnormal export/view volume and repeated authorization failure under approved thresholds.

Audit access is itself controlled and logged; ordinary administrators cannot erase audit history.

Retention, access and incident response follow approved governance policy.

**Evidence / traceability: **Audit completeness matrix, alert simulations and independent security review.  Source: AUD-001..011; NFR-SEC; REP.

### REP-01  |  Implement operational dashboards and governed reports

**Priority: **P1   |   **Owner: **Reporting Owner + Data Governance

**Dependencies: **Stable audited data from modules; SEC-01; ORG registry

**User story: **As a hospital or provincial decision-maker, I need accurate scoped dashboards so operations can be monitored without exposing unauthorized patient data.

**Acceptance criteria**

Hospital dashboards are tenant-scoped; DC/monitor views are aggregate and read-only as approved.

KPIs have defined formulas, refresh time, provenance and owner; no unvalidated metric is labelled official.

Exports enforce purpose, scope, masking and audit requirements.

Reports use approved read projections and do not bypass domain ownership.

**Evidence / traceability: **KPI catalogue, scope/negative tests, reconciliation to source records and report owner sign-off.  Source: REP-001..009; IAM-009/010; AUD; NFR.

## EP-13 — Test execution and quality evidence

### QA-01  |  Turn E8 planned traceability into executable test management

**Priority: **P0   |   **Owner: **QA Lead + Product Owner

**Dependencies: **E8 plan; approved backlog/story IDs; DB/API freeze

**User story: **As a QA lead, I need every requirement mapped to owned executable tests and evidence so planned coverage becomes verifiable release assurance.

**Acceptance criteria**

Each numbered SRS requirement remains mapped to its primary T-ID and to backlog story/owner.

Every test begins PLANNED/NOT_RUN; PASS requires test run, build, environment, fixture version, actor and evidence.

TBD-dependent tests are marked BLOCKED with an owner and resolution gate, not silently passed.

Defect severity, retest, regression and traceability reports are available at each gate.

**Evidence / traceability: **Traceability export linking SRS → story → test → execution → defect → gate.  Source: All 252 SRS IDs; E8 §8; MOD §28.

### QA-02  |  Execute cross-module, clinical, security and concurrency test suites

**Priority: **P0   |   **Owner: **QA Lead + Clinical Safety + Security Lead

**Dependencies: **Stories delivered; E8 test fixtures; E10 verified seed data

**User story: **As a release team, we need integrated tests across realistic workflows so defects at module boundaries are caught before pilot users encounter them.

**Acceptance criteria**

At least the 15 defined end-to-end workflows are executable with role-based synthetic fixtures.

Clinical simulation uses approved scenarios and clinician oracles; software does not self-approve clinical decisions.

Tenant isolation, authorization, duplicate/retry, concurrency, outbox, degraded provider and Redis rebuild cases are executed.

Critical/high defects block the relevant gate unless an authorized exception is documented.

**Evidence / traceability: **Executed E8 evidence pack, defects and retest results, clinical/security sign-offs.  Source: E8 E2E, AUTH, API, DATA, CLIN, CFG suites.

### QA-03  |  Verify performance, backup, restore and disaster recovery

**Priority: **P0   |   **Owner: **DevOps + DBA + QA

**Dependencies: **E7 topology; representative site workload; security controls

**User story: **As an operations owner, I need measured capacity and tested recovery so the stated recovery objectives are evidence-based rather than assumed.

**Acceptance criteria**

Load profile uses verified pilot/site volumes and approved growth assumptions.

Primary/standby failover, geographic DR, independent backup restore and key recovery are rehearsed.

RPO/RTO results are measured and compared with architecture targets; deviations have remediation and approval.

No replication-only design is presented as an independent backup.

**Evidence / traceability: **Load test report, restore/DR drill evidence, measured RPO/RTO and approval.  Source: NFR-AVL; INF-T03..06; INF-T18; E8 PERF/DR.

### QA-04  |  Complete accessibility, usability and role-based UAT

**Priority: **P1   |   **Owner: **UX Lead + QA + Hospital Champions

**Dependencies: **E9 site selected; role/screen build; pilot owners

**User story: **As a hospital user, I need workflows tested in my real role and environment so the system is usable and safe for day-to-day operations.

**Acceptance criteria**

Representative roles test each enabled workflow and documented exception path.

Accessibility and responsive behavior are tested on the approved device/browser profile.

Usability defects are triaged; critical/high issues block pilot readiness.

User training material and sign-off are captured with participant roles and evidence.

**Evidence / traceability: **Role-based UAT records, accessibility report, training evidence and accepted defects.  Source: SRS NFR; E8 UAT; MOD screens.

## EP-14 — Infrastructure and production operations

### INF-01  |  Provision governed environments and deployment pipeline

**Priority: **P0   |   **Owner: **DevOps Lead

**Dependencies: **E7 design; G0 hosting decision; PLT-01

**User story: **As a DevOps engineer, I need isolated development, test, staging and production environments so data, secrets and provider access cannot cross environment boundaries.

**Acceptance criteria**

Environments and identities are isolated; only synthetic data is used in non-production.

Container/deployment topology follows E7 and approved hosting decision; service units have health checks and resource policies.

Same immutable image digest is promoted through controlled gates; migrations and rollback are rehearsed.

Production promotion requires approvals and release evidence.

**Evidence / traceability: **Environment inventory, deployment pipeline evidence and security review.  Source: INF-T01/02/08/09; NFR-AVL.

### INF-02  |  Implement database high availability, independent backup and geographic DR

**Priority: **P0   |   **Owner: **DevOps + DBA

**Dependencies: **INF-01; hosting procurement; security/key service

**User story: **As a platform owner, I need high availability plus independently protected backups and geographic recovery so replication failure cannot destroy all copies.

**Acceptance criteria**

PostgreSQL primary/standby behavior, backup isolation and geographic DR are provisioned according to approved infrastructure.

Backups are encrypted, protected from production compromise and retention follows legal approval.

Restore and failover are tested; Redis is rebuildable from PostgreSQL and not authoritative.

RPO/RTO targets remain targets until measured and signed off.

**Evidence / traceability: **Restore/failover drills, backup policy approval, measured RPO/RTO and recovery runbooks.  Source: INF-T03..07; NFR-AVL-002..004.

### INF-03  |  Implement observability, incident response and degraded-operation runbooks

**Priority: **P1   |   **Owner: **DevOps + Operations Lead

**Dependencies: **INF-01; module health; on-call owner

**User story: **As an operations team, I need monitoring and response runbooks so application, database, worker and provider incidents are detected and handled consistently.

**Acceptance criteria**

Logs, metrics, traces and health checks cover web, PostgreSQL, Redis, workers, outbox and external adapters.

Alerts have owner, severity, escalation and runbook reference.

Runbooks cover module outage, provider outage, worker backlog/dead-letter, central outage, failover, restore and incident communication.

Logs are minimized and do not expose identity secrets or clinical content unnecessarily.

**Evidence / traceability: **Operational dashboards, alert simulations, incident exercises and approved runbooks.  Source: INF-T10..18; IT-001..003; NFR-AVL.

### INF-04  |  Complete security hardening and capacity sizing

**Priority: **P1   |   **Owner: **Security Lead + DevOps + QA

**Dependencies: **INF-01; pilot volume and network survey; IAM/tenant tests

**User story: **As a security and platform owner, I need tested security controls and a capacity model so production sizing and risk decisions are evidence-based.

**Acceptance criteria**

TLS, encryption at rest, managed secrets/keys, privileged access, vulnerability scanning and patch processes are implemented.

Independent penetration test and remediation are completed before live pilot.

Capacity model uses real pilot survey data and workload test results; assumptions and headroom are explicit.

No unresolved critical security finding remains at pilot go-live.

**Evidence / traceability: **Threat model, penetration test closure, bill of materials and measured capacity report.  Source: NFR-SEC; INF-T09/18; E8 security/performance.

## EP-15 — Pilot site readiness and go-live

### PILOT-01  |  Select tertiary pilot and appoint site governance

**Priority: **P0   |   **Owner: **Programme Sponsor + Hospital Director/MS

**Dependencies: **GOV-01/02; E9 candidate dossier

**User story: **As the programme sponsor, I need one selected tertiary hospital with named clinical, product and IT counterparts so the pilot can be surveyed and accepted.

**Acceptance criteria**

One candidate is formally selected by the competent authority; LRH/KTH/MMC remain examples until approved.

Clinical, product, hospital IT and operational champions are named and accept roles.

Site access, survey windows, governance and escalation are approved.

No candidate is described as assessed or ready without evidence.

**Evidence / traceability: **Signed selection record and site-owner register.  Source: Architecture §18; ORG; E9.

### PILOT-02  |  Complete actual pilot site survey and baseline

**Priority: **P1   |   **Owner: **Hospital IT Lead + Product Owner + Department Champions

**Dependencies: **PILOT-01; E9 survey templates; data governance

**User story: **As a delivery team, we need actual site evidence so configuration, migration, devices, staffing and workload reflect the chosen hospital.

**Acceptance criteria**

Current workflows, 41 capabilities, staffing, resources, devices, network, legacy systems and operational volumes are documented from evidence.

All survey facts identify source, owner, date and confidence; unknowns remain TBD.

Clinical protocols, finance policy, interfaces and downtime ownership are assigned to competent approvers.

Privacy rules prohibit copying identifiable patient data into consumer AI or unsecured project artifacts.

**Evidence / traceability: **Completed signed site dossier, evidence register and resolved/assigned E9 TBDs.  Source: ORG; E9-TBD-01..16; INF capacity inputs.

### PILOT-03  |  Configure pilot and rehearse synthetic seed/reset plus approved migration

**Priority: **P1   |   **Owner: **Implementation Lead + Data Migration Lead + QA

**Dependencies: **PILOT-02; ORG-01..05; DB migration pipeline; E10 artifact verification

**User story: **As a pilot implementation team, I need deterministic synthetic fixtures and a rehearsed migration path so test environments are reproducible and any real-data migration remains separately governed.

**Acceptance criteria**

E10 artifact, manifest, schema version and fixture identifiers are verified and pinned before CI/staging use.

Seed/reset scripts are environment-guarded and cannot target staging/production accidentally.

Synthetic identifiers cannot resolve to real persons and are clearly marked SIMULATED.

Any real legacy migration uses a separate approved mapping, privacy/legal basis, reconciliation and rollback plan; synthetic fixtures are never promoted as real patient records.

**Evidence / traceability: **Verified E10 artifact manifest/checksums, seed/reset tests and separate migration rehearsal evidence.  Source: E9; E10; DB §16; E8 migration/UAT.

### PILOT-04  |  Run pilot readiness, paper parallel-run and go-live decision

**Priority: **P0   |   **Owner: **Programme Board + Hospital Director/MS + Clinical Safety

**Dependencies: **PILOT-01..03; QA-01..04; INF-01..04

**User story: **As the programme board, I need a documented go/no-go decision after end-user testing and controlled parallel operation so live clinical use begins only when evidence is sufficient.

**Acceptance criteria**

All mandatory workflow, security, privacy, performance, backup/restore and site acceptance gates have evidence.

No open critical/high safety or security defects remain; medium defects have approved remediation and owner.

Paper parallel-run, rollback, staff training, support desk, incident escalation and downtime procedures are rehearsed.

Hospital Director/MS and provincial programme authority issue a recorded go/no-go decision.

**Evidence / traceability: **Signed readiness pack, parallel-run/rollback records, hypercare plan and formal go-live approval.  Source: Architecture G0–G6; E8/E9; MOD §28.2.

# 6. Dependency map and critical path

| **Build wave** | **Modules / work** | **Exit condition before downstream work** |
| --- | --- | --- |
| Wave 0 — Shared foundation | EP-00/EP-01/EP-02; M01 identity/access/tenancy; schema, shared contracts and migration baseline | Global vs tenant scope, role/session/permission, command/error/event types and migration process are frozen and tested. |
| Wave 1 — Hospital and patient foundations | M02 hospital registry/onboarding; M03 patient identity; M18 provider adapter skeleton; M19 audit primitives | Hospital registry, department scope, patientId/identity states, outbox and audit exist; providers may be simulated. |
| Wave 2 — Encounter and front door | M04 encounters; M05 ER; M06 OPD/scheduling; M07 queue/token | Patient/encounter/schedule/queue contracts are stable; emergency interruption and OPD patient choice work end to end. |
| Wave 3 — Diagnostics and inpatient core | M08 laboratory; M09 radiology; M10 IPD/beds/discharge | Result release, PACS reference, specimen custody and atomic bed assignment are tested. |
| Wave 4 — Advanced hospital operations | M11 OT; M12 pharmacy/stores/CSSD; M13 HR/rostering; M14 works/maintenance; M15 IT helpdesk | Staff, resource, stock, bed, schedule and maintenance contracts are consumed without private aliases or duplicate writes. |
| Wave 5 — Finance, compliance and reporting | M16 finance/payer; M17 complaints/corrections; complete M18 integrations; M19 dashboards/reports | Billable events, provider reconciliation, complaint routing and dashboards use stable audited data. |
| Wave 6 — Site activation | Configured modules for selected hospital; site-specific testing, UAT, training and go-live | Every enabled service and relevant role passes its own site acceptance; authorized hospital and provincial approvers sign off. |

## 6.1 Explicit dependency constraints

DB-01 through DB-04 and the Wave 0 identity/tenant/contract freeze are critical path. Downstream module feature branches are not Ready until their consumed entities and contracts are published.

M02 configuration precedes site activation; M03 identity precedes encounter and patient workflows; M04/M05/M06/M07 underpin diagnostics and downstream operations.

M08/M09 depend on encounters, queues, resource/service configuration and provider adapter boundaries. M10 depends on encounters, bed resources, pharmacy and finance flows where applicable.

OT booking depends on theatre/session configuration, staff deployment/schedule, bed/PACU and equipment/resource holds; the resource bundle must be atomic.

Finance depends on billable source events and durable outbox/integration handling. Reports depend on stable, audited source data and approved KPI definitions.

Hospital activation depends on E9 site evidence, E7 infrastructure readiness, E8 executed site tests, E10 verified synthetic fixtures for non-production, training and signed approvals.

# 7. Proposed sprint / increment plan

This is a sequencing proposal, not a calendar commitment. The team may split or combine increments after refinement. A two-week sprint cadence may be adopted by the Product Owner and delivery lead, but no duration or velocity is assumed by this document. Do not assign story points until a delivery team has established capacity and baseline velocity.

| **Increment** | **Candidate focus** | **Typical exit evidence** |
| --- | --- | --- |
| Sprint 0 / mobilisation | GOV-01..04; refresh blocker register; select approval owners; confirm MVP and Definition of Ready | Signed scope/owners; updated G0 blocker register; open decisions assigned. |
| Sprint 1 / schema contract | DB-01..04; INT-01 contract review; E3 permissions alignment | Executable schema, migration path, tenant test baseline, shared contracts approved. |
| Sprint 2 / platform foundation | PLT-01..04; IAM-01/02; INF-01 initial environments | Protected repo/CI, auth, scope checks, domain command layer, audit/outbox foundation. |
| Sprint 3 / hospital and patient | ORG-01..05; PAT-01..04; INT-02 simulated adapter skeleton | Hospital config and patient identity paths tested with deterministic synthetic fixtures. |
| Sprint 4 / encounter and emergency | CARE-01; ER-01; first clinical simulation suite | Encounter lifecycle, emergency temporary identity, clinician-approved triage tests. |
| Sprint 5 / OPD and queues | OPD-01; QUE-01/02 | Capacity-aware booking and durable queue with retry/concurrency evidence. |
| Sprint 6 / diagnostics | LAB-01/02; RAD-01 | Specimen custody/result release and imaging/PACS reference simulation pass. |
| Sprint 7 / inpatient | IPD-01/02 | Atomic bed assignment, transfer/discharge and bed-turnover states pass. |
| Sprint 8 / advanced operations A | OT-01..03; PHR-01/02; CSSD-01 if pilot scope requires | OT resource bundles and pharmacy/stock ledger paths pass domain tests. |
| Sprint 9 / advanced operations B | HR-01/02; WRK-01; IT-01 | Staff deployments, roster approval, maintenance holds and module health tested. |
| Sprint 10 / finance and governance | FIN-01..03; CMP-01; INT-02; SEC-01; REP-01 | Financial ledger/claims, complaints, outbox/webhooks, audit and KPI evidence. |
| Sprint 11 / integrated hardening | QA-01..04; INF-02..04 | E8 tests executed, security/performance/DR results captured, defects triaged. |
| Sprint 12 / pilot rehearsal | PILOT-01..04; site configuration, training, parallel run and rollback | Site acceptance evidence, readiness pack and formal go/no-go decision. |

# 8. Roles and accountability

| **Role** | **Accountability in this backlog** |
| --- | --- |
| Programme Sponsor / Board | Owns programme scope, pilot selection, government-level approvals, risk acceptance and go/no-go. |
| Product Owner | Owns priority, MVP boundary, story refinement, acceptance coordination and change control. |
| Solution Architect / Technical Lead | Owns architecture alignment, module boundaries, shared contracts, technical sequencing and technical exceptions. |
| Data Architect / DBA | Owns canonical schema, data integrity, migrations, tenancy relationships, backup/restore evidence and database performance. |
| Clinical Safety / Clinical Informatics | Owns clinical protocols, triage/override rules, clinical simulation oracles and clinical UAT approval. |
| Security / Privacy / Legal | Owns role/privacy controls, threat assessment, break-glass, data governance, retention and security gate review. |
| Module Owners | Own domain entities, commands/queries/events, workflows, validations, tests, release notes and module DoD. |
| Integration Lead | Owns partner liaison, adapter boundaries, webhook security, contract conformance and reconciliation. |
| QA Lead | Owns E8 traceability, test execution, defect workflow, test evidence and release-gate reporting. |
| DevOps / Operations | Own environments, CI/CD, secrets, observability, backup/DR, capacity, incident procedures and deployment evidence. |
| Hospital Director/MS and Champions | Own site facts, staff participation, operational workflow review, training, local readiness and site acceptance. |

# 9. Definition of Ready

A story may enter a sprint only when all applicable conditions below are met:

It has a stable story ID, one accountable owner, priority, outcome and explicit scope/exclusions.

Its SRS requirement IDs and controlling module/data/permission/API references are recorded.

Acceptance criteria are testable and include authorization, tenant, audit, state, duplicate/retry and failure cases where relevant.

All blocking upstream stories and authority decisions are complete or the story is explicitly designed to use an approved, versioned contract fixture.

No unresolved ambiguity is being hidden by an invented field, role, provider payload, clinical rule, fee value or operational capacity.

The team has reviewed the story, identified test data and agreed an estimate based on current capacity.

# 10. Definition of Done

A story/module is accepted only when all applicable items pass. A document draft or generated code without review is not Done.

Scope matches the approved story/module specification and traceability links are complete.

Code is reviewed and merged through version control; canonical entities/fields and published contracts are used.

Migrations are reviewed; migration-from-empty and upgrade tests pass; generated clients/types compile.

Server-side authentication, permission, active deployment, hospital scope and care/task relationship are enforced.

Unit, contract, integration and E2E tests pass; tenant-negative, concurrency and failure/retry tests are included as appropriate.

Audit, idempotency, transaction and outbox behaviors are verified; no duplicate or lost business event remains.

Clinical/security/legal/finance policy approval is attached where the behavior depends on a competent authority.

Synthetic fixtures are reproducible, clearly marked, safe and version-pinned; no actual patient identifiers or production credentials are in fixtures.

Operational behavior, safe user errors, observability, runbook, accessibility/usability notes and support material are updated.

No unresolved critical/high defect remains for the relevant gate; residual medium risks have an approved owner and plan.

# 11. Release and go/no-go gates

| **Gate** | **Required backlog evidence** | **Decision owner** |
| --- | --- | --- |
| G0 — before feature coding | P0 blockers assigned and closed or formally accepted; post-mortem; signed pilot scope; clinical policy owners; schema/tenancy design; provider owners; security/privacy review started. | Programme Sponsor + Architecture Board |
| G1 — before pilot data is loaded | Tenant-negative tests; identity merge; role matrix; audit; encryption/secrets; migration; backup/restore; synthetic data assurance. | Security + Data Owner + QA |
| G2 — before clinical UAT | Complete vertical workflows; no critical integrity defects; clinical simulations; emergency/override/downtime; pharmacy and bed concurrency. | Clinical Safety Board + Hospital Champions |
| G3 — before pilot live go-live | Independent penetration test; load/DR/restore; support desk; staff training; migration rehearsal; parallel run; rollback rehearsal; director sign-off. | Pilot Hospital Director + Programme Board |
| G4 — before each rollout wave | No unresolved Sev-1/critical incident; local config/users/migration/training validated; support and monitoring active. | Rollout Manager + Site Director |
| G5 — government handover | Security/clinical assurance pack; KPI and SLA evidence; runbooks; DR evidence; TCO/capacity model; service ownership accepted. | Government Programme Board / Procuring Authority |

# 12. Open decisions and managed dependencies

| **Dependency / decision** | **Owner** | **Blocks or affects** | **Required handling** |
| --- | --- | --- | --- |
| Pilot tertiary hospital and departmental champions | Programme Sponsor / Hospital Director | E9 final survey, UAT, workload/capacity, local config | Select one site; obtain signed owner register and survey access. |
| Clinical triage, emergency, OPD and OT priority protocols | Clinical Governance / Specialty Leads | ER, OPD, queues, OT, clinical simulation and UAT | Use TBD/configurable rules until approved; no developer inference. |
| CNIC/B-Form official identity verification contract | Identity/Data Authority + Government counterpart | Production identity verification | Simulated fixtures in non-production; no invented provider schema. |
| Sehat Card Plus / payer contract and credentials | Payer Authority + Integration Lead | Production claims and reconciliation | Obtain official payloads, authentication, error semantics, sandbox, SLA and certification. |
| PACS/LIS/RIS and messaging counterpart interfaces | Provider owners + Hospital IT | Radiology, laboratory, notifications and production integrations | Versioned provider-specific specs and conformance tests before production activation. |
| Privacy, legal basis, consent, retention, MLC and minors policy | Legal / Data Controller / Privacy Owner | Patient portal, cross-hospital records, logs, export, retention | Approve data governance and privacy assessment; keep sensitive data out of consumer AI. |
| Fee schedules, exemptions, refunds and cashier delegation | Provincial + Hospital Finance | Finance UAT and invoicing | Signed fee authority, effective dates, maker-checker and reconciliation rules. |
| Hosting/data-centre site, procurement and hardware sizing | Government IT / Infrastructure Authority | E7 provisioning, capacity, resilience and production go-live | Confirm location/network/storage/security; use measured site workload. |
| Backup retention, key management and incident ownership | Data Governance + Infrastructure + Security | E7 restore/DR and operational readiness | Approve retention and managed key provider; rehearse full restore and key recovery. |
| Roster optimization/fairness policy and qualification source | HR / Workforce Authority | HR rostering and coverage acceptance | Agree hard constraints, soft objectives, tie-breakers and override rules. |

# 13. Risks and mitigations

| **Risk** | **Potential impact** | **Mitigation / control** |
| --- | --- | --- |
| Premature coding before schema and contract freeze | Conflicting model names, migration rework, incompatible module branches | Enforce DB-01..04 and INT-01 gate; block dependent branches until contracts are published. |
| Broad end-state scope enters pilot without selection | Long unfinished build, missed go-live and unclear acceptance | GOV-01 signs one pilot MVP and tags all backlog items by release wave. |
| Clinical rules are inferred from examples | Unsafe routing, delays or inappropriate escalation | GOV-04 requires clinical owner approval; QA uses signed clinical oracle and simulation. |
| Tenant guard incomplete | Cross-hospital disclosure or unauthorized changes | DB-02/PLT-02 require model-by-model access inventory, negative tests and independent review. |
| Provider interface unavailable or changed | Integration delays or false claims of external verification | Use SIMULATED adapters; production gate requires official versioned contract and conformance. |
| Synthetic fixtures not reproducible / not pinned | Flaky tests, mismatched IDs and unsafe resets | PILOT-03 verifies manifest/schema/checksums and guards seed/reset targets by environment. |
| Infrastructure targets mistaken for guarantees | Unrecoverable outage or undersized deployment | QA-03/INF-02 measure RPO/RTO and capacity; approval required before commitment. |
| Document status mistaken for implementation acceptance | False readiness confidence | Keep draft, approved, implemented, tested and accepted states separate in project tracker. |

# 14. Backlog governance and change control

Product Owner owns the prioritised backlog; the Architecture Board owns topology and cross-module boundary decisions; competent domain authorities own clinical, legal, finance and government policy.

Every change to SRS scope, schema entity/field, canonical identifier, permission, module ownership, API/event payload, state machine or transaction invariant requires a change request.

A change request records reason, source/authority, affected stories and SRS IDs, schema/API/test impacts, migration/rollback impact, security/privacy/clinical risk, version and approver.

No module branch may bypass the owning module command or write another module’s tables. No local DTO, enum or alias is permitted when a shared contract exists.

AI-generated code, tests, seed fixtures and documentation are proposals until reviewed by an accountable human, executed in CI and accepted with evidence.

Update the backlog, traceability plan, module specification, API/data documents and operational runbooks together where a change affects them.

# 15. Immediate next actions

Appoint and record the named Product Owner, Technical Lead, Data Architect, Clinical Safety Lead, Security/Privacy Lead, QA Lead, DevOps Lead and module owners.

Refresh the project tracker blocker register. Confirm which prior P0 items are closed by evidence and which remain open; do not carry forward stale status.

Complete E2 — Authoritative Prisma Schema and the schema/tenant/migration exit evidence before parallel module implementation.

Freeze shared API/module contracts (E6) with module owners; keep official provider contracts explicitly pending until counterpart specifications arrive.

Complete pilot site selection and the evidence-based E9 survey; do not assume LRH, KTH or MMC is selected.

Verify and commit the reported E10 synthetic data package with manifest, schema version, checksums, deterministic fixtures and safe seed/reset scripts.

Convert each story into the project issue tracker with owner, dependencies, acceptance tests, estimate and status; then run Sprint 0/G0 planning.

# Appendix A. Story count and priority summary

| **Measure** | **Count / value** |
| --- | --- |
| Total proposed stories | 64 |
| P0 stories | 22 |
| P1 stories | 41 |
| P2 stories | 1 |
| Epics | 16 |
| Module ownership boundaries | 19 (M01–M19) |
| Department/service capability templates | 41 (configuration instances, not separate apps) |
| Requirements baseline | 252 numbered SRS entries; mapped in E8 to planned tests, not yet test execution proof |

# Appendix B. Traceability guide

| **Backlog area** | **Primary SRS / source mapping** |
| --- | --- |
| Governance / scope | ORG; IAM; NFR; Architecture §§1,18,19; G0 blocker register |
| Schema / database | All modules; canonical ERD/Data Dictionary §§1–17; E8 DATA/CON suites |
| Identity / patient | IAM-001..012; PAT-001..018; BR-001..006; AUD |
| Encounter / front door | ENC-001..005; ER-001..006; OPD-001..010; QUE-001..012; BR-007..010 |
| Diagnostics / inpatient | LAB-001..015; RAD-001..011; IPD-001..012; INT; BR-011 |
| OT / pharmacy / HR / works | OT-001..013; PHR-001..009; CSSD-001; STR-001; HR-001..009; MNT-001..007; IT-001..003; BR-010/012/013 |
| Finance / compliance / reporting | FIN-001..015; CMP-001..008; REP-001..009; INT-001..010; AUD-001..011; BR-014/015 |
| Quality / infrastructure / site | NFR; E8 planned test matrix; E7 INF-T01..18; E9 site baseline and open decision register; E10 verified synthetic fixtures |

# Appendix C. Source documents reviewed

KP Provincial HMS Final Architecture v1.5 (10 November 2026), especially §§18–19 and Appendix E (E1–E12), Appendix D (ADRs) and Appendix F (41-service registry).

KP Provincial HMS Software Requirements Specification SRS v0.1 (252 numbered requirement entries, business rules, NFRs, use cases, TBD and verification sections).

KP Provincial HMS Master Database ERD & Data Dictionary v0.1 (canonical models/fields, scope, constraints, state machines, transactions, seed-data and TBD rules).

KP Provincial HMS Roles & Permissions Matrix v0.1.

KP Provincial HMS API & Module Contracts v0.1 (proposed internal contract names, provider adapters, webhooks, worker and repository rules).

KP Provincial HMS Master Module Specifications v0.1 (19 module ownership boundaries, build waves, parallel work rules and module DoD).

KP Provincial HMS Configuration Catalogue v0.1 (41 configurable service capability templates and per-hospital controls).

KP Provincial HMS Infrastructure & Deployment Design v0.1 (E7).

KP Provincial HMS Testing & Traceability Plan v0.1 (E8; planned traceability and test suites, not execution results).

KP Provincial HMS Pilot Site Baseline v0.1 (E9; site-selection and survey dossier, not evidence of an approved/ surveyed pilot).

KP Provincial HMS Project Tracker.xlsx (earlier blocker and phase snapshot; statuses require refresh before sprint use).

Project handoff statement for E10 Synthetic Data Pack: reported generated and validated; artifact manifest and repository version must be confirmed before implementation use.

| **FINAL CONTROL** This backlog is a proposed execution baseline. It becomes the team’s committed plan only after Product Owner prioritisation, owner assignment, dependency refinement, G0 approval and confirmation of delivery capacity. Passing a documentation milestone does not authorize clinical production use or close implementation acceptance gates. |
| --- |

KP-HMS-DEL-001  |  v0.1  |  11 November 2026  |  Page