                                                                                  KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




FINAL ARCHITECTURE
BLUEPRINT
Provincial Hospital Management System
Government Hospitals of Khyber Pakhtunkhwa


 DOCUMENT STATUS Version 1.5 - consolidated project-owner-approved architecture baseline. Supersedes the
 v1.4 working amendment and resolves the identified conflicts in the v1.3 examples. This is not a Government-
 issued approval, clinical certification or production authorization.


Base architecture: KP Provincial HMS Architecture Blueprint v1.3, dated 08 November 2026

Amendment baseline: Approved project decisions captured through 10 November 2026

Issue date: 10 November 2026

System coverage: All participating KP government hospitals - tertiary, DHQ and THQ

Architecture style: Centrally operated modular monolith; one logical PostgreSQL database with tenant-scoped
hospital operations

Initial delivery: Responsive browser-based application; kiosk hardware excluded from initial release

Purpose: Authoritative baseline for detailed system design, schema engineering, implementation planning and
controlled pilot delivery




                                 Project architecture baseline - 10 November 2026 | Page 1
                                                                                      KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




Document Control and Governance
    Field                                                         Value

                                                                  KP Provincial Hospital Management System - Final
    Title
                                                                  Architecture Blueprint and Technical Specification

    Version                                                       1.5 - consolidated final project architecture baseline

                                                                  Version 1.4 working amendment; v1.3 is retained as the
    Supersedes                                                    historical source baseline, not as the controlling specification
                                                                  where corrected here.

    Prepared for                                                  KP Provincial Hospital Management System project

                                                                  Decisions explicitly approved by the project owner during the
    Approval basis
                                                                  architecture review through 10 November 2026.

                                                                  Approved project architecture baseline for the next detailed-
    Document status
                                                                  design phase.

                                                                  Government policy approval, clinical protocol approval,
                                                                  legal/privacy approval, procurement, and official interface
    Authority limitation
                                                                  certification remain the responsibility of the competent
                                                                  authorities.




How to read this document
This document consolidates the original architecture and all subsequently approved project decisions into one
controlling specification. It preserves the original system vision, module scope, technology direction, departmental
registry, HR/rostering, maintenance, discharge, integration and rollout concepts, while correcting contradictions
and unsafe implementation examples.
Where this document corrects an original example or statement, this v1.5 specification takes precedence. Where
an original module is not materially changed, its original intent is retained and summarized here. Detailed source-
code implementation is a next-phase deliverable; code excerpts in the historical source were illustrative and are
not treated as a complete executable schema.

    IMPORTANT DISTINCTION Architecture decisions are approved at the project level. Hospital-specific clinical
    rules, government fee policies, legal retention periods, production credentials, official API contracts and
    infrastructure procurement must still be validated by their authorized owners before live operation.



Contents
      Executive Summary and Architecture Readiness
      1. Programme Context, Vision and Scope
      2. Design Principles and Architecture Decisions
      3. Solution Architecture, Technology Stack and Web Interfaces
      4. Provincial Governance, Hospital Registry and Role Model
      5. Patient Identity, Longitudinal Record and Core Data Architecture
      6. Zero-Parchi Patient Journey, OPD and Emergency Care
      7. Queue Management and Smart Doctor Allocation
      8. Laboratory, Radiology and Diagnostic Services
      9. IPD, Bed Allocation, OT Scheduling and Surgical Waiting Lists
      10. Pharmacy, Stores and CSSD
      11. HR, Staff Deployment and Rostering
      12. Maintenance, Housekeeping and IT Helpdesk
      13. Finance, Billing, Fees and Reconciliation
      14. External Integrations and Durable Processing
      15. Dashboards, Reports and Patient Access
      16. Security, Privacy, Audit and Compliance


                                     Project architecture baseline - 10 November 2026 | Page 2
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



      17. Availability, Disaster Recovery and Degraded Operations
      18. Hospital Onboarding, Testing and Go-Live
      19. Implementation Roadmap, Gates and Success Measures
      Appendix A. Corrected Logical Data Catalogue
      Appendix B. Important State Machines and Transaction Rules
      Appendix C. Corrected Architecture Defects and Superseded Examples
      Appendix D. Architecture Decision Records
      Appendix E. Next-Phase Engineering Deliverables
      Appendix F. Complete Departmental Registry Retained from v1.3
      Glossary


Executive Summary and Architecture Readiness
The KP Provincial HMS is one centrally operated, province-wide hospital management platform for participating
government hospitals. It provides one patient identity across facilities, hospital-specific encounters and
operational records, paperless clinical hand-offs, role-scoped access, transparent queues and schedules, auditable
financial and administrative operations, and provincial performance monitoring.
The architecture remains a modular monolith using one Next.js application core and one logical PostgreSQL
database/schema with hospitalId-based tenancy. The database is protected by a primary/standby high-availability
design, a geographically separate disaster-recovery capability and independent protected backups. Redis is an
acceleration and real-time messaging layer, not the authoritative store for patient, queue, stock or financial
records.

Controlling decisions
    Area                                                        Controlling architecture decision

                                                                Internal patientId UUID is the permanent primary key. CNIC or B-
    Patient identity                                            Form is mandatory for normal registration and is the unique,
                                                                searchable government identifier.

                                                                Emergency care begins immediately. Identity and registration are
    Emergency registration                                      completed in parallel or after stabilization using a temporary
                                                                emergency record where necessary.

                                                                One patient record follows the person across hospitals. Each
                                                                hospital visit is a separate encounter. Clinicians may read
    Centralized history
                                                                relevant history under care-purpose authorization; another
                                                                hospital cannot rewrite the original encounter.

                                                                One active Provincial Super Admin initially; two Provincial
                                                                Monitors initially; one primary Hospital Admin and one Hospital
    Governance
                                                                Monitor per hospital initially. Admin/monitor appointments can
                                                                be expanded by authorized Super Admin.

                                                                DCs and monitors can see all-hospital or assigned-facility
    Monitoring privacy                                          aggregate operational data as configured, but cannot view
                                                                identifiable patient records or take operational actions.

                                                                No hard-coded hospital limit. Add hospitals through the global
    Hospital expansion
                                                                Hospital Registry and configuration/onboarding workflow.

                                                                Patient Portal, Hospital Portal and Provincial Command Centre
    Web-first                                                   are responsive browser interfaces. Physical kiosks are not in the
                                                                initial build scope.

                                                                Software routes and records work. Qualified professionals and
    Clinical authority
                                                                approved hospital policies determine clinical care and protocols.

                                                                Operational billing, fee schedules, cash collection, refunds and
    Finance                                                     reconciliation are included. Payroll and full double-entry
                                                                government accounting remain outside scope.

                                                                Production-shaped provider adapters are built now; live
    External services                                           government verification/claims are activated only after official
                                                                specifications, credentials and approvals are supplied.




                                   Project architecture baseline - 10 November 2026 | Page 3
                                                                                  KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



Readiness decision

 GO TO DETAILED SYSTEM DESIGN The architecture is ready to move to the next phase: full ERD,
 authoritative Prisma schema, permission matrix, module specifications, integration contracts, deployment
 design and test traceability. Feature development must begin only after those engineering artefacts are
 reviewed and the first pilot hospital and clinical policy owners are identified.


This document does not mean that the system is already clinically validated, government-approved, fully
implemented, connected to official government APIs or certified for production. Those are separate release and
acceptance gates.




                                 Project architecture baseline - 10 November 2026 | Page 4
                                                                                          KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




1. Programme Context, Vision and Scope
1.1 Programme context
The programme is a single, centralized, multi-tenant Hospital Management System serving government hospitals
across Khyber Pakhtunkhwa, including tertiary teaching hospitals, District Headquarters hospitals and Tehsil
Headquarters hospitals. The original blueprint names Lady Reading Hospital (LRH), Khyber Teaching Hospital
(KTH) and Mardan Medical Complex (MMC) as tertiary examples. These are registry/configuration records, not
hard-coded limits or separate deployments.
The system replaces paper parchi and paper-based hand-offs with digital registration, tokens, clinical orders,
worklists, prescriptions, reports, admission/discharge workflows and audit records. Clinical waiting may still
occur due to service demand or clinical priorities; the objective is to remove avoidable queues caused by carrying
paperwork between counters and to make service order visible and accountable.

1.2 Vision

    VISION Every patient has one provincial patientId linked to a mandatory CNIC or B-Form for normal
    registration. The patient can receive care at any participating government hospital; authorized clinicians can
    retrieve relevant prior history; each visit is traceable; hospital operations are paperless by default; and
    provincial authorities can monitor performance without viewing private patient charts.



1.3 Strategic objectives
    ID                                       Objective                                       Primary mechanisms

                                                                                             Shared codebase, global hospital registry,
                                             One provincial platform for all
    O1                                                                                       data-driven configuration and scoped
                                             participating government hospitals.
                                                                                             hospital workspaces.

                                                                                             Responsive portals, patient identity, digital
                                             Zero-Parchi clinical and operational
    O2                                                                                       tokens, orders, results, e-prescriptions and
                                             workflows.
                                                                                             digital receipts.

                                                                                             patientId, CNIC/B-Form identity registry,
                                             One patient identity with longitudinal
    O3                                                                                       hospital-specific encounters and
                                             history across facilities.
                                                                                             authorized clinical history access.

                                                                                             Configurable rosters, doctor load
                                             Transparent staff, resource and surgical
    O4                                                                                       balancing, bed/OT allocation and auditable
                                             scheduling.
                                                                                             waiting lists.

                                                                                             Immutable ledgers, configurable fees,
                                             Accountable financial, pharmacy and
    O5                                                                                       stock traceability, maintenance tickets and
                                             maintenance operations.
                                                                                             approvals.

                                                                                             Aggregate command-centre dashboards,
    O6                                       Provincial oversight with patient privacy.      strict role/scope permissions and audit
                                                                                             monitoring.




1.4 In scope
        Patient identity and registration, patient portal, receptionist-assisted registration, emergency registration
         exception, OPD, ER and IPD.
        All enabled hospital departments and their clinic/ward/service configuration.
        Electronic diagnostic orders, laboratory and radiology workflows, result verification, PACS study references
         and patient result release.
        Pharmacy inventory/dispensing, central and sub-pharmacy stock, CSSD, stores and supply-chain workflows.
        Beds, admissions, transfers, discharge, OT scheduling, recovery/PACU and surgical waiting lists.
        Global staff identity, hospital deployments, HR, attendance inputs, leave and configurable rostering.
        Maintenance, housekeeping, asset availability and hospital/provincial IT helpdesk.



                                       Project architecture baseline - 10 November 2026 | Page 5
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



   Operational finance: charges, fees, receipts, cashier shifts, payment records, refunds, billing complaints and
    reconciliation.
   Administration, provincial command centre, DC and monitor dashboards, audit, reporting, security and
    integrations.

1.5 Out of scope for the initial architecture baseline
   Payroll and full double-entry government accounting; attendance and operational financial information may
    be exported to the responsible government systems.
   Physical kiosk hardware and kiosk-specific offline workflows. A kiosk client may be added later using the
    same secure application interfaces.
   Imaging image storage inside the HMS. PACS remains the image authority; the HMS stores study references,
    orders and radiology reports.
   Production activation of external government APIs before official specifications, credentials, legal/data-
    sharing approvals and partner testing access are provided.
   Automatic clinical decision-making. Software may route, calculate and alert, but qualified clinicians remain
    responsible for diagnosis, triage, admission, treatment and discharge decisions.

1.6 Assumptions and policy boundary
Normal registration requires CNIC or B-Form identity. Emergency care is the explicitly approved exception: a
temporary pending-identity emergency case may be created so treatment is not delayed. Hospital-specific
schedules, service catalogues, daily doctor capacities, direct-access diagnostic lists, clinical priority policies, fee
authorities and operational service targets are configuration/policy data approved by their competent owners. The
architecture does not invent local clinical rules.




                                   Project architecture baseline - 10 November 2026 | Page 6
                                                                                            KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




2. Design Principles and Architecture Decisions
 Principle                                                              Architecture rule

                                                                        The server and database own authoritative state. The browser
 Server is the system of record                                         cannot finalize queue, bed, stock, billing, admission, schedule or
                                                                        claim state.

                                                                        patientId is permanent. CNIC/B-Form is mandatory and unique
 One patient, one provincial identity
                                                                        for normal registration, but is not the database primary key.

                                                                        No per-hospital code branch or database. Hospital-specific
 Hospital expansion by configuration
                                                                        capability is expressed as registry/configuration data.

                                                                        The system may recommend a queue/slot and enforce approved
 Clinical authority stays with professionals
                                                                        policy; it does not independently diagnose or determine care.

                                                                        Hospital operational data stays scoped to its hospital. Relevant
 Tenant isolation plus care-based sharing                               clinical history can be read across hospitals by authorized
                                                                        clinicians for a legitimate care purpose.

                                                                        Administrative and monitoring roles do not automatically confer
 Least privilege
                                                                        clinical-record access.

                                                                        Important reads, writes, overrides, approvals, exports,
 Traceability by default
                                                                        schedule/fee changes and background operations are audited.

                                                                        PostgreSQL is authoritative for clinical, queue, stock and billing
 Durability before speed
                                                                        state. Redis is cache/pub-sub, not the sole record of truth.

                                                                        External calls are asynchronous or have approved fallback paths;
 Integration failure must not block care
                                                                        clinical care does not wait for payer/SMS/API round trips.

                                                                        Local settings are editable only within delegated boundaries;
 Configuration with controlled authority
                                                                        provincial policy takes precedence.




2.1 Decision ownership
Architecture decisions are project-owner-approved design baselines. Clinical protocols require clinical governance
approval; provincial policy changes require the competent provincial authority; legal/privacy matters require the
designated data controller/legal authority; production deployment requires the programme/government release
authority. A technical Super Admin can implement approved configuration but cannot substitute for a clinical or
statutory decision-maker.

2.2 Change control
Changes to this architecture are recorded as a new versioned Architecture Decision Record (ADR) containing
context, options considered, decision, owner, impact, effective date and acceptance tests. An approved decision is
not silently changed in implementation. If evidence requires reversal, the change must supersede the prior ADR
and identify affected modules, data migrations and tests.




                                           Project architecture baseline - 10 November 2026 | Page 7
                                                                                       KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




3. Solution Architecture, Technology Stack and Web Interfaces
3.1 Overall topology
 Layer                                   Components                                       Responsibilities

                                                                                          Responsive browser interfaces. Screen
                                         Patient Portal; Hospital Portal; Provincial
 Client                                                                                   access is determined by role and scope; no
                                         Command Centre
                                                                                          client-side state is authoritative.

                                                                                          Authenticate session, resolve hospital slug
                                                                                          or command scope, apply coarse route
 Network boundary                        TLS/load balancer; Next.js proxy.ts
                                                                                          guard and pass trusted scope to server
                                                                                          runtime.

                                                                                          Render role-specific views; invoke server-
                                         Next.js App Router; React Server
 Application core                                                                         only domain command/query services;
                                         Components; Server Actions
                                                                                          validate state transitions.

                                         Patient, registration, queue, clinical, lab,     Modular business logic and explicit
 Domain modules                          radiology, pharmacy, IPD, OT, HR, finance,       module boundaries within a modular
                                         works, helpdesk, audit                           monolith.

                                                                                          Global entities and hospital-scoped rows;
                                         One logical PostgreSQL database/schema;
 Data                                                                                     transactions, relational integrity and row-
                                         Prisma ORM
                                                                                          level allocation locks.

                                                                                          Queue display updates, pub/sub, cache and
                                                                                          ephemeral coordination. Rebuildable from
 Realtime/cache                          Redis
                                                                                          PostgreSQL; never the sole source of
                                                                                          patient/token/stock/billing truth.

                                                                                          Retryable external calls, follow-ups, roster
                                         Outbox worker; scheduled jobs;
 Workers                                                                                  solves, alerts, claim reconciliation and
                                         reconciliation worker
                                                                                          maintenance jobs.

                                                                                          Central provincial hosting, stateless web
                                         Container runtime; Kubernetes;
 Infrastructure                                                                           replicas, data HA/DR, backup, release
                                         monitoring; secrets/key management
                                                                                          management and observability.




3.2 Deployment style
Retain the original modular-monolith approach. One application repository contains domain modules with clear
ownership; one web application is the first-party UI. Separate deployable worker processes may handle outbox
events and scheduled jobs, but they call the same server-only domain command layer. Do not introduce
microservices or one database per module without measured justification and a superseding ADR.

3.3 Technology baseline
The original v1.3 technology baseline is retained as the project baseline: Next.js 16 App Router, React 19.3, Node.js
26 LTS, TypeScript 7 strict mode, PostgreSQL 18, Prisma ORM 7, Redis 8, Auth.js v5, Docker containers and
Kubernetes 1.37. Exact patch versions, driver adapters and package compatibility must be verified and locked in
the repository at engineering kickoff; version names in the source blueprint do not replace a fresh compatibility
check.

 Layer                                   Baseline direction                               Implementation control

                                         Next.js App Router / React Server                Pin exact package versions in lockfile;
 Application
                                         Components                                       build/test in CI.

                                                                                          Compiler, lint and type-check required on
 Language/runtime                        Strict TypeScript; Node.js LTS baseline
                                                                                          every merge.

                                                                                          One authoritative schema; migrations
 Database/ORM                            PostgreSQL 18; Prisma 7                          reviewed and applied through release
                                                                                          pipeline.




                                   Project architecture baseline - 10 November 2026 | Page 8
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



 Layer                                  Baseline direction                             Implementation control

                                                                                       Rebuildable; no authoritative medical or
 Cache/queue display                    Redis 8
                                                                                       financial data stored only in Redis.

                                                                                       Short-lived/revocable sessions; server
 Authentication                         Auth.js v5
                                                                                       permission lookup remains authoritative.

                                                                                       Development, staging and production
 Deployment                             OCI containers / Kubernetes
                                                                                       promote the same image digest.




3.4 Repository/deployable units
 Unit                                                           Contents

                                                                Next.js pages, proxy, Server Actions, patient/hospital/command
 web
                                                                portals, external webhook endpoints.

                                                                External-provider submissions, message deliveries,
 worker-outbox
                                                                retry/reconciliation and claim status processing.

                                                                Roster generation, follow-up tasks, alert sweeps, retention tasks
 worker-jobs
                                                                and other scheduled jobs.

                                                                Controlled Prisma migration job using reviewed expand/contract
 migrate
                                                                migrations.

                                                                Server-only business services used by web actions, workers and
 shared domain layer                                            webhooks; common authorization, tenant context, validation,
                                                                audit and idempotency.




 WRITE-PATH CORRECTION The original phrase “Server Actions are the sole write path” is narrowed to the
 first-party UI boundary. Server Actions, background workers and webhook receivers must all invoke the same
 server-only domain command layer. No worker or webhook may bypass tenant checks, business invariants,
 audit or idempotency.



3.5 Web interfaces
 Interface                              Users                                          Main functions

                                                                                       Registration where supported; choose
                                                                                       hospital/department/doctor;
                                                                                       appointment/token status; notifications;
 Patient Portal                         Patients and authorized guardians
                                                                                       complaints; view own released records,
                                                                                       reports, prescriptions and discharge
                                                                                       summaries.

                                        Reception, doctors, nurses, pharmacists,       Role-specific registration, clinical,
 Hospital Portal                        lab/radiology staff, HR, finance, works, IT,   operational, scheduling, billing, stock,
                                        admin                                          ticketing and administration workspaces.

                                                                                       Hospital registry, role administration,
                                        Super Admin, DC, provincial and                province-wide aggregate monitoring,
 Provincial Command Centre
                                        compliance roles within their scopes           configuration and controlled
                                                                                       investigations.



Physical kiosks are excluded from the initial build. Receptionist-assisted registration provides access for elderly
people, children with parents/guardians, people unfamiliar with digital tools and patients who need assistance. A
kiosk interface can later become another client of the same secured services.

3.6 Module health and maintenance presentation
Each module exposes a health/availability state. An unavailable module may show a static maintenance/error
page while unrelated modules continue, provided the failing dependency is genuinely module-specific. The page


                                  Project architecture baseline - 10 November 2026 | Page 9
                                                                                 KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



must state that the action could not be completed and must not display a false success message. Where a common
dependency such as the central database, authentication service or core network fails, database-backed modules
may all be affected; a whole-system static maintenance page and downtime procedure are required. A modular
monolith cannot guarantee isolation from a shared database outage.




                                Project architecture baseline - 10 November 2026 | Page 10
                                                                                               KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




4. Provincial Governance, Hospital Registry and Role Model
4.1 Hospital registry and expansion
Hospital is a global/provincial registry entity, not a tenant-scoped model. It has a unique hospitalId, slug, official
name, district, facility tier/type, active status, effective dates and configuration. The original example that placed
Hospital beneath a tenant-scope schema heading is corrected: Hospital is global; hospital operations reference
hospitalId.
       No fixed number of hospitals is embedded in code. New facilities are added as registry/configuration records.
       Initial examples in the original blueprint (LRH, KTH, MMC and other DHQ/THQ facilities) are
        seed/configuration entries, not a limit.
       Each hospital enables only the departments, wards, beds, theatres, machines, pharmacies and services it
        actually operates.
       Hospital onboarding must pass the separate configuration, technical testing, end-user acceptance and go-live
        approval process in Chapter 18.

4.2 Provincial and hospital authority structure
    Scope / role                                    Initial allocation                             Authority and restrictions

                                                                                                   Owns platform administration, hospital
                                                                                                   registry, user/role assignment administration
                                                                                                   and appointment/suspension of hospital
    Provincial Super Admin                          One active appointment initially
                                                                                                   admins and monitors. Can control admins
                                                                                                   across all hospitals. No unrestricted clinical-
                                                                                                   record access by default.

                                                                                                   Read-only province-wide aggregate
                                                                                                   operational and performance monitoring.
    Provincial Monitors                             Two initially; expandable                      Cannot create users, edit settings, change
                                                                                                   schedules or take operational actions. No
                                                                                                   identifiable patient records.

                                                                                                   Read-only view of operational/performance
                                                                                                   data for all KP hospitals. Can filter by
    Deputy Commissioner (DC)                        As appointed by competent authority            district/hospital but cannot edit, approve or
                                                                                                   manage operations. No identifiable patient
                                                                                                   chart access.

                                                                                                   Manages assigned hospital administration:
                                                                                                   doctor/staff onboarding and assignments,
                                                                                                   department configuration, queues, local
                                                    One primary per hospital initially;
    Hospital Admin                                                                                 schedules within approved policy, hospital
                                                    expandable
                                                                                                   operations, fee settings where delegated,
                                                                                                   reports, complaints and ticket assignment. No
                                                                                                   automatic clinical-record access.

                                                                                                   Read-only aggregate monitoring of assigned
                                                                                                   hospital. Cannot change schedules, users, fees,
    Hospital Monitor                                One per hospital initially; expandable
                                                                                                   stock, records or operational settings. No
                                                                                                   identifiable patient records.

                                                                                                   Approves local schedules/rosters and
                                                                                                   designated hospital operational decisions
    Hospital Director / Medical Superintendent      Per hospital
                                                                                                   within delegated authority; clinical authority
                                                                                                   remains with authorized clinicians.

                                                                                                   Issues province-wide
                                                                                                   clinical/operational/fee/scheduling policies
                                                                                                   and cross-hospital directives within its legal
    Provincial Health / Finance policy authority    As designated by Government
                                                                                                   delegation. Exact government job titles and
                                                                                                   delegations are confirmed during detailed
                                                                                                   design.




    EXPANDABILITY The initial numbers are starting appointments, not database limits. The Super Admin can
    appoint additional Hospital Admins and Monitors and additional Provincial Monitors. The design starts with
    one active Provincial Super Admin; a replacement/handover is a controlled, audited process rather than
    multiple unrestricted super-admin accounts by default.


                                              Project architecture baseline - 10 November 2026 | Page 11
                                                                                            KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




4.3 Operational staff roles
 Role                                                                   Responsibility / permission boundary

                                                                        Clinical disposition, admissions confirmation, signed discharge and
 Consultant / Specialist
                                                                        clinical overrides with reasons.

                                                                        Consultations, orders and admission requests within defined
 Medical Officer / TMO
                                                                        authority; confirmation limits follow clinical policy.

                                                                        Triage within professional scope, nursing records, medication rounds,
 Nurse (ward/ER/OT)
                                                                        fault reporting and bed handover/cleaning request.

 Paramedic                                                              Pre-hospital findings, ambulance log and assigned ER support.

                                                                        Prescription validation, dispensing, allergy/interaction checks and
 Pharmacist
                                                                        inventory operations.

                                                                        Specimen/study worklists, processing, result entry and verification
 Lab Technician / authorized diagnostic professional
                                                                        only at the required qualification level.

                                                                        Patient registration, identity capture, assisted registration and
 Registration Officer
                                                                        permitted demographic corrections.

                                                                        Identity and demographic correction requests, duplicate review,
 Medical Records Officer                                                patient merge/reconciliation and records governance; no independent
                                                                        clinical amendments.

                                                                        Charges, invoices, payment investigation and billing complaints; no
 Billing Officer
                                                                        complete clinical chart by default.

                                                                        Approves delegated financial adjustments/refunds; cannot approve
 Finance Supervisor
                                                                        own transaction if maker-checker separation applies.

                                                                        Receives complaints, categorizes, routes, tracks and communicates
 Patient Support Officer
                                                                        resolution; only case-specific information.

                                                                        Detailed audit investigation under formally assigned, time-limited
 Compliance Officer
                                                                        scope; all detailed access audited.

                                                                        Bed turnaround, ward/theatre cleaning and housekeeping tasks;
 Janitorial / Housekeeping Staff
                                                                        separate from technical maintenance trades.

 Security Staff                                                         Gate-post duties, visitor incidents and security task records.

                                                                        Local device, account, network and HMS support tickets; no clinical
 IT Support
                                                                        data access.

 Administration Staff                                                   Scoped administrative configuration and reports.



Existing v1.3 roles and departments are retained. The additional roles above refine permissions where patient
identity, billing, complaints, compliance and technical support require separated duties. Roles are not hard-coded
as one fixed account each; assignments are configurable and scoped.

4.4 Role assignment model
Use User, Role, Permission and UserRoleAssignment records. Each assignment identifies roleId, scopeType
(PROVINCE, DISTRICT or HOSPITAL), scopeId, effectiveFrom, effectiveTo/status, assigning authority and audit
reference. StaffDeployment continues to identify where a person works and their department/designation. A
person may hold multiple roles only through explicit, non-conflicting scoped assignments.
Do not rely only on a long-lived JWT role claim. The server must validate the current account status, active
deployment and assignment version on protected actions; suspension, transfer or role removal must revoke or
invalidate sessions promptly.




                                          Project architecture baseline - 10 November 2026 | Page 12
                                                                                               KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




5. Patient Identity, Longitudinal Record and Core Data Architecture
5.1 Patient identity
    Entity                                                                Key fields / rules

                                                                          patientId UUID primary key; fullName; dateOfBirth; gender;
    Patient
                                                                          contact details; address; createdAt; recordStatus.

                                                                          identityId; patientId FK; identityType = CNIC or B_FORM;
    PatientIdentity                                                       protected identity value; normalized lookup hash;
                                                                          verificationStatus; source; verifiedAt; effective dates.

                                                                          patientId; guardian patient/user reference as appropriate;
    PatientGuardianLink                                                   relationship; authority evidence/status; effective dates; allowed
                                                                          portal actions.

                                                                          temporary emergency reference; local hospitalId; createdAt;
    EmergencyCase                                                         identityStatus=PENDING; possible matching attributes under
                                                                          restricted access; linked encounter; reconciliation status.



      patientId is the permanent internal primary key. CNIC/B-Form is not a technical primary key.
      For normal registration, CNIC or B-Form is mandatory and unique within its identity type across the province.
      Identity values must be encrypted/protected at rest. Exact-match lookup should use a normalized protected
       hash/index; raw identity numbers must not appear in logs, dashboards or URLs.
      Identity verification state must distinguish unverified, pending, verified, failed and unavailable. A
       development provider must never mark identity as officially NADRA-verified.
      Identity changes and patient merges are controlled, auditable Medical Records workflows; do not merge on
       name-only or approximate demographic match.
      Children may be linked to a verified parent/legal guardian through a separate guardian relationship.
       Guardian access is limited to approved child-record functions.

5.2 Cross-hospital patient record
    Data object                                                           Scope and ownership

                                                                          Global. One identity record is searchable from any participating
    Patient / PatientIdentity
                                                                          hospital by authorized registration staff.

                                                                          Hospital-scoped. A distinct episode/visit at one hospital; linked to
    Encounter
                                                                          patientId and hospitalId.

                                                                          Created by a qualified actor within a hospital encounter;
    ClinicalEntry / DiagnosticResult / Prescription
                                                                          immutable finalized history with versioned corrections.

                                                                          Patient-linked longitudinal summary assembled from approved
    Longitudinal MedicalRecord summary                                    encounter information. Read access is projection-based and
                                                                          purpose-controlled.

                                                                          Queues, bed assignments, local billing, pharmacy stock, rosters
    Hospital operational records                                          and maintenance are hospital-owned; not shared merely because
                                                                          a patient record is global.



When a patient treated at Hospital A later visits Hospital B, Hospital B searches CNIC/B-Form, resolves the same
patientId and creates a new encounter. Authorized clinicians at Hospital B can read relevant prior history for
treatment. Hospital B cannot rewrite Hospital A’s original encounter. Any correction is routed through a
controlled amendment process owned by the originating facility or authorized clinical governance.

5.3 Encounter and admission model
An Encounter is one hospital-specific care episode and carries patientId, hospitalId, encounterType (ER/OPD/IPD),
status, openedAt/closedAt, responsible service and source. When an OPD or ER clinician decides to admit the
patient, the original encounter remains intact as the origin. The system creates a linked Admission/IPD episode
with responsible consultant, admission decision, timestamps, ward/bed assignment history, orders, progress notes
and discharge details. Do not overwrite an OPD encounter type to IPD or erase its origin.


                                            Project architecture baseline - 10 November 2026 | Page 13
                                                                                        KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



5.4 Bed and admission history
Do not put a single unique bedId on every historical Admission row. A bed is reused over time. Use Bed and
BedAssignment: each assignment has bedId, admissionId, assignedAt, releasedAt, status and actor. Enforce at most
one active assignment per bed using a PostgreSQL partial unique constraint or equivalent transactional
constraint. All prior assignments remain stored.

 Bed operational state                                               Meaning

                                                                     Clinically and operationally available; no active assignment; not
 AVAILABLE
                                                                     under cleaning or maintenance hold.

 OCCUPIED                                                            Assigned to an active admission.

 CLEANING                                                            Patient has left; housekeeping/cleaning not yet released.

 OUT_OF_SERVICE                                                      Unavailable due to operational/clinical reason.



A maintenance hold/lock is a separate property from operational state. Resolving a maintenance ticket must not
automatically change OCCUPIED or CLEANING to AVAILABLE. A bed returns to AVAILABLE only after the
applicable clinical, housekeeping and technical release checks.

5.5 Global versus hospital-scoped entities
 Global / provincial entities                                        Hospital-scoped entities

                                                                     StaffDeployment, Encounter, Admission, Bed, BedAssignment,
 District, Hospital registry, Patient, PatientIdentity,              QueueTicket, OPDAppointment, DoctorSchedule, DiagnosticOrder,
 PatientGuardianLink, GlobalUser, Role, Permission, provincial       Specimen, ImagingStudy, Pharmacy stock/dispense,
 policy/fee schedule, Sehat enrolment reference.                     BillingLedgerEntry, Roster, ShiftAssignment, Asset,
                                                                     MaintenanceTicket, Complaint and ITSupportTicket.



Any entity that carries hospital operational data must include hospitalId directly or derive it through an explicitly
constrained parent relation. Use composite foreign-key constraints and indexes that include hospitalId to prevent
a row from one hospital being attached to another hospital’s local resource.




                                       Project architecture baseline - 10 November 2026 | Page 14
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




6. Zero-Parchi Patient Journey, OPD and Emergency Care
6.1 Initial web-based registration
1.   Patient enters the Patient Portal or attends the hospital reception desk.
2.   Patient selects the hospital where care is required. Existing identity is searched using CNIC/B-Form; normal
     registration requires a mandatory identity number.
3.   If the patient is not able to use the portal, the Registration Officer/receptionist performs assisted registration
     through the Hospital Portal.
4.   The system resolves or creates patientId, records identity verification state and opens a new hospital
     encounter.
5.   Patient selects department/specialty and, where enabled, a doctor or appointment slot. The system shows
     availability, current queue and expected waiting time.
6.   The system issues a digital token/appointment reference. No paper parchi is required for information transfer
     between departments.

6.2 Emergency care - care first

 NON-NEGOTIABLE No emergency patient may be delayed or denied emergency assessment, stabilization or
 treatment because identity or registration has not yet been completed.


7.  Patient arrives at ER, including ambulance arrival, unconscious or unidentified arrival. Qualified ER staff
    begin triage and stabilization immediately.
8. If identity is available, staff/reception searches the provincial Patient registry while care proceeds.
9. If identity is unknown, create an EmergencyCase/temporary emergency record with a temporary reference
    and PENDING identity status. It is not a normal CNIC/B-Form registration and is restricted to the emergency
    workflow.
10. Receptionist registers the patient in parallel during treatment when feasible; if not feasible, registration is
    completed after stabilization.
11. When identity becomes known, verify CNIC/B-Form through the available process, resolve matching
    candidates and link the emergency case and all associated orders/results to the correct patientId through
    authorized Medical Records reconciliation.
12. Preserve event time, entry time, author and reconciliation evidence. No clinical history may be lost during
    identity merge.
Do not merge on name or approximate demographics alone. Identity reconciliation is auditable and should be
reversible only through a controlled corrective process. Emergency clinical work is not held for NADRA or other
external service response.

6.3 ER triage and clinical priority
The original four-colour acuity model is retained: RED (resuscitation), ORANGE (very urgent), YELLOW (urgent)
and GREEN (standard). Qualified clinical staff perform triage; self-reported symptoms or a patient-facing symptom
chooser may assist routing but cannot replace professional triage. A triage nurse may escalate acuity with reason
and audit. Code Blue/resuscitation overrides ordinary queues and reserves required resources through a
transaction.

6.4 OPD patient choice
13. Patient chooses hospital and department/specialty.
14. System lists doctors qualified for that service and displays name, doctor type/specialty, duty availability, same-
    day queue, estimated waiting time and next available date.
15. System computes normalized workload using existing waiting patients, booked appointments, expected
    consultation duration, remaining duty hours, approved capacity and clinical priority.
16. System recommends eligible doctors with lower normalized workload while preserving the patient’s right to
    choose a doctor who still has capacity.
17. A non-empty queue does not automatically make a doctor unavailable. If the doctor is at configured same-day
    capacity, the patient is offered that doctor’s next available duty or another eligible doctor. The system must
    not silently substitute a different doctor.


                                   Project architecture baseline - 10 November 2026 | Page 15
                                                                                  KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



18. After selection, system allocates a token/appointment transactionally and displays the confirmed status and
    estimated waiting time.

6.5 Emergency effect on shared OPD resources
If an emergency requires a doctor or resource shared with OPD, the responsible clinical team may temporarily
interrupt only the affected OPD queue/resource. Unaffected doctors continue consultations. OPD patients receive
updated waiting estimates. The approved 15-20 minute interval is a configurable reassessment interval, not a fixed
maximum emergency delay and not a guarantee that OPD resumes after 20 minutes. Clinical staff determine when
care can safely resume.

6.6 Patient access
A patient authenticated to their own portal may view their own permitted and released medical information.
Patient portal authentication must not rely on possession of a CNIC/B-Form number alone. Patient/guardian
access, recovery and authorization must be designed to prevent account takeover and unauthorized disclosure.




                                 Project architecture baseline - 10 November 2026 | Page 16
                                                                                        KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




7. Queue Management and Smart Doctor Allocation
7.1 Queue data architecture
Every queue ticket is a PostgreSQL record linked to patientId, encounterId, hospitalId, queueId, service date, token
number, priority, current state, idempotency key and assignment/actor details. Queue rules, display templates, no-
show policy and operating hours are configuration data per service/hospital.

    SOURCE OF TRUTH CORRECTION PostgreSQL is the authoritative queue and token record. Redis provides live
    display cache/pub-sub and may accelerate sequence display, but Redis INCR alone must not be the sole token
    source. Token allocation and ticket creation occur in one database transaction with a uniqueness constraint and
    idempotency protection.



7.2 Token uniqueness and retry safety
        Use a database-backed counter/sequence or transactionally allocated QueueCounter keyed by hospitalId,
         queueId and serviceDate.
        Enforce unique (hospitalId, queueId, serviceDate, tokenNumber).
        Accept a request idempotency key so repeated browser submissions or network retries return the same ticket
         rather than creating duplicates.
        Queue display events can be republished from PostgreSQL after Redis restart or cache loss. Queue tickets must
         remain intact.

7.3 Queue states and transition rules
    State                                                           Meaning / allowed transition concept

                                                                    Ticket accepted and awaiting service; may be called, suspended or
    WAITING
                                                                    cancelled.

                                                                    Patient has been called; may enter service, be marked no-show or be
    CALLED
                                                                    recalled.

                                                                    Service has started; the queue should not treat the patient as
    IN_SERVICE
                                                                    unserved.

                                                                    Queue service is complete; downstream fulfillment status is stored
    SERVED
                                                                    separately.

                                                                    Patient did not respond; record attempt/time and allow authorized
    NO_SHOW
                                                                    recall policy.

                                                                    Temporarily paused, for example due to emergency interruption; it is
    SUSPENDED
                                                                    not deleted or lost.

    CANCELLED                                                       Cancelled by authorized action with reason; historical ticket remains.

    CLOSED                                                          Queue lifecycle complete.



Do not use DISPENSED as a QueueTicket state. Dispensing is a pharmacy fulfillment record/status. Queue service
state and downstream business outcome are separate state machines. Every call, skip, no-show, recall, priority
change, reassignment and cancellation is written to a QueueEvent history and the audit log.

7.4 Priority disciplines
    Queue family                                                    Default prioritization principle

                                                                    Clinically assigned acuity first; wait time within the same acuity;
    ER
                                                                    escalation if condition deteriorates.

                                                                    Doctor/department queue with confirmed appointments, patient
    OPD
                                                                    arrival, capacity and authorized fairness rules.

                                                                    STAT and urgent priority inherited from clinician/triage; then
    Laboratory / Radiology
                                                                    hospital-approved inpatient/outpatient and order-time rules.




                                      Project architecture baseline - 10 November 2026 | Page 17
                                                                                           KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



    Queue family                                                        Default prioritization principle

                                                                        Clinical urgency, discharge/inpatient requirements and queue
    Pharmacy
                                                                        timestamp under approved pharmacy policy.

                                                                        Clinical urgency and resource reservation rules approved by the
    Blood bank / other scarce resources
                                                                        responsible specialty.




7.5 Anti-manipulation
      No silent queue-position or priority change. Preserve original position and every subsequent change.
      Priority override requires a reason, authorized role and additional approval when required by policy.
      No-show recall follows configured policy and preserves event history; cancelled tickets remain queryable.
      Queue dashboards report median and p95 waiting times, queue age, no-shows, interruptions, overrides and
       service throughput.
      Provincial/DC/monitor reports use aggregate data; identifiable patient charts remain outside monitoring
       scope.




                                          Project architecture baseline - 10 November 2026 | Page 18
                                                                                      KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




8. Laboratory, Radiology and Diagnostic Services
8.1 Common diagnostic principles
All diagnostic orders are linked to patientId, encounterId, hospitalId, ordering clinician (where applicable),
requested service, priority and status. Orders are routed electronically to the correct department worklist. Patient
and clinical staff do not need to carry a physical request slip. The default prerequisite is a clinician order; direct-
access services are enabled only from a hospital-approved allowlist with eligibility rules.

8.2 Laboratory workflow
19. Order is created by an authorized clinician, or through an approved direct-access test pathway.
20. System validates patient/encounter and service eligibility, creates lab order and queue token, and routes to
    the correct lab section.
21. Phlebotomy/collection staff verify identity and order, collect the specimen and print/scan barcode labels
    linked to the order.
22. Specimen moves through defined states: ORDERED, COLLECTED, RECEIVED, IN_PROCESS, RESULT_ENTERED,
    VERIFIED, RELEASED; rejected/recollection/cancelled states are captured with reason.
23. Authorized technical staff perform tests and enter results with units, reference range/context,
    instrument/method and operator as applicable.
24. Qualified verifier approves result. Critical results create urgent callback/acknowledgement tasks to the
    ordering/treating clinician, with escalation if not acknowledged.
25. Result is attached to the correct encounter and longitudinal record projection. Patient portal visibility follows
    authorized release policy.

8.3 Laboratory capabilities
 Capability                                                      Requirement

                                                                 Configurable tests, specimen type, containers, preparation
 Catalogue                                                       instructions, reference ranges, turnaround targets and hospital
                                                                 availability.

                                                                 Only approved tests with eligibility, age/clinical constraints, fee and
 Direct-access tests
                                                                 result-routing policy are enabled without a doctor order.

                                                                 Unique specimen identity; collection, receipt, rejection, transfer and
 Barcode and chain of custody
                                                                 processing events are timestamped and actor-attributed.

                                                                 Insufficient, damaged, hemolysed, mislabeled or otherwise rejected
 Recollection
                                                                 samples create a reasoned recollection workflow.

                                                                 Critical thresholds and alert routing are configured only from
 Critical values                                                 approved laboratory/clinical protocols; delivery and
                                                                 acknowledgement are tracked.

                                                                 Corrected results preserve the original result, reason, author, verifier,
 Corrections
                                                                 date/time and notifications to affected clinicians.




8.4 Radiology workflow
26. Authorized clinician orders an imaging study, or a patient uses a hospital-approved direct-access imaging
    service if enabled.
27. System checks modality, patient/encounter, urgency, required preparation and available resource; it
    generates a digital token or appointment.
28. Radiology staff verify patient identity and order, complete approved preparation/safety checks and perform
    the study.
29. Images are stored in PACS. HMS stores study identifier, modality, dates/status and PACS reference; the HMS is
    not the imaging archive.
30. Radiologist reviews the study, enters and signs a report, and may create a critical-finding alert with
    acknowledgement/escalation.
31. Report attaches to the correct encounter and becomes visible to the ordering doctor; patient access follows
    authorized release policy.


                                   Project architecture baseline - 10 November 2026 | Page 19
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



8.5 Supported imaging modalities
 Modality                                                       Scheduling / workflow requirements

                                                                Conventional imaging worklist; clinical priority and arrival
 X-ray
                                                                queue; study reference to PACS.

                                                                Appointment or queue based on study type, room,
 Ultrasound
                                                                sonographer/radiologist availability and preparation.

                                                                Resource and session scheduling, procedure-specific preparation
 Fluoroscopy
                                                                and staff availability.

                                                                Modality calendar; contrast/safety preparation where clinically
 CT
                                                                required; scanner and staff capacity.

                                                                Modality calendar; MRI safety screening and preparation as
 MRI
                                                                defined by approved local protocols; scanner and staff capacity.




8.6 Diagnostic roles and data objects
Diagnostic staff access is limited to the assigned worklist and the patient/order information necessary for the task.
The logical data catalogue includes DiagnosticOrder, LaboratoryOrder, Specimen, SpecimenBarcode,
SampleCollection, LabWorklist, LabResult, ResultVerification, ImagingOrder, ImagingAppointment,
ImagingWorklist, ImagingStudy, PACSStudyReference, RadiologyReport, ReportAmendment, CriticalResultAlert
and relevant machine/resource availability records.

8.7 Other diagnostic and therapeutic services
The original department catalogue is retained: Blood Bank & Transfusion (donor screening, grouping/crossmatch,
component inventory, issue and reaction work-up); Dialysis Unit (machine/seat sessions); Endoscopy Suite
(sedation checklist and linked pathology specimens); Physiotherapy & Rehabilitation (therapy plans and session
tracking); Cardiology diagnostics (ECG, echo, stress testing); and CSSD instrument processing. Each uses the same
order/resource/task principles but retains its own clinically approved workflow.




                                  Project architecture baseline - 10 November 2026 | Page 20
                                                                                       KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




9. IPD, Bed Allocation, OT Scheduling and Surgical Waiting Lists
9.1 Admission and bed allocation
The clinician decides admission. The system validates the admission request and searches for an appropriate bed.
Allocation uses a PostgreSQL transaction and row lock (FOR UPDATE SKIP LOCKED or an equivalent concurrency-
safe strategy) so simultaneous admissions cannot assign the same bed. Ward-class fallback is configuration and
must respect clinical constraints; neonatal and other specialist capacity must never be silently downgraded.
      BedAssignment records historical occupancy intervals. At most one active assignment may exist per bed.
      Bed transfer creates a new assignment and closes the previous one transactionally; both assignments remain
       in the record.
      If no appropriate bed exists, create an overflow/bed-shortage work item and escalate. Do not falsely mark an
       unavailable bed as available.
      OPD-to-IPD admission keeps the originating OPD encounter and creates a linked inpatient episode.

9.2 Doctor and theatre schedules
Doctor schedules, clinic/OPD sessions and OT sessions are configuration records, not hard-coded weekly patterns.
A pattern such as two OPD days followed by two OT days is an example only. Each hospital can configure the
actual pattern for each doctor, specialty, theatre and team under approved authority.

    Schedule control                                               Requirement

                                                                   Effective dates, weekday/session, clinic or OT designation, hours,
    Duty pattern
                                                                   specialty and location.

                                                                   Daily/sessional capacity based on policy and consultation/procedure
    Doctor capacity
                                                                   duration; capacity can be changed by authorized management.

                                                                   Theatre, specialty, equipment, surgeon, anaesthesia, nursing,
    OT resource
                                                                   PACU/recovery and post-operative bed capacity.

                                                                   Use completed local procedure history where sufficient; new
    Duration estimation                                            procedure codes may start with approved reference estimates. Clinical
                                                                   team can review estimates.

                                                                   Each published schedule has a version, approver, effective period and
    Schedule versioning
                                                                   audit record.




9.3 Surgical request and fair waiting list
32. Clinician determines surgery is required and creates a SurgicalRequest with procedure, urgency, clinical
    readiness, constraints and referring encounter/admission.
33. Scheduler checks surgeon, theatre, anaesthesia, nursing, equipment, expected procedure duration,
    recovery/PACU and required post-operative bed capacity.
34. System finds the earliest clinically suitable slot under approved clinical priority and waiting-time rules and
    proposes the date to the patient and hospital team.
35. Emergency surgery receives clinical priority; urgent requests follow approved urgency rules; elective requests
    remain in a transparent timestamped waiting list.
36. If a slot is cancelled, the system offers it to the next eligible patient according to the approved priority/waiting-
    time policy. Alternative suitable government hospitals may be offered where clinically and operationally
    appropriate.
37. Waiting-time thresholds trigger alerts for overdue cases.

9.4 Anti-corruption and schedule governance
      No silent change to surgical priority, waiting-list order, assigned surgeon, date, theatre or case duration. Every
       override needs a reason, authorized approver and audit event.
      Patients and affected doctors are notified about date assignments, cancellations and rescheduling.
      Provincial dashboards show de-identified waiting time, utilization, cancellation, override and delay patterns;
       no patient identity is exposed to monitors/DCs.




                                     Project architecture baseline - 10 November 2026 | Page 21
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



   Hospital Director/MS approves local doctor/OT schedule changes within delegated policy. Provincial Health
    Authority may issue provincial scheduling policy or authorized cross-hospital changes. Super Admin applies
    approved configuration but does not make independent clinical decisions.
   Every change records old/new schedule versions, reason, approver, effective date/time, impacted
    appointments and notifications. The system performs an impact review before publication.

9.5 Discharge and follow-up
Discharge is clinician-initiated and creates a signed discharge summary, final medication list, instructions, follow-
up and administrative clearance. Bed state changes to CLEANING and a separate HousekeepingTask is generated;
the bed becomes AVAILABLE only after cleaning and any technical hold have been cleared. Payer claim
submission is asynchronous and cannot hold clinical discharge or bed release hostage.




                                  Project architecture baseline - 10 November 2026 | Page 22
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




10. Pharmacy, Stores and CSSD
10.1 Pharmacy stock architecture
One provincial Pharmacy application module supports separate stock ownership and ledgers for each hospital. A
hospital may operate a central pharmacy and configured ER, OPD, ward or other sub-pharmacies. Provincial users
see authorized aggregate stock, shortages and expiry metrics. A hospital cannot directly change another hospital’s
stock.

 Process                                                        Required control

                                                                Central catalogue, generic/brand, strength/form, approved formulary
 Medicine master
                                                                and hospital availability.

                                                                Supplier/source, purchase/receipt reference, batch, quantity, expiry,
 Receipt
                                                                unit cost and receiving officer.

                                                                Immutable transfer-out/transfer-in ledger entries, source/destination
 Sub-pharmacy transfer
                                                                and acknowledgement.

                                                                Validate prescription, patient/encounter, quantity,
 Dispensing                                                     allergies/interactions and eligible batch; stock deduction is
                                                                transactional.

                                                                FEFO (First-Expiry-First-Out) where appropriate; expired/quarantined
 Stock issue
                                                                stock cannot be dispensed.

                                                                Separate reasoned ledger transactions and authorized approval; no
 Returns and adjustments
                                                                direct silent quantity edit.

                                                                Low-stock, near-expiry, stock-out, wastage and consumption reports;
 Monitoring
                                                                province-level view is aggregate.




10.2 Concurrency and audit
Concurrent dispensing must lock or atomically decrement the eligible stock batch so two transactions cannot
dispense the same available quantity. Every movement is reconciled to an immutable StockLedger. Queue state
and dispensing state are separate: the pharmacy queue becomes served/closed while a Dispense record captures
its own status and lines.

10.3 Stores and supply chain
Stores manage indents, issue vouchers, goods receipts, supplier/lot references, minimum/maximum thresholds,
implant and consumable lot/expiry data and replenishment. Local stock control is hospital-scoped; provincial
visibility is aggregate and governed.

10.4 CSSD
CSSD records collection of soiled instruments/linen, cleaning, packing, autoclave cycle identifiers and parameters,
biological indicators, load status, sterile pack barcode, issue and expiry. A failed cycle quarantines the entire
affected load. OT booking must verify required sterile sets are available.




                                  Project architecture baseline - 10 November 2026 | Page 23
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




11. HR, Staff Deployment and Rostering
11.1 Retained HR design
The original HR and roster module is retained; it is an existing architecture capability, not a missing module.
Global staff identity is represented once. StaffDeployment records identify the hospital, department, role, effective
dates and transfer history. A transfer closes the prior deployment and opens a new one without creating a
duplicate staff account.

11.2 Role and deployment
The HR module supports staff registration, designation/specialty, departments, active deployments, leave, training,
suspension/availability and transfer. Role permissions remain governed by UserRoleAssignment and the
authorization model, not by a free-form job title alone.

11.3 Constraint-based roster engine
Weekly rosters are generated as drafts using hard constraints and a fairness objective. Hard constraints include
minimum staffing coverage, role/skill match, leave/training/suspension exclusions, hour limits, rest periods and
conflicts. Soft constraints can include night/weekend distribution, consecutive duties and staff preferences subject
to hospital policy.

 ALGORITHM CORRECTION The original algorithm description claims a constraint solver, while its illustrative
 code uses a sequential greedy selection. The code excerpt is not the authoritative solver specification.
 Implementation must use a validated constraint solver or demonstrably equivalent algorithm that checks global
 feasibility, reports uncovered slots/infeasibility and produces an explainable fairness ledger.



11.4 Approval and publication
38. Load active staff deployments and hospital coverage demand.
39. Apply hard constraints and soft fairness objective.
40. Generate draft roster and explain assignment outcomes and any coverage gap.
41. Hospital Director/MS or delegated authority reviews, requests correction or approves.
42. Publish the approved roster, notify staff and retain version history.
43. Capture attendance/shift feedback and feed actual worked assignments into future fairness calculations.
The original sample shift windows and fairness limits are starting defaults only; real working hours, safety
constraints and collective/HR policies must be confirmed by the responsible authority. Biometric or other
attendance devices connect through a provider interface; the platform must not assume a physical kiosk is
required for initial delivery.




                                  Project architecture baseline - 10 November 2026 | Page 24
                                                                                        KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




12. Maintenance, Housekeeping and IT Helpdesk
12.1 Maintenance reporting by any authorized staff
Any authorized employee - nurse, doctor, technician, support worker or other staff - can report a faulty bed,
ventilator, monitor, generator, imaging machine, power supply, plumbing/medical-gas line, HVAC or building
asset. Reporter selects the asset/location and describes the fault; the system creates a unique ticket and routes it to
the appropriate division.

 Division                                                        Representative assets/issues

                                                                 Ventilators, patient monitors, ICU beds, dialysis machines,
 Biomedical Engineering
                                                                 imaging equipment and clinical devices.

 Electrical                                                      Power distribution, generators, UPS, lighting and electrical faults.

 Plumbing / Medical Gas                                          Water supply, drainage, oxygen and medical-gas lines.

                                                                 Theatre and ICU air-conditioning, ventilation and environmental
 HVAC
                                                                 control.

 Civil / Carpentry                                               Doors, windows, furniture and structural repairs.




12.2 Ticket lifecycle and resource state
44. Authorized staff submit fault report and identify asset/location.
45. System creates ticket, derives responsible division from asset registry, starts configured SLA and notifies duty
    lead.
46. Technician acknowledges, diagnoses, updates progress and records work/parts/evidence.
47. Authorized competent verifier confirms repair and operational safety where required.
48. Ticket closes only after verification and resource release checks. Asset/bed/theatre returns to service only if its
    operational state permits.

 MAINTENANCE STATE CORRECTION Maintenance hold is separate from bed/theatre operational state.
 Resolving a ticket must not blindly set a bed to AVAILABLE or a theatre to ACTIVE. Housekeeping/bed-turnover
 is a separate HousekeepingTask, not a JANITORIAL value inserted into the five-trade Maintenance Division
 enum.



12.3 Priority defaults
 Priority                                Examples                                          Original target direction

                                         ICU bed/device failure, OT air-conditioning
                                                                                           15-minute response target, 24/7 escalation.
 P1 Critical                             down, oxygen-line fault or generator failure
                                                                                           Hospital-specific SLA may be configured.
                                         during outage.

                                         Ward monitor down, one lift unavailable,          Two working-hour response target, subject to
 P2 Major
                                         water pressure loss in a block.                   approved local SLA.

                                                                                           24 working-hour response target, subject to
 P3 Routine                              Furniture, minor leak, bulb or door repair.
                                                                                           approved local SLA.




12.4 IT helpdesk
Each hospital operates an IT support desk for login/account problems, workstations, printers, browser issues,
network/device problems and HMS module errors. Tickets are categorized by severity, assigned to local IT,
escalated to provincial platform operations when unresolved, and closed with a resolution record. The Super
Admin/provincial operations team may monitor support performance. IT Support has no clinical-record access.




                                   Project architecture baseline - 10 November 2026 | Page 25
                                                                                                KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




13. Finance, Billing, Fees and Reconciliation
13.1 Scope
The HMS owns operational hospital money events: service charges, invoices, cash-counter entries, payments,
receipts, pharmacy sale/dispense linkage, refunds, billing adjustments and daily reconciliation. Payroll and
complete double-entry government accounting remain outside scope and may be handled by the responsible
government finance platform.

13.2 Billing flow
49. A service is ordered or delivered and is linked to patientId and encounterId.
50. System resolves applicable fee schedule version, exemptions/coverage and hospital/service applicability.
51. A billing ledger entry records the charge, rate snapshot, effective schedule reference, quantity,
    cashier/counter or ordering source and timestamp.
52. Payment is recorded and a digital receipt is generated only from a committed transaction.
53. Daily reconciliation compares expected receipts, cashier shift collections, banked amounts, pharmacy
    movements and payer claim settlements.
54. Disputes create PatientComplaint/financial case tickets; adjustments and refunds follow maker-checker
    approval.

13.3 Configurable fee schedule

    APPROVED Service fees are not hard-coded. A versioned FeeSchedule supports provincial rates and authorized
    hospital-specific exceptions. A new fee has an effective date/time and approval authority. Historical bills retain
    the rate snapshot used at the time of service; later price changes never rewrite earlier bills.



    Authority                                                               Fee responsibility

                                                                            Publishes provincial default rates, permitted variations and effective
    Provincial designated finance authority
                                                                            dates.

                                                                            Can propose or manage hospital-specific rates only where provincial
    Hospital Admin                                                          policy has delegated that power; changes remain approval- and audit-
                                                                            controlled.

                                                                            Approves delegated adjustments/refunds and verifies supporting
    Finance Supervisor                                                      reason/evidence; separation from the initiating cashier/billing officer
                                                                            is required.

                                                                            Applies approved rates and records payment; cannot change official
    Billing Officer / Cashier
                                                                            fee amounts or approve own refund/adjustment.




13.4 Fees, exemptions and historical pricing
       Fee catalogue includes service code, description, amount, currency, facility applicability, payer category,
        exemption eligibility, approval reference, effectiveFrom/effectiveTo and status.
       Free or exempt services use explicit approved exemption rules; they do not bypass ledger/audit records.
       Each invoice line stores a price snapshot and fee schedule version so future rate changes do not affect
        historical invoices.
       No deleting posted charges or receipts. Corrections use reversal/adjustment transactions linked to the original
        entry.

13.5 Cashier shifts and reconciliation
Cashier operation is shift-scoped: opening float, committed transactions, closing count and variance. Variance
beyond configured tolerance opens a finance ticket and may suspend the counter pending supervisor review.
Daily per-hospital reconciliation compares cash/bank collections, pharmacy-related sales/stock changes and Sehat
Card Plus claims submitted/acknowledged/settled. The system records evidence and exceptions; it does not silently
balance differences.



                                              Project architecture baseline - 10 November 2026 | Page 26
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



13.6 Sehat Card Plus billing
Sehat Card Plus eligibility, pre-authorization, billable ledger events, claim submission and adjudication status are
provider-driven. Clinical work and discharge must not wait for payer round trips. Claim state is tracked separately
(e.g. PENDING, SUBMITTED, ACKNOWLEDGED, REJECTED, SETTLED, REQUIRES_REVIEW) under the final payer
contract. A development provider must not imply official payer approval.




                                  Project architecture baseline - 10 November 2026 | Page 27
                                                                                     KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




14. External Integrations and Durable Processing
14.1 Integration boundary
External services are called through replaceable provider interfaces. Initial service families are NADRA/CNIC
verification, Sehat Card Plus payer, SMS/OTP/push notification, PACS/DICOM imaging exchange, and hospital
laboratory/radiology system exchange where deployed. The HMS internal UI uses its server-side domain services;
external callbacks enter through authenticated webhook receivers.

14.2 Development provider behaviour

    NO FALSE CONNECTION CLAIMS During development and demonstration, adapters use realistic, contract-
    compatible simulated providers with success, rejection, timeout, unavailable and retry scenarios. The end-user
    workflow and screens should be production-style and should not look like a toy demo. However, internal
    environment/configuration and audit must identify simulated transactions. The system must never label a
    simulated identity as officially NADRA-verified or a simulated claim as approved/settled by the Government.



14.3 Official production activation
      Obtain official endpoint specifications, schemas, authentication, credentials, test environment, rate limits,
       error codes, SLA, support contact and certification process.
      Obtain data-sharing, privacy, legal and security approvals from the responsible authority.
      Run contract/conformance tests and signed-off end-to-end scenarios.
      Enable the production provider through controlled environment configuration and feature flag; keep rollback
       to prior provider configuration.
      Record provider/version, request reference, correlation id, outcome and reconciliation status without storing
       unnecessary sensitive payloads.

14.4 Durable outbox and event processing
An OutboxEvent is inserted in the same database transaction as the clinical/financial action that requires external
work. After commit, a worker claims the event, submits it with an idempotency key and updates
delivery/reconciliation status. This applies to payer claims, notifications and any event whose loss would create an
inconsistent business state.

    Control                                                       Requirement

    Atomicity                                                     Business record and outbox event commit in one transaction.

                                                                  Stable unique event/request key prevents duplicate submission
    Idempotency
                                                                  on retries.

                                                                  Exponential backoff with jitter, bounded attempts and circuit-
    Retry
                                                                  breaker/health monitoring.

                                                                  Verify signature, timestamp/replay window and partner identity;
    Webhook
                                                                  enqueue only; do not run business logic inline.

                                                                  Permanent or exhausted failures appear in an authorized
    Dead-letter / manual review
                                                                  worklist with safe retry/reconcile tools.

                                                                  Scheduled sweeps compare local status with provider status;
    Reconciliation
                                                                  discrepancies are visible to the owning department.




14.5 Interoperability
FHIR R4 mappings for Patient, Encounter, Condition, Procedure, DiagnosticReport and MedicationRequest are
retained as an interoperability target. DICOM worklist conventions carry imaging orders/status while PACS
remains image authority. Outbound FHIR is the initial direction; inbound FHIR and additional profiles require an
approved future decision. Actual LIS/RIS/PACS capabilities and profiles are confirmed with the hospital/vendor
during detailed design.


                                    Project architecture baseline - 10 November 2026 | Page 28
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




15. Dashboards, Reports and Patient Access
15.1 Dashboard audiences
 Audience                                                       Permitted dashboard data

                                                                Platform health, hospital registry and onboarding state, account/role
 Provincial Super Admin                                         administration, overall aggregated performance, system alerts and
                                                                configuration status. No unrestricted clinical chart by default.

                                                                Read-only aggregate operational and performance data across all
                                                                hospitals in KP: service volumes, queues, doctor attendance totals,
 Deputy Commissioner                                            admissions/discharges totals, OT waits, pharmacy shortage indicators,
                                                                complaint resolution, maintenance, financial aggregates and hospital
                                                                comparisons. No patient identity/clinical detail.

                                                                Read-only province-wide aggregate activity and workflow monitoring.
 Provincial Monitors
                                                                Cannot edit or approve. No patient identity/clinical detail.

                                                                Operational and administrative dashboard for assigned hospital;
                                                                users, staff, doctors, schedules, department configuration, delegated
 Hospital Admin
                                                                fees, queue status, resources, complaints, inventory and hospital
                                                                reports. No automatic chart access.

                                                                Read-only aggregate hospital activity, workflow progress, waiting
 Hospital Monitor                                               times, unresolved issues and performance indicators. No patient
                                                                identity/clinical detail.

                                                                Hospital management KPIs, staffing, schedules, waiting lists, workload,
 Hospital Director/MS
                                                                safety and approval queues within delegated role.

                                                                Own permitted personal record, released reports, prescriptions,
 Patient                                                        discharge summaries, appointments, token status, bills/receipts and
                                                                complaint status.

                                                                Patient record and history relevant to legitimate care relationship,
 Treating clinician / care team
                                                                active encounter and assigned tasks.




15.2 Patient record access
Patient privacy does not mean that only the patient can view a record. Patients can view their own permitted
information; treating doctors can view relevant current and prior history; nurses, pharmacists,
laboratory/radiology staff and other care roles see only the information needed for their assigned duties. Medical
Records Officers see identity/demographic data and correction requests, not unrestricted clinical narratives.
Billing Officers see financial data only. Hospital Admin, monitors, DC and Super Admin do not inherit clinical chart
access from administrative authority.

15.3 Monitoring analytics
Monitoring dashboards use aggregate or de-identified records. Metrics include registration volumes, queue
median/p95 wait, ER volumes by acuity, OPD doctor workloads, admissions/discharges totals, bed
occupancy/capacity, OT waiting times and schedule overrides, laboratory/radiology turnaround, pharmacy stock-
outs/expiry, staff attendance totals, complaints, maintenance SLA, billing totals and integration/service health. No
patient name, CNIC/B-Form, diagnosis, prescription or identifiable clinical record is presented to DCs or monitors.




                                  Project architecture baseline - 10 November 2026 | Page 29
                                                                                          KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




16. Security, Privacy, Audit and Compliance
16.1 Authentication
    User category                                                      Authentication baseline

                                                                       Unique account; secure password hash (Argon2 recommended);
    Hospital staff
                                                                       appropriate MFA by risk/role and approved policy.

    Hospital Admin, Provincial Super Admin, DC, Monitors and other     Username/password plus MFA. Strong recovery and session
    privileged users                                                   revocation controls.

                                                                       Verified registered phone + OTP or another approved secure
    Patient Portal                                                     patient authentication method; identity number alone is not a
                                                                       login secret.




16.2 Authorization model
Every server request is authorized by current account state, role, permission, scope (province/district/hospital),
active deployment, target record ownership and care/operational relationship. Purpose is recorded for sensitive
cross-hospital clinical reads and break-glass access. Frontend route hiding is not a security control; authorization
is enforced at the server command/query and data layers.

16.3 Tenant isolation and cross-hospital clinical reads
      Every hospital-owned row carries hospitalId directly or through a constrained parent relation. Global
       Patient/PatientIdentity are explicit exceptions.
      Proxy performs coarse route/session and hospital slug validation; server guards perform fine-grained
       permission checks; Prisma extensions and PostgreSQL Row-Level Security provide defense in depth.
      Tenant guard must cover unique reads, upserts, createMany/updateMany/deleteMany, nested writes, relation
       connects, bulk operations, workers, webhooks and raw SQL paths.
      RLS tenant context must be set transaction-locally and connection-pool context leakage prevented.
       Worker/service accounts use explicit tenant context or narrowly scoped trusted global workflows.
      Cross-hospital clinical-history read is an explicit service path returning only an authorized projection. It is not
       a general bypass that exposes another hospital’s queues, beds, billing, stock or original encounter write path.

16.4 Encryption and secrets
      TLS for browser-to-server and service-to-service communication.
      Encryption at rest for database volumes and backups, with controlled keys, rotation and separation of duties.
      Secrets stored in an approved secrets manager/environment injection; never in Git, client bundles,
       screenshots, logs or consumer AI prompts.
      Real patient records, CNIC/B-Form, biometrics, credentials and production logs must not be pasted into free-
       tier Claude or other consumer AI chats.

16.5 Emergency Break-Glass
An authorized clinician may invoke temporary emergency access only when normal access would delay necessary
care. The user must select a reason and minimum patient/scope. Access expires automatically, generates an
immediate audit/security event and triggers review. Break-glass is not a Super Admin or Hospital Admin bypass
and cannot be used for routine convenience.

16.6 Correction and amendment
No user may silently delete or overwrite a finalized clinical, diagnostic, identity or financial record. A correction
creates a versioned amendment preserving original value, corrected value, reason, requester, actor,
reviewer/approver, timestamps and linked audit event. Clinical content is amended only by authorized clinicians;
diagnostic result correction by authorized diagnostic professionals; financial correction through the approved
adjustment/refund process.




                                         Project architecture baseline - 10 November 2026 | Page 30
                                                                                    KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



16.7 Audit coverage
 Event family                                                  Minimum auditable activity

                                                               Registration, identity verification status, correction, duplicate review
 Identity
                                                               and patient merge.

                                                               Record create/read/access, notes, diagnosis, orders, prescription,
 Clinical                                                      sign/release, admission, discharge, referral, amendment and break-
                                                               glass.

                                                               Fee change, invoice, payment, receipt, refund, adjustment, dispense,
 Finance / Pharmacy
                                                               stock receipt/transfer/return/write-off.

                                                               Token creation, call, skip, recall, no-show, cancellation, reassignment,
 Queues / Scheduling
                                                               priority override, OPD capacity and OT schedule changes.

                                                               Account creation/suspension, role/scope assignment,
 Administration                                                permission/configuration change, hospital activation and schedule/fee
                                                               approval.

                                                               Ticket create, assign, reassign, escalation, access, resolution, closure
 Complaints / Helpdesk
                                                               and reopening.

                                                               Dashboard/report access, export, scope/filter, outcome; aggregate
 Monitoring / export
                                                               logging must not contain patient identifiers.

                                                               Outbox processing, retries, webhook verification, reconciliation,
 Workers / integrations
                                                               errors, service accounts and manual retry.




16.8 Audit storage and retention
Audit events are append-only for ordinary application roles and protected by database privileges and tamper-
evident or write-once archival controls for high-assurance retention. Access to detailed audit records is itself
audited. The original 10-year retention is an engineering proposal only; Government records schedule and legal
retention policy determine the final period.

16.9 Security monitoring
Alert on unusual access volume, repeated denied access, abnormal exports, after-hours privileged actions, failed
MFA, repeated financial/schedule overrides, suspicious identity merges and unusual worker/service-account
behaviour. Independent penetration testing and security regression testing are release gates.




                                 Project architecture baseline - 10 November 2026 | Page 31
                                                                                           KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




17. Availability, Disaster Recovery and Degraded Operations
17.1 Central database strategy

 APPROVED ARCHITECTURE One logical PostgreSQL database/schema is shared by the modular-monolith
 platform. We do not create a separate database for every module at this stage. Resilience comes from high
 availability, geographic recovery and protected backups, not from duplicating independent module databases.



 Layer                                       Purpose                                          Required validation

                                                                                              Health monitoring, capacity, backup
 Primary PostgreSQL                          Normal transactional workload.
                                                                                              verification and database performance.

                                             Rapid recovery from primary node failure
                                                                                              Failover/fencing/quorum test, connection
 Synchronous standby                         with minimal committed-data loss according
                                                                                              reconnection and transaction consistency test.
                                             to synchronous configuration.

                                             Recovery when primary facility/site is           Site-loss exercise, promote/reconnect test and
 Geographic DR site/replica
                                             unavailable.                                     measured RPO.

                                             Recovery from deletion, logical corruption,      Isolated restore, integrity verification and
 Independent protected backup
                                             ransomware or wider replication error.           application-level recovery drill.

                                                                                              Restart/rebuild from PostgreSQL; no loss of
 Redis                                       Cache and live display acceleration.
                                                                                              authoritative queues/records.



The original RPO <= 5 minutes and RTO <= 60 minutes remain engineering targets, not guaranteed service
promises until tested. Geographic location, replication mode, network capacity, retention and cloud/data-centre
procurement require approval by the responsible Government authority. Replicas are not backups; backups must
be protected independently.

17.2 Module-level and system-level failure
 Failure condition                                                   Expected behaviour

                                                                     Show that module’s static maintenance/error page. Unrelated
 One module-specific fault
                                                                     modules continue if their dependencies are healthy.

                                                                     Keep internal clinical/operational workflow available; affected
 External provider outage                                            provider event remains pending/retryable and health is visible to
                                                                     owners.

                                                                     Database-backed modules may all be unavailable. Serve system-
 Shared database outage                                              level static maintenance page, do not falsely confirm writes and
                                                                     activate incident/downtime procedure.

                                                                     Show cached/static unavailable message when possible.
 Whole application/network unavailable at hospital                   Emergency care continues using approved downtime procedures;
                                                                     no unconfirmed digital save is reported.




17.3 Web-first and no offline clinical writes
Initial release requires live server connectivity for clinical and administrative writes. A network/server error must
clearly say the transaction was not confirmed. Emergency departments continue care using hospital-approved
downtime documentation/workflow. When service returns, staff reconcile downtime entries with original event
time, entry time, author and evidence. Offline browser/kiosk synchronization is not part of the initial release and
requires a separate security/data-integrity design.

17.4 Incident management and IT helpdesk
Hospital IT receives local user/device/network/module tickets and escalates platform/database/integration issues
to provincial IT operations. Severity, timestamps, affected services, current status, responsible owner,
communication and resolution are tracked. A system-wide incident triggers the static page, incident
communications, downtime procedures and post-incident review.

                                      Project architecture baseline - 10 November 2026 | Page 32
                                                                                     KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




18. Hospital Onboarding, Testing and Go-Live
18.1 Mandatory hospital onboarding process
A new hospital is not considered operational immediately after its registry row is created. It must complete a
repeatable onboarding and acceptance process. The workflow applies to tertiary, DHQ and THQ hospitals; the
configuration differs by actual facility capability.
55. Register hospital in the global Hospital Registry: official name, unique slug/hospitalId, district, facility tier,
    status and authorized owner.
56. Configure departments and service catalogues that physically/operationally exist at the hospital; disable
    unavailable specialties/services.
57. Configure wards, bed classes, bed assets, theatres, PACU/recovery, laboratory sections, radiology
    modalities/machines, pharmacies, stores and maintenance assets.
58. Create/assign Hospital Admin, Hospital Monitor and department staff roles; register doctors, nurses,
    technicians, pharmacists, receptionists, finance and IT support staff with appropriate scoped permissions.
59. Configure doctor duties, OPD/OT sessions, clinic capacity, diagnostic availability, queue rules, fee applicability,
    local stock locations, SLAs and notification channels.
60. Migrate legacy records if required under a separately approved mapping, cleansing, reconciliation and legal
    basis; verify patient identity/duplicate handling and historical record links.
61. Load synthetic test data in non-production test environments and prepare repeatable scenarios for each
    enabled department.
62. Independent testers execute functional, integration, security, tenant, concurrency, performance,
    backup/restore and failure-recovery testing for the hospital configuration.
63. End users test their real role workflows: doctors, nurses, reception, lab, radiology, pharmacy, billing, records,
    HR, maintenance, IT and hospital management.
64. Resolve all critical/high release-blocking defects; obtain departmental owner acceptance, training completion,
    hospital director/MS sign-off and authorized provincial go-live approval.
65. Activate hospital, monitor go-live/hypercare and maintain an issue/escalation register.

18.2 Hospital go-live checklist
 Gate                                                            Required evidence

                                                                 Departments, staff, roles, schedules, fees, wards/beds, theatre,
 Configuration
                                                                 machines, pharmacy locations and operational assets verified.

                                                                 Identity search and duplicate handling tested; migrated data
 Data                                                            reconciled where applicable; no production data used in synthetic
                                                                 environment.

                                                                 Every enabled module’s complete workflows passed, including
 Functional
                                                                 negative/error and correction paths.

                                                                 Role/scope checks, patient privacy, tenant isolation, MFA, audit and
 Security
                                                                 unauthorized action tests passed.

                                                                 Clinical workflows and critical-result/ER/OPD/IPD scenarios accepted
 Clinical
                                                                 by qualified local clinical representatives.

                                                                 Representative staff from each enabled department have tested and
 End-user
                                                                 accepted their workflows; training completed.

                                                                 Backup/restore, integration failure, worker retry, incident escalation
 Resilience
                                                                 and downtime reconciliation tested.

                                                                 Critical defects closed; Hospital Director/MS and authorized provincial
 Approval
                                                                 authority approve activation.




18.3 Synthetic test data
Development, demonstration and pre-production testing use realistic synthetic hospital data. Hospital examples
already in the original blueprint, including LRH, KTH and MMC, may be used as configuration examples. Patient
names, staff, CNIC/B-Form, phone numbers, clinical histories, medicines and test results are generated fictitiously.



                                   Project architecture baseline - 10 November 2026 | Page 33
                                                                                  KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



Do not copy real patient or staff data into Claude Free or development databases. Maintain seed/reset scripts and
keep environments separated.




                                 Project architecture baseline - 10 November 2026 | Page 34
                                                                                                KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




19. Implementation Roadmap, Gates and Success Measures
19.1 Architecture-to-engineering readiness

 CURRENT PROJECT STATUS The project-owner-approved architecture baseline is ready for detailed system
 design. The next step is not to generate the entire HMS in one code prompt. The team must first produce the
 complete engineering specifications listed in Appendix E and establish the first pilot site.



19.2 Phased delivery
Phase                                             Scope                                              Exit evidence

                                                  Complete ERD/data dictionary/Prisma
                                                                                                     Architecture-to-build review passed; schema
                                                  schema; permissions matrix; module
Phase 0 - Detailed design and engineering                                                            compiles; major decisions owned; acceptance
                                                  workflows; clinical policy owners; integration
baseline                                                                                             criteria traceable; pilot sponsor and clinical
                                                  contracts/providers; hosting/network design;
                                                                                                     leads identified.
                                                  test plan; pilot selection and backlog.

                                                  Repository, environments, CI/CD,
                                                  authentication, hospital registry, scoped          Reproducible build; complete role/scope tests;
Phase 1 - Platform foundations                    authorization, tenant guard/RLS, audit,            cross-hospital negative tests; successful
                                                  migrations, backup/restore, observability and      database restore/failover test.
                                                  portal shells.

                                                  Patient identity,
                                                  registration/assisted/emergency workflows,
                                                                                                     End-to-end pilot workflows; clinical
                                                  queues, smart OPD selection, ER,
Phase 2 - Core patient journey pilot                                                                 simulation; concurrency/security tests; UAT
                                                  consultations, diagnostic orders/results,
                                                                                                     acceptance.
                                                  pharmacy, IPD/beds/discharge and complaint
                                                  handling.

                                                  OT waiting list/schedule governance, HR
                                                  rostering, works/helpdesk,                         Domain owner acceptance; partner contract
Phase 3 - Advanced hospital operations and
                                                  finance/fees/reconciliation, lab/radiology         tests where available; durable outbox and
integrations
                                                  detail, provider adapters and selected             failure/recovery tests.
                                                  integrations.

                                                  Load/performance, penetration testing,
                                                  migration rehearsal, DR/restore, training,         No open critical/high release blockers;
Phase 4 - Pilot hardening and live readiness      downtime procedures, parallel operations           clinical/security/operations sign-off; hospital
                                                  where approved, rollback and go-live               activation authorization.
                                                  approvals.

                                                  Repeatable onboarding of remaining tertiary,
                                                                                                     Each facility independently passes
Phase 5 - Staged hospital waves                   DHQ and THQ facilities through configuration
                                                                                                     onboarding, testing, UAT and go-live gates.
                                                  and site acceptance.

                                                  Capacity tuning, provincial reporting, support     Provincial operating owner, support SLA, DR
Phase 6 - Provincial scale and handover           transition, ongoing service management and         evidence, security/clinical assurance and
                                                  government handover.                               maintenance budget accepted.




19.3 Go/no-go gates
Gate                                                                       Go condition

                                                                           This v1.5 architecture is the controlling baseline; unresolved
G0 - Begin detailed design
                                                                           policy/technical decisions have named owners.

                                                                           Full schema/ERD, data dictionary, role matrix, tenant design, initial
G1 - Begin feature development
                                                                           workflows, acceptance tests and pilot scope reviewed and approved.

                                                                           Tenant isolation, identity merge, audit, encryption, migrations and
G2 - Load pilot data
                                                                           restore validated; use synthetic data until data-migration approval.

                                                                           End-to-end core workflows, emergency, diagnostic, medication,
G3 - Clinical UAT
                                                                           admission/bed and discharge scenarios pass clinical simulation.

                                                                           Independent security test, load/DR test, site readiness, staff training,
G4 - Pilot go-live
                                                                           helpdesk, downtime procedure, rollback and sign-offs complete.




                                            Project architecture baseline - 10 November 2026 | Page 35
                                                                               KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



Gate                                                       Go condition

                                                           Each new hospital completes Chapter 18 onboarding and acceptance;
G5 - Each hospital wave
                                                           no wave is activated solely because the central app exists.

                                                           Operational owner, support SLA, audit/clinical/security evidence, TCO,
G6 - Government handover                                   source/dependency inventory, DR and service-management
                                                           acceptance.




19.4 Success measures
Metric                                                     Measurement approach

                                                           Share of encounters completed without paper hand-offs; report by
Zero-Parchi
                                                           hospital/service.

                                                           Median and p95 wait per queue, no-show, suspension, emergency
Queue discipline
                                                           interruption and override rates.

                                                           Duplicate identity rate, unresolved identity exceptions, merge
Patient identity quality
                                                           corrections and verification status quality.

                                                           Bed/OT/stock double-booking incidents; target is zero confirmed
Allocation integrity
                                                           double allocations.

                                                           Normalized patient workload and wait estimates across eligible
OPD workload balance
                                                           doctors, plus patient choice/override patterns.

                                                           Clinical-priority-adjusted waiting time, overdue alerts, cancellations,
Surgical waiting
                                                           slot utilization and overrides.

                                                           Order-to-collection/study, processing, verification and critical-result
Diagnostic turnaround
                                                           acknowledgement times.

                                                           Cash/receipt variance, refund/adjustment audit, claim reconciliation
Financial integrity
                                                           and unresolved finance tickets.

                                                           P1 accept/resolution time, asset downtime and unsafe-release
Maintenance responsiveness
                                                           exceptions.

                                                           Unauthorized access attempts, suspicious access alerts, audit coverage
Privacy/security
                                                           and security defect closure.

                                                           Percent of enabled departments passed technical and end-user
Hospital readiness
                                                           acceptance before activation.




                             Project architecture baseline - 10 November 2026 | Page 36
                                                                                       KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




A. Corrected Logical Data Catalogue
This is the architecture-level logical catalogue. It is not a complete executable Prisma schema. The next phase must
expand every entity into exact fields, types, constraints, indexes, foreign keys, relation names, retention rules and
migration scripts. The catalogue below is authoritative for scope and relationships.

    Domain                                                         Core entities / relationships

                                                                   District; Hospital; HospitalDepartmentTemplate; global policy and
    Global registry
                                                                   configuration records.

                                                                   Patient(patientId); PatientIdentity(patientId FK); PatientGuardianLink;
    Patient identity
                                                                   EmergencyCase; MedicalRecord/LongitudinalSummary.

                                                                   GlobalUser; StaffDeployment; Role; Permission; RolePermission;
    Staff identity/access
                                                                   UserRoleAssignment; Session/credential lifecycle.

                                                                   Encounter; ClinicalEntry; Diagnosis/Condition; VitalObservation;
    Clinical encounters                                            Prescription/MedicationRequest; Referral; Admission;
                                                                   DischargeSummary.

                                                                   Ward; Bed; BedAssignment; Admission; WardTransfer;
    Beds/IPD
                                                                   HousekeepingTask.

                                                                   Department; Specialty; DoctorSchedule; DoctorCapacity;
    OPD/queues
                                                                   OPDAppointment; Queue; QueueCounter; QueueTicket; QueueEvent.

                                                                   LaboratoryOrder; LaboratoryTest; Specimen; SpecimenBarcode;
    Laboratory                                                     SampleCollection; LabWorklist; LabResult; ResultVerification;
                                                                   CriticalResultAlert.

                                                                   ImagingOrder; ImagingAppointment; ImagingResource;
    Radiology                                                      ImagingAvailability; ImagingStudy; PACSStudyReference;
                                                                   RadiologyReport; ReportAmendment; CriticalImagingAlert.

                                                                   SurgicalRequest; SurgicalWaitingListEntry; OtTheatre; OtSession;
    OT/surgery                                                     OtProcedure; ResourceReservation; PACU/RecoverySlot;
                                                                   ScheduleVersion; ScheduleChange.

                                                                   Medicine; Formulary; PharmacyLocation; PharmacyStockBatch;
    Pharmacy/stores                                                StockLedger; StockTransfer; Prescription; Dispense; DispenseLine;
                                                                   Supplier; StoreIndent; GoodsReceipt.

                                                                   Roster; ShiftAssignment; AttendanceEvent; Leave; Training;
    HR/rostering
                                                                   CoverageDemand; FairnessLedger; StaffTransferOrder.

                                                                   Asset; MaintenanceTicket; MaintenanceAssignment; RepairWorkLog;
    Works/helpdesk
                                                                   RepairVerification; ITSupportTicket; HousekeepingTask.

                                                                   FeeSchedule; FeeScheduleVersion; FeeLine; BillingLedger; Invoice;
    Finance                                                        InvoiceLine; PaymentTransaction; DigitalReceipt; RefundRequest;
                                                                   FinancialAdjustment; CashierShift; DailyReconciliation; PayerClaim.

                                                                   PatientComplaint; ComplaintAssignment; ComplaintEvent;
    Complaints/corrections
                                                                   RecordCorrectionRequest; RecordAmendment.

                                                                   OutboxEvent; WebhookReceipt; IntegrationAttempt;
    Integration/audit                                              ReconciliationCase; Notification; AuditEvent; SecurityAlert;
                                                                   ModuleHealthStatus.




A1. Universal model constraints
       Every table has a stable primary key (normally UUID) and explicit lifecycle/status fields where required.
       Every hospital-owned table carries hospitalId or has a composite FK path that proves the owning hospital.
       Foreign keys include tenant ownership where needed so a Hospital A row cannot point to a Hospital B parent.
       Unique constraints are explicit for CNIC/B-Form normalized identity lookup, hospital slug, active bed
        assignment, queue token, idempotency key and other domain invariants.
       Historical records are retained through status/event/amendment records rather than overwritten.
       Index patterns begin with hospitalId for tenant hot paths; global registry and patient lookup receive separate
        index strategy.
       Raw SQL is restricted to reviewed, tenant-qualified allocation/data paths; every raw query has a security test.


                                     Project architecture baseline - 10 November 2026 | Page 37
                                                                                      KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




B. Important State Machines and Transaction Rules
    Process                                                        Suggested states / invariant

                                                                   PENDING, VERIFIED, FAILED, UNAVAILABLE; normal registration
    Patient identity                                               requires the configured CNIC/B-Form rule; emergency case is a
                                                                   separate temporary exception.

                                                                   OPEN, IN_PROGRESS, ADMITTED/REFERRED/DISPOSITIONED/CLOSED
    Encounter                                                      according to lifecycle; original encounter type and source are
                                                                   preserved.

                                                                   REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED,
    Admission                                                      TRANSFERRED, DISCHARGED, CANCELLED; bed occupancy is
                                                                   represented through BedAssignment.

                                                                   ACTIVE, RELEASED, CANCELLED; only one ACTIVE assignment per
    Bed assignment
                                                                   bed.

                                                                   WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED,
    Queue ticket
                                                                   CANCELLED, CLOSED; every transition appears in QueueEvent.

                                                                   ORDERED, COLLECTED, RECEIVED, IN_PROCESS, RESULT_ENTERED,
    Lab specimen                                                   VERIFIED, RELEASED, REJECTED, RECOLLECTION_REQUIRED,
                                                                   CANCELLED.

                                                                   ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED,
    Imaging order/study
                                                                   REPORT_PENDING, REPORTED, VERIFIED/RELEASED, CANCELLED.

                                                                   OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS,
    Maintenance
                                                                   RESOLVED_PENDING_VERIFICATION, VERIFIED/CLOSED, REOPENED.

                                                                   PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED,
    Outbox event
                                                                   DEAD_LETTER/REQUIRES_REVIEW; idempotency required.

                                                                   OPEN, TRIAGED, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED,
    Complaint
                                                                   REOPENED.

                                                                   REQUESTED, UNDER_REVIEW, APPROVED, POSTED, REJECTED,
    Financial adjustment
                                                                   REVERSED; maker-checker separation.




B1. Atomic transaction invariants
       Create queue ticket + allocate unique token + persist idempotency key in one transaction.
       Create admission + assign bed + create active BedAssignment + update encounter disposition in one
        transaction.
       Create OT reservation only when surgeon, theatre, anaesthesia, equipment, staff and recovery reservations
        are conflict-free.
       Dispense medicine + decrement batch balance + write stock ledger + update fulfillment status in one
        transaction.
       Post invoice/payment/refund/adjustment with immutable ledger and receipt references in one transaction.
       Write OutboxEvent in the same transaction as the business event that requires external processing.
       Create maintenance ticket + maintenance hold in one transaction; release only after the correct verification
        and operational-state check.
       Any event publish/notification after commit is retryable and idempotent; a process crash cannot erase the
        durable event.




                                     Project architecture baseline - 10 November 2026 | Page 38
                                                                                                     KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




C. Corrected Architecture Defects and Superseded Examples
Original defect / conflict                                                     v1.5 controlling correction

Patient.cnic shown as primary key while provisional identity was also          Patient.patientId UUID is primary key; PatientIdentity stores unique CNIC/B-
described.                                                                     Form; emergency temporary identity is a separate exception.

Hospital listed global in scope table but shown under tenant schema
                                                                               Hospital is global/provincial registry; operational rows reference hospitalId.
heading.

                                                                               Full authorization/tenant design covers every model and Prisma operation
Tenant guard sample covers only selected models/operations.                    plus workers, webhooks, unique/bulk/nested writes and raw SQL; RLS is
                                                                               defense in depth.

Admission.bedId unique across all history; Bed/Admission relationship          Use BedAssignment history with one active assignment per bed; historical
examples inconsistent.                                                         beds can be reused after release.

Maintenance resolution automatically set beds available and theatres           Maintenance hold is distinct from operational state; no blind state reset;
active.                                                                        verified operational release required.

Housekeeping/JANITORIAL inserted into five-trade maintenance division          HousekeepingTask is separate from maintenance divisions (biomedical,
enum.                                                                          electrical, plumbing/medical gas, HVAC, civil/carpentry).

Pharmacy example writes DISPENSED to QueueTicket though queue state            Queue ticket uses service lifecycle; Dispense/DispenseLine stores dispensing
machine did not define it.                                                     status separately.

Redis INCR shown as token source without durable rebuild/duplicate             PostgreSQL is authoritative; unique token constraint and idempotency;
guarantee.                                                                     Redis is cache/pub-sub only.

                                                                               OutboxEvent inserted inside the same transaction as discharge/claim event;
Outbox enqueue occurs after discharge transaction in sample code.
                                                                               workers publish after commit.

                                                                               All entry points call shared server-only domain commands with identical
Server Actions called sole write path but workers/webhooks also write state.
                                                                               authorization, tenant, audit and idempotency.

                                                                               Solver contract requires hard-constraint feasibility, soft-fairness objective,
Roster prose says constraint solver while code demonstrates greedy
                                                                               explainable outcomes and uncovered-slot reporting; sample greedy code is
sequential assignment.
                                                                               non-authoritative.

One-size queue/no-show state did not describe cancellation, suspension and     Expanded queue state machine with event history; queue state separated
service outcome.                                                               from downstream fulfillment.

Global patient history could be read across hospitals, while tenant rule       Explicit care-authorized, audited clinical history read projection; all other
stated tenant workspaces only query own rows.                                  local operations remain hospital-scoped.

Kiosk check-in and kiosk-offline assumption conflicted with approved web-      Initial delivery is responsive web portal and assisted registration; no
only start.                                                                    physical kiosk hardware or offline kiosk sync in first release.

                                                                               Module page applies only to module-specific failure; shared dependency
Module-level static page could be interpreted as isolation from central
                                                                               outage may affect all database-backed modules and triggers a system-level
database outage.
                                                                               page/downtime process.




                                              Project architecture baseline - 10 November 2026 | Page 39
                                                                                   KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




D. Architecture Decision Records
 ADR                                  Decision                                        Controlling consequences

                                                                                      Retain one database/schema for all modules;
                                                                                      hospitalId tenant discriminator;
 ADR-001                              One shared logical PostgreSQL database
                                                                                      primary/standby, geographic DR and
                                                                                      independent backup.

                                                                                      One Next.js application; workers/webhooks
                                      Modular monolith with shared domain
 ADR-002                                                                              invoke same server-only domain commands;
                                      command layer
                                                                                      no premature microservices.

                                                                                      CNIC/B-Form is unique/searchable identity,
 ADR-003                              PatientId as primary key                        not technical PK; identity data stored
                                                                                      separately and protected.

                                                                                      Hospital is a provincial registry/configuration
 ADR-004                              Hospital registry is global                     entity; no per-hospital application/database
                                                                                      fork.

                                                                                      Authorized clinicians may read relevant prior
 ADR-005                              Care-based cross-hospital history read          history; encounter ownership and local
                                                                                      operational writes remain facility-scoped.

                                                                                      Role/scope/care relationship required;
 ADR-006                              RBAC + scope + purpose checks                   administrative/monitoring roles have no
                                                                                      default clinical chart access.

                                                                                      Durable queue/token record and unique
 ADR-007                              PostgreSQL queue truth, Redis acceleration      constraints in PostgreSQL; Redis used for
                                                                                      cache/pub-sub only.

                                                                                      Separate occupancy intervals preserve bed
 ADR-008                              BedAssignment history                           reuse and admission history; one active
                                                                                      assignment per bed.

                                                                                      Business record and outbox event commit
 ADR-009                              Transactional outbox                            atomically; external worker uses idempotent
                                                                                      retries/reconciliation.

                                                                                      Finalized records are not silently overwritten;
 ADR-010                              Versioned immutable amendments and audit        correction/approval/read/export events are
                                                                                      auditable.

                                                                                      Responsive patient, hospital and command-
 ADR-011                              Web-first delivery
                                                                                      centre portals; kiosk hardware deferred.

                                                                                      Hospital schedules, doctor capacity,
                                                                                      departments, queue rules, fees and service
 ADR-012                              Configurable operational policy
                                                                                      catalogue are configuration under delegated
                                                                                      authority.

                                                                                      Provincial defaults and approved hospital-
 ADR-013                              Central fee schedule with versions              specific exceptions; historic invoice price
                                                                                      snapshot is immutable.

                                                                                      Simulated providers for development; official
 ADR-014                              Production-shaped external adapters             providers only after specifications,
                                                                                      credentials and approvals.

                                                                                      A module-specific fault should not
                                                                                      unnecessarily disable unrelated modules;
 ADR-015                              Module-level graceful degradation
                                                                                      shared dependencies have system-level
                                                                                      fallback.



These ADRs are accepted as the project architecture baseline. A future change must create a new superseding ADR
and update the affected requirement, schema, code, migration and test references.




                                Project architecture baseline - 10 November 2026 | Page 40
                                                                                             KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




E. Next-Phase Engineering Deliverables
The architecture is ready to move to detailed system design. The following deliverables turn this architecture into
a buildable engineering baseline. Their completion is the entry gate for feature development.

    Deliverable                                                          Required content / acceptance evidence

                                                                         All global and hospital-scoped models, fields, types, relationships,
    E1. Complete ERD and data dictionary                                 constraints, indexes, lifecycle states, history/retention and scope
                                                                         classification.

                                                                         Generated client compiles; migrations apply from an empty database;
    E2. Authoritative Prisma schema                                      tenant and relational constraints tested; no unresolved
                                                                         schema/example mismatch.

                                                                         Role x action x data object x scope matrix for
    E3. Permission matrix                                                view/create/update/approve/export; care relationship/purpose cases;
                                                                         negative authorization tests.

                                                                         Sequence/flow and acceptance criteria for registration, emergency,
    E4. Workflow specifications                                          OPD, queue, diagnosis, laboratory, radiology, pharmacy, IPD, OT,
                                                                         finance, complaints, HR, works and onboarding.

                                                                         Hospital settings, department registry, doctor capacity, schedule
    E5. Configuration catalogue                                          patterns, fee authorities, direct-access diagnostics, queue policies and
                                                                         SLA configuration.

                                                                         Internal provider interfaces and simulated contract fixtures now;
    E6. Integration contracts                                            official partner contract packs/credentials and conformance results
                                                                         when supplied.

                                                                         Data-centre/hosting topology, DB HA/DR, network, backups,
    E7. Infrastructure/deployment design
                                                                         keys/secrets, observability, incident response and load sizing.

                                                                         Requirement-to-test matrix; unit, integration, E2E, security,
    E8. Testing and traceability                                         concurrency, clinical simulation, performance, restore, failure/retry
                                                                         and UAT test suites.

                                                                         Select one tertiary pilot; name clinical/product/IT owners; map current
    E9. Pilot site baseline
                                                                         workflows, data, connectivity, devices and hospital configuration.

                                                                         Repeatable seed/reset scripts for hospital departments, doctors, staff,
    E10. Synthetic data pack                                             patients, encounters, beds, test orders, reports, stock, charges and
                                                                         cases.

                                                                         Prioritized epics/stories, dependencies, owners, acceptance criteria,
    E11. Delivery backlog
                                                                         Definition of Done, sprint plan and change-control process.




E12. Claude Free development discipline
       Use Claude for bounded implementation tasks, tests, refactors and documentation; do not ask it to produce the
        whole HMS in one prompt.
       Give each task the approved requirement, relevant code files, schema references and acceptance tests.
       All generated code requires human review, automated test execution and a successful CI build before merge.
       Keep architecture, decisions, workflows, API contracts and tests in version-controlled project documentation
        so context survives usage limits and conversation resets.
       Never share real patient data, CNIC/B-Form, production secrets, credentials or identifiable logs with consumer
        AI tools.
       Free-tier usage limits are not a predictable engineering capacity; schedules must be based on human delivery
        capacity, review and testing.




                                           Project architecture baseline - 10 November 2026 | Page 41
                                                                                          KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




F. Complete Departmental Registry Retained from the Original Blueprint
The original blueprint defines four service groups: 11 medical and allied departments, 12 surgical and allied
departments, 7 diagnostic and therapeutic support services, and 11 non-clinical support operations. All are
retained in the v1.5 scope. A hospital enables only the departments and capabilities it actually operates; registry
entries are configurable data, not hard-coded code branches. The representative services and workflows below
preserve the original registry intent. Detailed local protocols, service catalogues, staffing and facility capability are
confirmed during hospital onboarding.

F.1 Medical and allied departments
 Department                              Representative conditions / services                Configured in-system pathways

                                                                                             ECG/echo ordering, chest-pain protocol, CCU bed
 Cardiology                              Myocardial infarction, angina, heart failure
                                                                                             class and thrombolysis checklist.

                                                                                             Spirometry ordering, TB register linkage and DOT
 Pulmonology                             COPD, asthma, tuberculosis
                                                                                             follow-up cycle.

                                                                                             LFT panels, endoscopy scheduling and
 Gastroenterology / Hepatology           Hepatitis, cirrhosis
                                                                                             histopathology review.

                                                                                             Renal-function monitoring, dialysis roster and
 Nephrology                              AKI, CKD, dialysis
                                                                                             chronic follow-up.

                                                                                             CT/MRI priority routing and stroke pathway
 Neurology                               Stroke, epilepsy
                                                                                             timers.

                                                                                             Paediatric ward classes, NICU/step-down, weight-
 Paediatrics / Neonatology               Child health and newborn care                       based medication checks and immunisation
                                                                                             schedule.

                                         Undifferentiated admission, fever, dehydration      Default admitting specialty where configured;
 General Medicine
                                         and geriatric multimorbidity                        internal referral routing to subspecialties.

                                                                                             HbA1c panels, chronic follow-up and diabetic-
 Endocrinology / Diabetology             Diabetes mellitus, thyroid disorders
                                                                                             foot clinic lists.

                                                                                             OPD clinic lists, phototherapy tracking and
 Dermatology                             Eczema, psoriasis, leishmaniasis
                                                                                             biopsy orders to histopathology.

                                                                                             Confidential access scope, counselling follow-up
 Psychiatry                              Depression, psychosis and substance use
                                                                                             and ER behavioural-health referral.

                                         Chemotherapy cycles, radiotherapy coordination      Day-therapy scheduling, tertiary-centre referral
 Medical Oncology
                                         and palliative care                                 and payer authorization where applicable.




F.2 Surgical and allied departments
 Department                              Representative procedures                           Scheduling / operational requirements

                                         Appendectomy, hernia repair, laparoscopic           Elective lists; emergency appendectomy via
 General Surgery
                                         cholecystectomy                                     emergency theatre pathway.

                                                                                             Implant catalogue linkage; procedure duration
 Orthopaedics                            Fracture fixation, arthroplasty
                                                                                             informed by completed cases.

                                                                                             Labour-room resource reservation; 24/7
 Obstetrics / Gynaecology                Caesarean section, normal vaginal delivery
                                                                                             emergency standby where configured.

                                                                                             Capability flag and cross-hospital referral for
 Neurosurgery                            Craniotomy, spine fixation
                                                                                             facilities without service.

 Urology                                 Lithotripsy, TURP                                   Lithotripsy booking against machine availability.

 ENT                                     Tonsillectomy, mastoidectomy                        Day-care lists and approved discharge criteria.

 Ophthalmology                           Cataract, glaucoma procedures                       Day lists and surgeon-specific duration estimates.

                                         Peri-operative care, intensive care, pain           Pre-anaesthesia assessment; reservable ICU bed
 Anaesthesia & Critical Care
                                         management                                          classes; ventilator availability.

                                                                                             Tertiary capability flag; pump and theatre
 Cardiac Surgery                         CABG, valve replacement
                                                                                             resource blocks.




                                   Project architecture baseline - 10 November 2026 | Page 42
                                                                                            KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5



Department                               Representative procedures                             Scheduling / operational requirements

                                                                                               Burn bed/isolation capability; debridement
Plastic & Reconstructive Surgery         Burns, post-trauma reconstruction
                                                                                               scheduling.

                                                                                               Neonatal/paediatric OT sessions linked to suitable
Paediatric Surgery                       Congenital defect repair, intussusception
                                                                                               recovery/NICU capacity.

                                                                                               OPD/minor-procedure room; maxillofacial
Dental & Maxillofacial                   Extractions, odontogenic infection, jaw fixation
                                                                                               trauma referral from ER.




F.3 Diagnostic and therapeutic support services
Service                                  Representative services                               In-system pathway

                                         Haematology, biochemistry, microbiology,              Order routing, barcode sample chain, critical-
Pathology & Laboratory Medicine
                                         immunology, cytology, histopathology                  result call-back and configured follow-up.

                                                                                               Modality worklists, STAT priority, PACS study
Radiology & Imaging                      X-ray, ultrasound, fluoroscopy, CT, MRI
                                                                                               references and radiologist reports.

                                                                                               Donor screening, component inventory/expiry,
                                         Donor screening, grouping, crossmatching,
Blood Bank & Transfusion                                                                       transactional crossmatch reservation and
                                         component issue, reaction work-up
                                                                                               reaction alerts.

                                                                                               Station/machine roster, session slots and
Dialysis Unit                            Haemodialysis sessions
                                                                                               maintenance lock-out.

                                                                                               Sedation checklist, slot booking and
Endoscopy Suite                          Upper GI endoscopy, colonoscopy
                                                                                               specimen/histopathology order linkage.

                                                                                               Referral queue, therapy plan, session tracking
Physiotherapy & Rehabilitation           Inpatient mobilization, outpatient therapy
                                                                                               and functional scoring.

                                                                                               Autoclave cycle/load logs, biological indicators,
Central Sterile Services (CSSD)          Instrument and linen sterilization                    quarantine on failed cycle and barcoded sterile
                                                                                               packs.




                                   Project architecture baseline - 10 November 2026 | Page 43
                                                                                                  KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




F.4 Non-clinical support operations
Department                                    Representative operations                              In-system pathway

                                                                                                     Indent-to-issue-to-receipt chain, reorder
Stores & Supply Chain                         Central/ward stores, indent issue, goods receipt
                                                                                                     thresholds and lot/expiry traceability.

                                                                                                     Diet order attached to admission; ward delivery
Dietary & Clinical Nutrition                  Ward meals, therapeutic diets, cafeteria
                                                                                                     and cafeteria cash-counter ledger.

                                              Hospital-acquired infection surveillance, audits,      Isolation flags, notifiable disease reporting, near-
Quality Assurance & Infection Control
                                              outbreak response                                      miss and needle-stick incident logs.

                                                                                                     Chain of custody, storage slot, release checklist
Mortuary                                      Intake, storage, release
                                                                                                     and death-notification data.

                                                                                                     Referral/transfer routing, crew/mileage log and
Ambulance & Patient Transport                 Inter-facility transfer and on-site transport
                                                                                                     emergency dispatch coordination.

                                              Linen exchange, ward/theatre cleaning, waste           Bed turnover and theatre-cleaning tasks,
Laundry & Housekeeping
                                              management                                             biohazard/sharps manifests and linen tracking.

                                                                                                     Incident tickets and role-based access zones for
Security & Access Control                     Perimeter control, incident response, escorting
                                                                                                     restricted areas.

                                              Routine childhood vaccination and catch-up             Immunisation schedule, session roster and
EPI / Immunisation
                                              campaigns                                              defaulter follow-up.

                                                                                                     Retention workflow, restricted MLC status,
Medical Records & Medico-Legal                Records retention and medico-legal cases               sealed/audited records and lawful disclosure
                                                                                                     process.

                                              Hospital-level user, workstation, printer, network     Helpdesk tickets, device health and escalation to
HIMS / IT Support
                                              and HMS support                                        provincial platform operations.

                                              Non-Sehat Card revenue, cash management and            Cash-counter ledger, daily reconciliation and
Finance & Accounts
                                              operational budgets                                    budget-versus-actual operational ledgers.




 CONFIGURATION RULE Every hospital may enable only the services it actually operates and is authorized to
 provide. A tertiary-only specialty or modality must not appear as available at a facility that lacks the qualified
 staff, equipment, support services or approved capability. Cross-hospital referral is used where an appropriate
 service is unavailable locally.




                                        Project architecture baseline - 10 November 2026 | Page 44
                                                                 KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




G. Glossary
Term                                        Definition in this architecture

HMS                                         Hospital Management System.

KP                                          Khyber Pakhtunkhwa.

                                            Computerized National Identity Card; normal adult patient identity
CNIC
                                            identifier.

                                            Child identity document/number used as the mandatory normal
B-Form
                                            registration identity for children.

patientId                                   Internal permanent patient UUID and primary key.

Encounter                                   One hospital-specific episode/visit linked to a patient and hospital.

OPD                                         Out-Patient Department.

ER                                          Emergency Room / Emergency Department.

IPD                                         In-Patient Department.

OT                                          Operating Theatre.

PACU                                        Post-Anaesthesia Care Unit / recovery area.

                                            Picture Archiving and Communication System; image storage
PACS
                                            authority external to the HMS.

LIS                                         Laboratory Information System.

RIS                                         Radiology Information System.

                                            Healthcare data exchange representation standard used for approved
FHIR R4
                                            interoperability exports.

DICOM                                       Imaging communication and worklist standard.

RBAC                                        Role-Based Access Control.

RLS                                         PostgreSQL Row-Level Security.

                                            Durable event record committed with the business transaction and
Outbox
                                            processed asynchronously.

                                            Temporary, reasoned, audited emergency access by an authorized
Break-Glass
                                            clinician.

FEFO                                        First-Expiry-First-Out stock issue policy.

                                            Deputy Commissioner; read-only aggregate hospital monitoring role in
DC
                                            this architecture.

MS                                          Medical Superintendent.

                                            Paperless information transfer between hospital services; does not
Zero-Parchi
                                            mean clinically necessary waiting is eliminated.




              Project architecture baseline - 10 November 2026 | Page 45
                                                                                        KP PROVINCIAL HMS | FINAL ARCHITECTURE v1.5




Final. Architecture Baseline Sign-off and Status
    PROJECT ARCHITECTURE BASELINE Version 1.5 consolidates the original v1.3 architecture and all project-
    owner-approved amendments through 10 November 2026. It is the controlling document for the next detailed
    system-design phase.


Architecture-level conflicts and unsafe illustrative assumptions identified during review have been corrected in
this version, including identity keys, hospital registry scope, tenant isolation, bed/admission history, queue
durability and states, outbox atomicity, maintenance/housekeeping state, roster solver expectations and shared
write-path governance.
The architecture is ready for the next phase: detailed schema engineering, permission design, module workflow
specifications, deployment engineering and test planning. It is not a statement that all real hospital policies, legal
approvals, Government integration contracts, procurement requirements or production acceptance evidence have
already been obtained.

Conditions that remain external to this architecture baseline
     Government-approved fee schedules, legal/privacy rules, official records-retention periods and statutory
      roles/delegations.
     Clinician/hospital-approved triage protocols, test catalogues, direct-access diagnostic lists, clinical thresholds,
      OT urgency definitions and site-specific roster/coverage rules.
     Official NADRA, Sehat Card Plus, SMS, PACS/LIS/RIS and other partner specifications, credentials, data-sharing
      approvals and certification access.
     Hosting/data-centre procurement, geographic DR site, network/connectivity sizing and independently tested
      RPO/RTO commitments.
     Pilot hospital selection, departmental champions, migration scope, support staffing and government go-live
      authority.

    NEXT GATE Proceed to Phase 0 detailed system design. Do not begin broad feature coding until the complete
    ERD/Prisma schema, role-permission matrix, workflow acceptance criteria, pilot scope and CI/security test
    baseline are reviewed and signed off.


End of Final Architecture Blueprint - Version 1.5




                                       Project architecture baseline - 10 November 2026 | Page 46
