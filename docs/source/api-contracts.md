KP PROVINCIAL HMS  |  API & MODULE CONTRACTS

**API ****&**** MODULE**
**CONTRACTS**

**KP Provincial Hospital Management System**

Shared commands • queries • events • error handling • provider adapters • developer integration rules

**DOCUMENT STATUS  **Version 0.1 — draft technical contract baseline. Source-derived architecture constraints are distinguished from proposed internal names/shapes. Official external provider payloads are intentionally not invented; they remain pending partner specifications and conformance approval.

**Document ID: **KP-HMS-API-001

**Date: **10 November 2026

**Version: **0.1

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5

**Requirements baseline: **KP Provincial HMS SRS v0.1

**Data contract: **KP Provincial HMS Master Database ERD & Data Dictionary v0.1

**Authorization baseline: **KP Provincial HMS Roles & Permissions Matrix v0.1

**Target architecture: **One centralized modular monolith; one PostgreSQL schema; hospital tenancy via hospitalId

# Document Control and Usage

| **Control** | **Value** |
| --- | --- |
| Status | Draft v0.1 for technical and module-owner review; proposed internal interface names require approval before implementation. |
| Primary audience | Backend/frontend developers, module owners, database architect, QA/security engineers, DevOps and AI coding agents. |
| First-party interface | React Server Components for reads; Server Actions for first-party writes; shared server-only domain commands and queries. |
| External interface | Replaceable provider adapters and authenticated webhook receivers; partner schemas remain separate and versioned. |
| Database contract | Canonical model and field names are defined by the Database ERD & Data Dictionary v0.1. |
| Authorization contract | Role/scope/action and patient privacy constraints are defined by Roles & Permissions Matrix v0.1. |
| Change control | Contract change request + impact review + version + tests + coordinated PR. No private module-local aliases. |

# 1. Contract status labels and source hierarchy

| **Label** | **Meaning** | **How developers must use it** |
| --- | --- | --- |
| [SOURCE] | Explicitly specified by Architecture v1.5, SRS v0.1 or the approved data/role documents. | Must be preserved unless a superseding approved decision changes it. |
| [PROPOSED] | A concrete internal operation name, DTO, event name or error shape drafted to make the source requirements implementable. | Use as the single proposed baseline once reviewed; do not treat it as an external/official provider schema. |
| [TBD] | Source documents do not supply enough detail or the decision belongs to a government/vendor/clinical owner. | Do not guess or hard-code. Track owner and gate; use simulated adapter contracts in non-production where applicable. |

Architecture v1.5 controls deployment style, application boundaries, tenancy, workflow behaviour, integration boundaries and failure handling.

SRS v0.1 controls the testable functional/non-functional requirements and identifies external interfaces whose wire contracts are pending.

Database ERD/Data Dictionary v0.1 controls entity/field names, shared command envelope semantics, event persistence and module ownership.

Roles & Permissions Matrix v0.1 controls role codes, permission codes, scope, care relationship and privacy restrictions.

If two documents conflict, raise a tracked discrepancy; do not reconcile it silently in one module. The controlling Architecture v1.5 and any later approved owner decision govern resolution.

**CENTRAL RULE  **A module contract is not a second database schema. It defines how a module calls another module’s published domain capability and how data/events cross that boundary. The owning module remains the only normal writer for its domain.

# 2. Architecture API Surface and Runtime Topology

The HMS is a centralized modular monolith, not a network of internal REST microservices. First-party UI requests use the Next.js server-side application. External integrations are replaceable adapters. Workers and webhooks reuse the same domain command layer as the first-party UI.

| **Surface** | **Contract role** | **Allowed responsibility** |
| --- | --- | --- |
| React Server Components (RSC) | First-party read/render surface. | Call approved query services; return minimum role- and scope-filtered DTOs. Do not mutate authoritative state. |
| Server Actions | First-party UI write boundary. | Validate input; derive trusted actor/scope; call shared domain command; execute state transition transactionally; return typed ActionResult. |
| Shared domain layer | Authoritative business logic. | Own commands/queries, authorization, tenant context, validation, transactions, invariants, idempotency, audit and outbox writes. |
| Outbox/scheduled workers | Asynchronous internal callers. | Invoke the same domain command/services; retry safely; never bypass tenant checks, audit, validation or idempotency. |
| app/api webhook receivers | External callback boundary only. | Authenticate/signature-check, replay-protect, validate and persist/enqueue callback; never run long business processing inline. |
| PostgreSQL + Prisma | System of record. | Persist authoritative patient, encounter, queue, bed, stock, billing, configuration and audit data. |
| Redis | Rebuildable real-time/cache layer. | Cache/pub-sub/display invalidation and ephemeral coordination only; never sole authority for patient, token, stock or billing state. |
| Provider adapters | Replaceable external boundary. | Translate internal commands to approved provider contracts; isolate endpoint/auth/version changes from domain modules. |

## 2.1 Non-negotiable topology rules

[SOURCE] One repository/application core with clear domain-module ownership; no independent database per module or hospital without a superseding ADR.

[SOURCE] `/app/[hospitalSlug]/...` is the hospital workspace; `/command/...` is the province-wide scope. `proxy.ts` performs authentication/session validation, route/scope resolution and coarse RBAC.

[SOURCE] Domain logic is server-only. First-party UI does not call a custom internal REST API; RSC reads and Server Actions writes use domain services.

[SOURCE] `/api` is reserved for external webhook receivers. It is not a second first-party API surface.

[SOURCE] Server Actions, background workers and webhook receivers all invoke the same server-only domain command layer. No worker/webhook bypasses tenant context, authorization, invariants, audit or idempotency.

[SOURCE] Each tenant operation receives a trusted hospital context from the authenticated route/session. Never trust a browser-supplied `hospitalId`.

## 2.2 Deployable units

| **Deployable unit** | **Main contract responsibilities** |
| --- | --- |
| web | Next.js pages, proxy, Server Actions, Patient/Hospital/Provincial portals and external webhook endpoints. |
| worker-outbox | External-provider submissions, notification delivery, retries, reconciliation and payer claim status processing. |
| worker-jobs | Roster generation, follow-up tasks, alert sweeps, retention tasks and other scheduled work. |
| migrate | Controlled Prisma migration job using reviewed expand/contract migrations. |

# 3. Canonical Naming, Types and Serialization

| **Concern** | **Canonical rule** | **Example** |
| --- | --- | --- |
| Entity/model | Singular PascalCase. | Patient, Encounter, QueueTicket, ImagingOrder |
| Field/property | camelCase. | patientId, staffDeploymentId, hospitalId |
| Identifiers | UUID primary/foreign keys named after entity. | encounterId → Encounter.encounterId |
| Tenant field | Exact field `hospitalId` on tenant-owned data. | QueueTicket.hospitalId |
| Patient identity | Permanent internal patient key is `patientId`; CNIC/B-Form is protected identity data, not the application PK. | patientId: UUID |
| Staff/hospital doctor reference | Use `staffDeploymentId`, not `doctorId`/`doctorID`. | OPDAppointment.staffDeploymentId |
| Timestamps | UTC ISO 8601 on API/service boundaries; TIMESTAMPTZ in DB. | 2026-11-10T12:30:00Z |
| Date only | ISO `YYYY-MM-DD`, no timezone. | serviceDate: 2026-11-10 |
| Time of day | ISO local clock value plus named hospital timezone context. | startTime: 08:30:00; timezone from Hospital config |
| Money | Decimal string at boundary; NUMERIC in DB; currency code explicit. | amount: "1250.00", currencyCode: "PKR" |
| Quantity | Decimal string/number only under typed schema, plus unit. | quantity: "2.000", unitOfMeasureCode: "UNIT" |
| Status and type | Canonical enum/code string from shared catalogue. | status: "IN_PROGRESS" |
| JSON payload | Only for schema-versioned variable structure; core relational data remains typed. | payload + schemaVersion |
| Nullable/optional | Use null only for intentional null; omit optional field if absent. Do not substitute empty string. | guardianPatientId: null |

## 3.1 Forbidden naming drift

| **Use this canonical name** | **Never introduce these alternatives** |
| --- | --- |
| patientId | patientID, patient_id, cnic, patientCnic as a foreign key |
| hospitalId | hospitalID, hospital_id, tenantId |
| staffDeploymentId | doctorId, doctorID, doctor_id, doctorDeploymentId |
| encounterId | visitId, encounterID, encounter_id |
| queueTicketId | tokenId, queue_ticket_id |
| imagingOrderId | radiologyRequestId, imaging_order_id |
| medicationOrderId | prescriptionId as database model name, medication_order_id |
| bedAssignmentId | admissionBedId, bed_id as a different entity identifier |
| paymentTransactionId | paymentId, transaction_id |
| createdAt / updatedAt | created_on, createdDateTime, updated_date |

**CANONICAL SOURCE  **The Database ERD & Data Dictionary v0.1 is the authority for model and field spelling. This contract does not create alternate model names or re-key its entities.

# 4. Shared Command, Query and Result Contracts

The following shapes are proposed application-level TypeScript contracts. The data dictionary requires common command envelope semantics; the exact package layout and TypeScript interfaces are to be ratified during initial repository setup.

## 4.1 Trusted command context

type ScopeType = "PROVINCE" | "DISTRICT" | "HOSPITAL";

type CommandContext = {
  commandId: string;          // UUID; one command invocation
  actorUserId: string;        // authenticated user or service principal
  scopeType: ScopeType;
  hospitalId: string | null;  // server-resolved; null for global command
  correlationId: string;     // end-to-end request/trace
  idempotencyKey?: string;    // required for retryable/duplicate-sensitive work
  reasonCode?: string;        // required for override/correction/cancel/etc.
  expectedVersion?: number;   // optimistic concurrency, when supported
};

// Internal only. Do not accept actorUserId or hospitalId from the browser.
// Auth/session + route + active assignment derive this context.

## 4.2 Public Server Action input versus trusted context

| **Public input may contain** | **Server derives; must not trust client value** |
| --- | --- |
| Target identifiers such as patientId, encounterId, queueTicketId, admissionId, imagingOrderId, etc. | actorUserId from authenticated session/service principal. |
| Business payload fields defined by the module input schema. | hospitalId and scopeType from trusted route/session and active UserRoleAssignment. |
| idempotencyKey for client-retryable operations where the contract asks for it. | Permissions, active StaffDeployment, role assignment validity, care-team relationship and qualification. |
| expectedVersion for optimistic concurrency on versioned resources. | correlationId propagation, audit actor, createdBy/updatedBy values and system metadata. |
| reasonCode and reason text when the workflow requires a justification. | Provider secret references, environment config and service credentials. |

## 4.3 Standard command result

type ActionResult<T> =
  | {
      ok: true;
      data: T;
      meta: {
        commandId: string;
        correlationId: string;
        completedAt: string; // UTC ISO 8601
        resourceVersion?: number;
      };
    }
  | {
      ok: false;
      error: {
        code: ErrorCode;
        message: string;       // safe, user-facing message
        fieldErrors?: Record<string, string[]>;
        retryable: boolean;
        correlationId: string;
      };
    };

## 4.4 Standard query result and pagination

type PageResult<T> = {
  items: T[];
  page: {
    pageSize: number;
    nextCursor: string | null;
    totalCount?: number; // only if explicitly requested and safe
  };
  meta: { correlationId: string; generatedAt: string };
};

// Query DTOs use explicit filters and whitelisted sort keys.
// Cursor values are opaque; clients must not compose their own cursor.

## 4.5 Error code catalogue [PROPOSED]

| **Code** | **Meaning** | **Retry / next step** | **Response safety** |
| --- | --- | --- | --- |
| VALIDATION_ERROR | Input failed schema or business validation. | No; user must correct input. | May include fieldErrors; never echo secrets/identity number. |
| UNAUTHENTICATED | No valid session/service identity. | After login/session recovery. | Do not reveal whether a target record exists. |
| FORBIDDEN | Actor lacks required permission, scope or relationship. | No; authorization must change. | Generic safe message; log denied access. |
| NOT_FOUND | Resource does not exist or is not visible in this scope. | No. | Avoid cross-tenant existence disclosure. |
| CONFLICT | Current business state prevents the operation. | After state is refreshed/changed. | Return safe current-state code if authorized. |
| STALE_VERSION | expectedVersion does not match current version. | Yes, after refresh/review. | Return latest version only if actor can read it. |
| DUPLICATE_IDENTITY | Identity lookup hash conflicts with an existing patient. | No; perform match/reconciliation workflow. | Do not return identity payload without authorization. |
| INVALID_STATE_TRANSITION | Requested state change is not allowed. | Only after an allowed prior transition. | Return current state only if authorized. |
| CAPACITY_EXCEEDED | Approved doctor, queue, ward, theatre or resource capacity is full. | Yes, after capacity changes. | Return next valid options only. |
| RESOURCE_UNAVAILABLE | Required equipment/service/dependency unavailable. | Yes, after service recovers or alternative selected. | Never imply allocation succeeded. |
| POLICY_BLOCKED | Operation blocked by approved clinical/financial/operational policy. | After authorized policy path or approver decision. | Do not leak sensitive policy logic to unauthorized callers. |
| PROVIDER_UNAVAILABLE | External provider timed out/unavailable. | Yes, async retry/reconciliation as designed. | Do not block emergency care or unrelated workflow. |
| RATE_LIMITED | Rate or abuse control applied. | Yes, after retry window. | Safe retry guidance only. |
| INTERNAL_ERROR | Unexpected failure. | Possibly; only with idempotency protection. | No stack, SQL, provider secret or patient data in response. |

## 4.6 Validation conventions

Validate every command at the Server Action boundary and again in the domain service when the service can be invoked by workers/webhooks. Use one shared schema/type definition, not copied frontend and backend definitions.

Reject unknown enum values, unexpected fields where strict validation applies, invalid UUIDs, invalid date ranges, negative monetary/quantity values where disallowed and malformed identifiers.

Never place CNIC/B-Form, patient clinical detail, OTP, secret, authorization token or raw provider response in URLs, routine logs, correlation metadata or error messages.

Keep public DTOs separate from Prisma models. Do not return raw ORM entities, credential hashes, encrypted payloads, audit internals or full provider payloads.

Use stable code fields and display labels separately; clients do not derive business logic from display strings.

# 5. Idempotency, Concurrency and Transaction Contracts

| **Concern** | **Required behaviour** | **Applies to** |
| --- | --- | --- |
| Idempotency | Same idempotencyKey + same operation returns the existing committed outcome or a safe in-progress result; conflicting reuse is rejected. | Queue token creation, appointment booking, payment, payer claim, dispensing, webhook processing and other retry-sensitive commands. |
| Optimistic concurrency | Use expectedVersion for mutable/versioned objects; return STALE_VERSION on mismatch. | Hospital configuration, schedules, fee schedules, published roster, records with versioned edit lifecycle. |
| Pessimistic/row locking | Use PostgreSQL transactions/locks for allocation contention. Redis is never the only allocation lock or authority. | Bed assignment and theatre/resource reservations; source architecture has explicit allocation locking strategy. |
| Tenant ownership | Tenant FK path and hospitalId must match the trusted context. | Every hospital-owned object and parent-child relationship. |
| Audit atomicity | Important actor/action/scope/result events are committed consistently with the operation. | Identity, clinical records, queue, admissions, billing, role/schedule/fee changes and exports. |
| Outbox atomicity | Business row(s) and OutboxEvent commit in the same PostgreSQL transaction. | Payer claims, notifications and any durable external work. |
| External network calls | Never hold a clinical/financial transaction open while waiting for a third-party provider. | NADRA, payer, SMS/OTP, PACS, LIS/RIS and related providers. |

## 5.1 Transaction invariants carried from the data dictionary

QueueTicket creation, QueueCounter increment, issued token number and idempotency record commit in one database transaction.

Admission, active BedAssignment, bed operational state and encounter transition commit together.

OT procedure and all required ResourceReservation records commit as one reservation group; partial reservation is not treated as a successful booking.

Dispense, DispenseLine and corresponding StockLedger movements commit together.

Payment, PaymentTransaction, BillingLedger posting and receipt eligibility commit consistently; a receipt cannot exist without a committed/confirmed payment.

Business state and OutboxEvent commit in one transaction; external network execution begins only after commit.

Correction of finalized clinical, identity or financial data uses a correction/amendment or compensating transaction; do not overwrite history.

## 5.2 Retry policy [PROPOSED default; per-provider tuning TBD]

| **Rule** | **Contract** |
| --- | --- |
| Timeouts | Set explicit connect and total request timeouts per provider and operation; values live in provider config, not duplicated across modules. |
| Retryable outcomes | Network timeout, transient 5xx, rate limiting with Retry-After, and explicit temporary-unavailable responses may be retried. |
| Non-retryable outcomes | Schema validation, invalid credentials, invalid business request and definitive rejection are not blindly retried. |
| Backoff | Exponential backoff with jitter and bounded attempts; values configurable per provider/operation. |
| Circuit breaker | Open/half-open/closed health behaviour for providers with repeated failure; never blocks unrelated core care. |
| Dead letter | Exhausted or ambiguous outcome becomes an authorized reconciliation/manual-review item; no silent data loss. |
| Replay | Retry uses the same idempotency key where provider contract supports it; otherwise use provider-specific reconciliation before resubmission. |

# 6. Module Boundaries and Published Contracts

The module catalogue follows the ownership boundaries in Database ERD/Data Dictionary v0.1 Appendix C. “Owns” means the module defines and normally writes that domain’s entities. Other modules consume a published query or command contract; they do not reach into the owner’s tables with ad hoc Prisma queries.

## Identity and access

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | GlobalUser, Role, Permission, RolePermission, UserRoleAssignment, StaffDeployment, StaffSpecialtyQualification, UserCredential, OneTimeCodeChallenge |
| Commands [PROPOSED] | inviteUser; activateAccount; assignRole; revokeRoleAssignment; deployStaff; transferStaff; issueSession; revokeSessions |
| Queries [PROPOSED] | getCurrentPrincipal; getUserAssignments; getActiveDeployment; getPermissionSet |
| Events produced | hospital.registry / user / staff workflows; audit |
| Dependencies / consumers | Global foundation; called by all domains. |

## Hospital registry and onboarding

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Hospital, District, DepartmentTemplate, HospitalDepartment, HospitalConfigurationVersion, HospitalGoLiveCheck |
| Commands [PROPOSED] | createHospital; configureHospitalDepartment; publishHospitalConfiguration; recordGoLiveCheck; approveHospitalActivation |
| Queries [PROPOSED] | getHospitalBySlug; getHospitalConfiguration; listEnabledDepartments; getOnboardingStatus |
| Events produced | hospital.created; hospital.configuration.published; hospital.activated |
| Dependencies / consumers | Identity/access, all tenant modules. |

## Patient identity and registration

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Patient, PatientIdentity, PatientGuardianLink, PatientMergeEvent, EmergencyCase |
| Commands [PROPOSED] | registerPatient; resolvePatientIdentity; recordIdentityVerification; createEmergencyIdentity; linkGuardian; requestPatientCorrection; reviewDuplicate; mergePatient |
| Queries [PROPOSED] | findPatientMatch; getPatientIdentityStatus; getPatientDemographicsForRegistration; getGuardianContext |
| Events produced | patient.registered; identity.verification.requested; identity.verification.updated; patient.merge.completed |
| Dependencies / consumers | Identity provider adapter, encounter, registration UI, audit. |

## Patient care and encounters

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Encounter, ClinicalNote, Diagnosis, VitalObservation, PatientAllergy, Referral, DischargeSummary, ClinicalAmendment, EncounterCareTeamMember, PatientClinicalSummary |
| Commands [PROPOSED] | openEncounter; assignCareTeam; createClinicalNote; signClinicalNote; recordDiagnosis; recordVital; createReferral; createDischargeSummary; amendClinicalRecord; refreshClinicalSummary |
| Queries [PROPOSED] | getEncounterForCare; getPatientClinicalSummaryForCare; getEncounterTimeline; getReleasedPatientRecords |
| Events produced | encounter.opened; clinical.note.signed; diagnosis.recorded; referral.created; discharge.summary.signed |
| Dependencies / consumers | Patient identity, OPD/ER, diagnostics, IPD, pharmacy, finance. |

## Emergency and triage

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | EmergencyCase, triage/encounter workflow records (as defined by approved ER module schema) |
| Commands [PROPOSED] | arriveEmergencyCase; recordTriage; changeAcuityWithReason; reconcileEmergencyIdentity; handoverEmergencyCase |
| Queries [PROPOSED] | getEmergencyBoard; getTriageQueue; getEmergencyCaseForCare |
| Events produced | emergency.arrived; emergency.triaged; emergency.handover.completed |
| Dependencies / consumers | Patient identity, encounter, queue, clinical team, diagnostics, beds. |

## OPD and doctor scheduling

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | DoctorSchedule, DoctorCapacity, OPDAppointment, QueueInterruptionPolicy |
| Commands [PROPOSED] | publishDoctorSchedule; setDoctorCapacity; bookOPDAppointment; rescheduleOPDAppointment; requestDoctorPreference; approveScheduleChange; configureEmergencyInterruptionPolicy |
| Queries [PROPOSED] | listEligibleDoctors; getDoctorAvailability; getOPDAppointment; getScheduleVersion; getCapacitySnapshot |
| Events produced | opd.appointment.booked; opd.appointment.changed; doctor.schedule.published; doctor.capacity.changed |
| Dependencies / consumers | Hospital departments, staff deployments, specialties, queue, patient identity. |

## Queue management

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Queue, QueueCounter, QueueTicket, QueueEvent, QueueAllocationDecision |
| Commands [PROPOSED] | issueQueueTicket; callNextTicket; recallTicket; markNoShow; serveTicket; cancelTicket; reassignTicket; recordPriorityOverride |
| Queries [PROPOSED] | getQueueBoard; getTicketStatus; getPatientQueuePosition; getQueueWaitMetrics |
| Events produced | queue.ticket.issued; queue.ticket.called; queue.ticket.state_changed; queue.priority.overridden |
| Dependencies / consumers | Encounter, OPD, ER, lab, radiology, pharmacy, blood bank. |

## Laboratory

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | LaboratoryTest, LaboratoryOrder, Specimen, LabWorklistItem, LabResult, ResultVerification, CriticalResultAlert |
| Commands [PROPOSED] | createLaboratoryOrder; collectSpecimen; receiveSpecimen; rejectSpecimen; assignLabWorklist; enterLabResult; verifyLabResult; releaseLabResult; acknowledgeCriticalResult |
| Queries [PROPOSED] | getLabWorklist; getLaboratoryOrder; getSpecimenStatus; getReleasedLabResult |
| Events produced | lab.order.created; lab.specimen.received; lab.result.entered; lab.result.verified; lab.result.released; lab.critical.alerted |
| Dependencies / consumers | Encounter, patient, queue, notification, optional LIS/instruments. |

## Radiology

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | ImagingResource, ImagingProcedureCatalog, ImagingOrder, ImagingAppointment, ImagingAvailability, ImagingStudy, RadiologyReport, ReportAmendment, CriticalImagingAlert |
| Commands [PROPOSED] | createImagingOrder; scheduleImaging; recordStudyPerformed; attachPacsReference; signRadiologyReport; releaseRadiologyReport; amendRadiologyReport; acknowledgeCriticalFinding |
| Queries [PROPOSED] | getRadiologyWorklist; getImagingOrder; getStudyStatus; getReleasedRadiologyReport |
| Events produced | imaging.order.created; imaging.study.completed; radiology.report.signed; radiology.report.released; imaging.critical.alerted |
| Dependencies / consumers | Encounter, patient, queue, assets, PACS/DICOM and optional RIS. |

## IPD and beds

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Ward, Bed, Admission, BedAssignment, WardTransfer, HousekeepingTask |
| Commands [PROPOSED] | requestAdmission; confirmAdmission; allocateBed; transferPatient; releaseBed; requestHousekeeping; verifyBedTurnover |
| Queries [PROPOSED] | getAdmission; getWardBoard; getBedAvailability; getPatientBedAssignmentHistory |
| Events produced | admission.requested; admission.confirmed; bed.assignment.created; bed.assignment.released; ward.transfer.completed |
| Dependencies / consumers | Encounter, clinical, bed/asset maintenance, OT, finance, housekeeping. |

## OT and surgery

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | SurgicalRequest, SurgicalWaitingListEntry, OtTheatre, OtSession, OtProcedure, ResourceReservation, RecoverySlot, ScheduleVersion, ScheduleChange |
| Commands [PROPOSED] | createSurgicalRequest; assessSurgicalReadiness; updateClinicalPriorityWithReason; publishOtSession; scheduleOtProcedure; reserveOtResources; changeScheduleWithImpact; cancelOtReservation |
| Queries [PROPOSED] | getSurgicalWaitingList; getOtSchedule; getResourceAvailability; getProcedureReservationGroup |
| Events produced | surgery.request.created; surgery.waitlist.updated; ot.session.published; ot.procedure.scheduled; ot.schedule.changed |
| Dependencies / consumers | Admission, clinical, HR/staff schedules, theatre/equipment assets, PACU/recovery, bed capacity. |

## Pharmacy and stores / CSSD

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Medicine, FormularyItem, PharmacyLocation, PharmacyStockBatch, StockLedger, StockTransfer, MedicationOrder, MedicationOrderLine, Dispense, DispenseLine, Supplier, StoreIndent, GoodsReceipt, SterilizationLoad, SterilePack |
| Commands [PROPOSED] | createMedicationOrder; validatePrescription; dispenseMedication; reverseDispenseWithReason; postStockMovement; transferStock; createStoreIndent; receiveGoods; recordSterilizationLoad; releaseSterilePack |
| Queries [PROPOSED] | getPrescriptionForDispense; getStockByLocation; getStockLedger; getExpiringStock; getStoreIndentStatus; getSterilizationLoadStatus |
| Events produced | medication.order.signed; pharmacy.dispense.committed; stock.movement.posted; stock.transfer.received; sterilization.load.completed |
| Dependencies / consumers | Encounter, patient, finance, OT, stores/suppliers, optional notification. |

## HR and rostering

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Roster, ShiftAssignment, AttendanceEvent, LeaveRequest, TrainingRecord, CoverageDemand, FairnessLedger, StaffTransferOrder |
| Commands [PROPOSED] | requestLeave; decideLeave; recordAttendanceEvent; generateRoster; approveRoster; publishRoster; requestStaffTransfer; approveStaffTransfer; completeStaffTransfer |
| Queries [PROPOSED] | getStaffRoster; getOwnAttendance; getCoverageDemand; getFairnessLedger; getTransferStatus |
| Events produced | roster.generated; roster.approved; roster.published; staff.transfer.completed |
| Dependencies / consumers | Identity, StaffDeployment, hospital departments, doctor/OT schedules, maintenance coverage. |

## Works, assets and maintenance

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | Asset, MaintenanceTicket, MaintenanceAssignment, RepairWorkLog, RepairVerification, HousekeepingTask |
| Commands [PROPOSED] | reportAssetFault; assignMaintenanceTicket; startRepair; recordRepairWork; submitRepairForVerification; verifyRepair; releaseAssetFromMaintenanceHold |
| Queries [PROPOSED] | getMaintenanceBoard; getAssetStatus; getTicketHistory; getAssignedMaintenanceTasks |
| Events produced | maintenance.ticket.opened; maintenance.ticket.assigned; maintenance.repair.verified; asset.maintenance_hold.changed |
| Dependencies / consumers | Staff deployment, beds, OT, radiology, facility resources, IT support. |

## IT helpdesk and module health

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | ITSupportTicket, ModuleHealthStatus, platform operation records |
| Commands [PROPOSED] | createITSupportTicket; assignITSupportTicket; updateITSupportTicket; setModuleMaintenanceState; restoreModuleService |
| Queries [PROPOSED] | getITSupportBoard; getModuleHealth; getDependencyHealth; getOutageStatus |
| Events produced | it.ticket.opened; it.ticket.updated; module.health.changed; module.maintenance.started; module.service.restored |
| Dependencies / consumers | Identity/access, platform telemetry, hospital configuration, notification. |

## Finance and payer

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | FeeSchedule, FeeScheduleVersion, FeeLine, BillingLedger, Invoice, InvoiceLine, PaymentTransaction, DigitalReceipt, RefundRequest, FinancialAdjustment, CashierShift, DailyReconciliation, PayerClaim |
| Commands [PROPOSED] | publishFeeScheduleVersion; postCharge; issueInvoice; recordPayment; issueReceipt; requestRefund; approveRefund; postAdjustment; closeCashierShift; reconcileDaily; submitPayerClaim; reconcilePayerClaim |
| Queries [PROPOSED] | getInvoice; getBillingLedger; getPatientOwnReceipts; getFeeScheduleAtDate; getPayerClaimStatus; getReconciliationWorklist |
| Events produced | fee.schedule.published; invoice.issued; payment.confirmed; refund.posted; payer.claim.submitted; payer.claim.status_changed |
| Dependencies / consumers | Encounter, admission/discharge, pharmacy/diagnostics/OT billable services, payer adapter. |

## Complaints and record corrections

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | PatientComplaint, ComplaintAssignment, ComplaintEvent, RecordCorrectionRequest, RecordAmendment |
| Commands [PROPOSED] | submitComplaint; triageComplaint; assignComplaint; resolveComplaint; requestRecordCorrection; approveRecordCorrection; applyRecordAmendment |
| Queries [PROPOSED] | getPatientOwnComplaint; getAssignedComplaint; getComplaintHistory; getCorrectionRequestStatus |
| Events produced | complaint.submitted; complaint.assigned; complaint.resolved; record.correction.applied |
| Dependencies / consumers | Patient portal, registration/records, billing, clinical/diagnostic owner, audit. |

## Integration and notifications

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | IntegrationProviderConfig, OutboxEvent, WebhookReceipt, IntegrationAttempt, ReconciliationCase, Notification |
| Commands [PROPOSED] | queueProviderRequest; processOutboxEvent; receiveProviderWebhook; reconcileProviderStatus; sendNotification; retryDeadLetterWithApproval |
| Queries [PROPOSED] | getProviderHealth; getIntegrationAttempt; getReconciliationCase; getNotificationStatus |
| Events produced | provider.request.completed; provider.callback.received; integration.reconciliation.opened; notification.delivery.updated |
| Dependencies / consumers | All source modules; external providers; worker-outbox. |

## Audit, security and reporting

| **Contract area** | **Owned interface / responsibility** |
| --- | --- |
| Entities owned | AuditEvent, SecurityAlert, report/read projections, BreakGlassAccess |
| Commands [PROPOSED] | recordAuditEvent; openSecurityAlert; assignInvestigation; reviewBreakGlass; exportApprovedReport |
| Queries [PROPOSED] | getScopedOperationalReport; getAggregateProvinceReport; getAggregateHospitalReport; getAssignedAuditEvidence |
| Events produced | audit.event.recorded; security.alert.created; breakglass.reviewed; report.exported |
| Dependencies / consumers | All domains; authorization and data minimization. |

**OWNERSHIP RULE  **The operation names above are a proposed shared catalogue, not endpoints already implemented. Approve each module’s operation list and request/response DTO during the module-specification phase. A consumer calls the provider module’s domain service; it must not read/write the provider’s tables directly.

# 7. Shared Event Contract

Events communicate committed facts between modules and to asynchronous workers. They are not commands: an event announces something that has already happened. Event consumers must be idempotent because delivery is at-least-once, not exactly-once.

## 7.1 Event envelope [PROPOSED mapping to OutboxEvent]

type DomainEvent<TPayload> = {
  eventId: string;             // OutboxEvent.outboxEventId
  eventType: string;           // stable dot-delimited name
  eventVersion: number;        // starts at 1 for first published schema
  occurredAt: string;          // UTC ISO 8601
  scopeType: "PROVINCE" | "DISTRICT" | "HOSPITAL";
  hospitalId: string | null;   // null only for an explicitly global event
  aggregateType: string;       // canonical model/aggregate name
  aggregateId: string;         // UUID
  correlationId: string;
  idempotencyKey: string;
  payload: TPayload;           // minimal, versioned, typed data
};

// Persist OutboxEvent in the same DB transaction as the fact.
// Consumer stores/recognizes eventId or idempotencyKey before side effects.

## 7.2 Event naming and compatibility rules

Use lower-case dot-delimited event names: `queue.ticket.issued`, `admission.confirmed`, `payment.confirmed`. Event names are distinct from action/permission codes.

Each event has an integer eventVersion. Do not change field meaning or remove/rename a published field within the same version.

Prefer additive optional fields for compatible change. Breaking change requires a new event version and consumer migration plan.

Payloads carry IDs and minimum business facts, not complete patient charts or unnecessary clinical details. Consumers retrieve authorized details from the owning module when required.

Do not publish an event before the source transaction commits. Do not call an external provider inside the transaction.

A consumer records processed event identity before applying non-idempotent side effects; a duplicate delivery must not create a second invoice, payment, queue token, notification or claim.

## 7.3 Canonical event catalogue [PROPOSED v1 names]

| **Event name** | **Publisher** | **Typical consumers** |
| --- | --- | --- |
| patient.registered | Patient identity/registration | Registration, audit, patient portal |
| patient.identity.verification_requested | Identity service | Identity provider adapter |
| patient.identity.verification_updated | Identity service | Registration, medical records, patient portal status |
| patient.merge.completed | Medical records | Patient history projection and audit |
| encounter.opened | Encounter | Queue, clinical workflow and patient timeline |
| emergency.arrived | ER | ER worklist, triage queue and notification as configured |
| emergency.triaged | ER | Emergency queue ordering and clinical worklist |
| opd.appointment.booked | OPD scheduling | Queue and patient portal |
| doctor.schedule.published | Scheduling | OPD availability/booking cache and notifications |
| queue.ticket.issued | Queue | Display/notification consumers |
| queue.ticket.state_changed | Queue | Queue boards and operational reporting |
| diagnostic.order.created | Clinical orders | Lab/radiology worklist |
| lab.result.verified | Laboratory | Clinical review and critical-result workflow |
| lab.result.released | Laboratory | Patient portal and notification |
| imaging.study.completed | Radiology | Report worklist / PACS status reconciliation |
| radiology.report.released | Radiology | Clinical review, patient portal and notification |
| admission.confirmed | IPD | Bed workflow, finance, ward board |
| bed.assignment.created | IPD/Bed allocation | Ward board and operational reporting |
| ot.procedure.scheduled | OT | Resource board, admission and patient communication |
| pharmacy.dispense.committed | Pharmacy | Stock ledger, billing and patient portal |
| stock.movement.posted | Stores/pharmacy | Inventory projection and reorder/reporting |
| invoice.issued | Finance | Patient portal and cashier/reconciliation |
| payment.confirmed | Finance | Receipt, invoice balance and payer workflow if applicable |
| payer.claim.status_changed | Payer adapter/finance | Billing worklist and reconciliation |
| maintenance.ticket.opened | Works/maintenance | Division assignment and resource lock process |
| maintenance.repair.verified | Works/maintenance | Asset/bed/theatre availability decision |
| roster.published | HR | Staff roster views and capacity/schedule inputs |
| hospital.configuration.published | Hospital registry | Affected module configuration refresh |
| notification.delivery.updated | Notification service | Patient/staff notification status |
| module.health.changed | Platform operations | Role-scoped dashboards and maintenance page routing |

## 7.4 Event payload rules

| **Event family** | **Required identifiers (minimum)** | **Sensitive-data rule** |
| --- | --- | --- |
| Patient/identity | patientId; patientIdentityId where needed; verification status/source code; correlationId. | Never include raw CNIC/B-Form or decrypted identity number in general event bus payload. |
| Encounter/clinical | patientId; encounterId; hospitalId; event type; occurredAt; status/version. | No full clinical note/diagnosis narrative in generic event; require authorized query for detail. |
| Queue/appointment | queueTicketId; queueId; encounterId or patientId where required; tokenNumber; state. | Public display consumers use token/display data, not full patient identity. |
| Lab/radiology | orderId; specimenId/studyId; status; verification/release timestamps; report reference. | Clinical values/narrative are limited to authorized clinical consumer; no result text in SMS. |
| Finance | invoiceId/paymentTransactionId/payerClaimId; amount/currency; status; version. | Do not publish full payment credentials, account/card data or unrelated clinical details. |
| Maintenance/IT | ticketId; assetId/moduleCode; priority/status; hospitalId. | Do not add patient-identifiable context unless absolutely necessary and authorized. |

# 8. External Provider Adapter Contracts

The architecture and SRS specify service families and behaviours, not final partner wire schemas. Internal interfaces below are proposed stable adapter methods. Each adapter maps to the partner’s approved schema only after the official specification, credentials, legal/data-sharing approval and conformance tests are supplied.

| **Provider family** | **Internal adapter operations [PROPOSED]** | **Source-defined boundary / TBD** |
| --- | --- | --- |
| NADRA / CNIC-B-Form identity | verifyIdentity; getVerificationStatus; reconcilePendingIdentity | CNIC/B-Form verification request/result. Official schema, authentication, credentials, codes and SLA are TBD. Emergency treatment cannot wait for provider round trip. |
| Sehat Card Plus / payer | checkEligibility; requestPreAuthorization; submitClaim; getClaimStatus; receiveAdjudicationEvent | Eligibility, pre-authorization, claim submission, claim status and adjudication callback. Final payload and credentials must be ratified with payer; clinical work/discharge must not wait. |
| SMS / OTP / push | sendOtp; sendSms; sendPush; receiveDeliveryReceipt | Replaceable delivery gateway; retries/receipts tracked; minimum necessary message content; no diagnosis/clinical narrative in ordinary SMS. |
| PACS / DICOM | publishImagingOrder; getStudyStatus; getStudyReference; publishReportReference where supported | PACS remains image authority. HMS stores study identifiers/references, status and report linkage, not imaging binaries. Exact DICOM/worklist profile TBD. |
| LIS / lab devices | publishLabOrder; receiveSpecimenStatus; receiveLabResult; reconcileLabOrder | Only where facility has a supported external LIS/device. Vendor/site-specific schemas; manual HMS worklist remains supported. |
| RIS / imaging devices | publishImagingOrder; receiveImagingStatus; receiveReportReference | Only where facility has deployed RIS/device interfaces. Vendor/site-specific schema and workflow mapping TBD. |
| Attendance device / optional biometric SDK | submitAttendanceEvent; getDeviceHealth; reconcileAttendanceEvent | Architecture v1.5 permits provider interfaces for biometric or other attendance devices and does not require physical kiosks for initial delivery. Exact device protocol, biometric handling and any stored reference/template design are TBD; do not assume a device workflow or store biometric content without an approved contract. |

## 8.1 Standard provider result [PROPOSED]

type ProviderOutcome =
  | "SUCCESS" | "PENDING" | "REJECTED" | "TIMEOUT"
  | "UNAVAILABLE" | "MALFORMED_RESPONSE" | "DUPLICATE";

type ProviderResult<T> = {
  providerCode: string;
  providerEnvironment: "SIMULATED" | "SANDBOX" | "OFFICIAL_PRODUCTION";
  providerContractVersion: string;
  providerRequestId: string | null;
  outcome: ProviderOutcome;
  receivedAt: string;
  data?: T;                 // typed, provider-independent domain result
  safeErrorCode?: string;
  retryable: boolean;
};

// Do not expose raw provider response as a domain DTO.
// Store only approved references/hashes/minimum payload needed to reconcile.

## 8.2 Provider adapter requirements

Adapters are replaceable: domain modules depend on an internal provider interface, never directly on a vendor SDK or endpoint.

Provider configuration is environment-specific and secret references point to a secret manager; credentials are not stored in code, database plaintext, test fixtures or logs.

Development/test uses realistic simulated providers that support success, pending, rejection, timeout, outage, malformed response, duplicate callback and retry outcomes.

The system internally labels simulated transactions as `SIMULATED`; it must never state that a simulated identity was officially NADRA-verified or a simulated claim was officially approved/settled.

Official production activation requires official endpoints/schemas/authentication, credentials, rate limits, error codes, SLA/support contact, data-sharing/legal/security approval, partner test access and signed conformance results.

Record provider code/version, request reference, correlationId, outcome and reconciliation state without retaining unnecessary sensitive payloads.

## 8.3 Provider-specific unresolved contracts

| **Provider** | **Information required before production connection** |
| --- | --- |
| NADRA / identity | Official endpoint and request/response schema; normalized identity input rules; authentication and signing; error/status catalogue; timeouts/rate limits; service SLA; verification evidence and reconciliation rules. |
| Sehat Card Plus | Eligibility/preauthorization/claim/status/webhook schemas; payer authentication; idempotency header/semantics; benefit/coverage rules; settlement/rejection codes; callback signature; reconciliation rules; conformance test environment. |
| SMS/OTP | Provider method, sender identity, OTP expiry/attempt controls, delivery status/callback signature, throughput/rate limits, template and privacy approvals. |
| PACS/DICOM | Supported DICOM services/profiles, study UID and accession mapping, worklist protocol, authentication/network boundary, report-reference exchange, retry/reconciliation. |
| LIS/RIS | Site inventory, vendor/version, available interface, order/result/status payloads, patient/order matching, idempotency/correlation, failure and manual fallback. |
| FHIR R4 | Approved resource profiles, terminology bindings, identifier systems, extension rules, export security, consent/privacy filters and partner conformance. Architecture v1.5 specifies outbound FHIR as initial direction; inbound requires future approval. |

# 9. Webhook Receiver Contract

External callbacks enter through authenticated webhook receivers under app/api. The receiver is a narrow perimeter adapter: it verifies the message, records the receipt and schedules asynchronous processing. It does not perform the full business workflow inline.

Verify provider identity and cryptographic signature according to the partner’s contract. Reject unsigned or invalidly signed callbacks.

Validate timestamp/replay window and provider event ID. Persist a unique providerCode + providerEventId (WebhookReceipt) to deduplicate callbacks.

Validate the partner-specific envelope against the provider contract version and map it to a typed internal event/command; do not trust provider fields as internal actor identity or hospital scope.

Persist the callback receipt and processing request durably before returning an acknowledgement. Acknowledgement HTTP code/body is provider-specific and remains TBD until official contract is received.

Return quickly after verification/persistence/enqueue. Long-running business logic, claims adjudication processing and reconciliation run in workers.

Duplicate callback: return the provider-compatible acknowledgement and do not apply the business effect again. Malformed, rejected, signature-failed and replayed callbacks are recorded safely and observable.

Provider callback processing runs with a service principal, but still invokes the same domain command service, tenant context, policy checks, audit and idempotency logic.

**ROUTE NOTE  **Specific callback paths and request/response body schemas must be derived from each official partner specification. The architecture v1.3 examples `/api/payer/webhook` are not treated as final partner requirements unless adopted by v1.5/partner contract.

# 10. Cross-Module Workflow Contracts

| **Workflow** | **Command/query sequence** | **Consistency / audit** | **Failure behaviour** |
| --- | --- | --- | --- |
| Patient registration + identity | Registration module receives registration input; identity service resolves existing patient by protected CNIC/B-Form lookup hash or creates `Patient.patientId`; provider verification may be pending. | Patient identity creation and lookup are audited. Emergency exception is separately flagged. Raw CNIC/B-Form is never exposed in logs or event payloads. | Identity provider outage must not block emergency treatment; provisional/pending identity is reconciled later. |
| Emergency arrival | ER creates EmergencyCase/Encounter immediately; triage and treatment start. Reception registers in parallel or after stabilization; identity reconciliation links to patientId. | Clinical priority and arrival are server-recorded; identity state is explicit; no standard registration wait before emergency care. | ER workflow continues when identity service/registration UI is degraded. |
| OPD selection and queue | Patient/reception uses enabled department, eligible doctor list, schedule/capacity and patient preference. OPD booking and QueueTicket are committed through approved commands. | Server validates duty schedule, same-day capacity, fairness allocation and selected doctor availability; queue ticket/token generated durably. | Unavailable doctor/capacity returns typed conflict and alternatives; it does not silently book. |
| Emergency interrupts OPD | ER/emergency command signals configured queue-interruption policy; affected queue/doctor status and patient wait estimates update. | Reassessment interval 15–20 minutes is the approved starting policy from project discussions; operational policy values remain configurable and clinically governed. | OPD paused/resequenced only within approved policy; patients get revised status/notifications. |
| Diagnostic ordering | Clinician command creates LaboratoryOrder or ImagingOrder and routes to department worklist. Direct access only for configured, approved test/procedure. | Order stores encounterId, patientId, ordering actor/source, priority and current status; queue ticket where flow requires. | No direct access unless catalog says allowed with valid approval reference; LIS/RIS downfalls use configured manual HMS worklist. |
| Admission and bed allocation | Clinician requests/approves admission; bed allocation selects a compatible available bed; admission and bed assignment commit atomically. | Admission, BedAssignment, Bed operational status and Encounter transition are transactionally consistent. | No partial admission or double booking; on conflict, return available alternatives. |
| OT scheduling | Surgical request is assessed and positioned by approved clinical urgency/waiting-time policy; schedule reserves surgeon, theatre, anaesthesia, equipment, PACU/recovery and required bed class. | All reservations in one reservationGroup; schedule version and approval/change reasons retained. | Conflicting resource returns capacity conflict; no partial booking. Cancelled slot can be offered to next eligible list candidate through auditable action. |
| Pharmacy dispensing | Pharmacist validates prescription, patient and available batch stock; dispense transaction updates Dispense, DispenseLine and StockLedger. | All inventory changes are append-only ledger movements; unique idempotency prevents duplicate dispensing. | If pharmacy stock is unavailable, return safe availability/reorder alternatives without pretending dispense succeeded. |
| Billing/payment/receipt | Billable actions post ledger entries; invoice uses effective FeeScheduleVersion; payment confirmation posts transaction and receipt eligibility. | Price/description snapshots remain immutable after fee changes; finance approvals use maker-checker. | Payer round-trip must not block clinical discharge; pending/review state remains explicit. |
| Payer claim | Discharge/claim event inserts OutboxEvent in same transaction; worker submits claim using provider idempotency; callback/status sweep reconciles. | Claim status tracked separately from admission/clinical discharge; no duplicate claim on retry. | Provider outage leaves a durable pending/reconciliation item; care and discharge continue. |
| Maintenance resource lock | Any authorized staff reports fault; assigned division works ticket; resource receives maintenance hold; independent verification governs release. | MaintenanceTicket, assignment, worklog and verification are auditable; `maintenanceHold` separate from operationalStatus. | Ticket close alone does not make a bed/theatre/machine available. |
| Hospital onboarding | Registry creates hospital; enables actual departments/resources/staff/schedules; each module’s tests/UAT are completed; authorized approval activates facility. | Hospital configuration version, go-live checks and approval evidence are persisted. | New hospital is configuration, not code fork; activation blocked until readiness gates pass. |

# 11. Repository Contract, Module Layout and Ownership Rules

app/
  [hospitalSlug]/                 # hospital workspace / role-scoped UI
    .../actions.ts                # Server Actions; thin adapters only
  command/                        # provincial command centre
  api/                            # external webhooks only

domain/                           # server-only domain command/query services
  identity/
    commands/ queries/ contracts/
  patient/ encounters/ er/ opd/ queue/
  laboratory/ radiology/ ipd/ ot/
  pharmacy/ hr/ works/ it/ finance/
  complaints/ integration/ audit/

lib/
  auth.ts tenancy.ts validation.ts
  authorization.ts audit.ts idempotency.ts outbox.ts

contracts/                        # shared stable inputs, outputs, events, enums
  commands/ queries/ events/ providers/ errors/
providers/                        # external provider adapters only
workers/                          # outbox, scheduled jobs
prisma/
  schema.prisma migrations/

## 11.1 Module ownership rules

One named module owner defines each domain entity, command, query and event. The owner publishes a typed contract for consumers.

Other modules invoke the owner’s domain service or consume its event. They must not write another module’s tables or duplicate its business rules.

A cross-domain transaction is coordinated by an explicitly named application/domain orchestration service with documented transaction owner, locks, event, failure and rollback semantics.

The shared `contracts/` package is the only source for cross-module DTOs, event payloads, error codes and enum/code constants.

Avoid cycles: define directional dependencies. If A requires B and B requires A, redesign the boundary or introduce an application-level orchestrator; do not hide the cycle inside shared utils.

Server Actions are thin adapters. They authenticate, parse input, derive trusted context, call a command/query, map ActionResult and revalidate affected routes. No business rules in UI handlers.

Workers and webhooks call the same commands as Server Actions; service principals have explicit permissions and tenant/global scope.

## 11.2 Pull request change rules

Any contract change requires a PR updating the source contract, module ownership matrix, example, tests and compatibility/version note.

If a database field changes, include reviewed migration, ERD/data dictionary update and generated Prisma/type compile.

No two parallel branches independently create or rename the same shared DTO, entity, enum, event or permission identifier.

Contract consumers must be updated or proven backward-compatible before publisher rollout.

Generated client and types must be regenerated after schema/contract merge; never manually edit generated output.

AI-generated code is proposal only; human review and CI are mandatory, especially for clinical, tenancy, identity, finance and external-provider paths.

# 12. Contract and Integration Testing Requirements

| **Test layer** | **Must verify** | **Evidence / gate** |
| --- | --- | --- |
| Schema/type validation | All command/query DTOs and event payloads validate; unknown enum values rejected; canonical naming enforced. | Strict TypeScript build; contract schema validation; generated types compile. |
| Unit tests | Domain rules, state transitions, error mapping, idempotency key handling, policy/config gates. | Each command’s positive and negative cases. |
| Module contract tests | Publisher output conforms to shared DTO/event schema; consumer handles missing optional/additive fields. | Versioned fixture replay across modules. |
| Tenant isolation | Hospital A cannot read/write Hospital B data; browser hospitalId spoof is rejected; cross-hospital clinical projection is read-only and purpose-checked. | Automated negative tests on every tenant query/command and RLS/tenant guard. |
| RBAC/privacy | Role, permission, scope, deployment, qualification and care relationship enforced server-side. | Roles Matrix v0.1 grant/deny cases, including DC/monitor/admin restrictions. |
| Concurrency | Queue token uniqueness, bed uniqueness, OT reservation conflict, stock balance and optimistic version conflict. | Parallel request tests; no duplicate token, bed, slot, dispense or payment. |
| Outbox/worker | Business record and outbox atomic; duplicate event delivery no duplicate effect; retries/dead-letter/reconciliation work. | Crash-after-commit; replay duplicate; transient/permanent error fixtures. |
| Webhook security | Invalid signature, stale timestamp, replay and duplicate provider event rejected or safely deduplicated. | Provider-specific contract fixtures; processing not executed inline. |
| Provider failure injection | Success, pending, rejection, timeout, outage and malformed responses. | Simulated provider suites; clinical journey remains usable during provider outage. |
| End-to-end workflow | Registration, emergency, OPD, diagnostics, IPD, OT, pharmacy, finance, complaints, HR and maintenance flows. | SRS traceable acceptance and hospital UAT scenarios. |
| Module degradation | One module can display maintenance/error page while unrelated healthy modules remain usable where dependencies allow. | Module outage E2E scenario and static page check. |
| Migration & CI | From-empty and upgrade migration, generated client, lint, tests and release build. | CI pipeline passes before merge; approved deployment migration only. |

## 12.1 Required CI checks

Formatting and lint; strict TypeScript compile.

Prisma format, validate and generate; migration-from-empty and migration-upgrade tests.

Shared command/query/event schema validation and backwards-compatibility checks.

Unit, module contract, integration, tenant isolation, authorization and negative tests.

Idempotency/concurrency tests for queues, beds, OT resources, payments, stock and external callbacks.

Secret scan, dependency/security checks, no real patient/CNIC/B-Form/production data in fixtures.

Build and deployable-unit smoke tests for web, worker-outbox, worker-jobs and migrate.

# 13. SRS Traceability and Acceptance Coverage

| **SRS requirement IDs** | **Area** | **Contract coverage** |
| --- | --- | --- |
| ORG-001..008 | Organization, hospital registry and configuration | Hospital registry/onboarding commands, scope, config version, activation gate. |
| IAM-001..012 | Authentication, role/scope and authorization | Command context, role service, account/session, privileged role assignment and deny tests. |
| PAT-001..018 | Patient identity and registration | Patient registration, identity verification, emergency exception, guardian, duplicate/reconciliation and patient portal. |
| ENC-001..005 | Encounter lifecycle | Open encounter, care team, disposition and longitudinal history. |
| ER-001..006 | Emergency workflow | Emergency arrival, triage, provisional identity, immediate treatment and handover. |
| OPD-001..010 / QUE-001..012 | OPD appointments, doctor allocation and queues | Doctor eligibility/capacity, appointment, durable token allocation, interruption, priority and queue state. |
| LAB-001..015 / RAD-001..011 | Diagnostics | Order, worklist, specimen/study, result verification, release, critical alert and PACS/LIS/RIS adapters. |
| IPD-001..012 / OT-001..013 | Admission, beds and OT | Admission, bed assignment, transfer, waiting list, resource reservation, scheduling version and recovery capacity. |
| PHR-001..009 / CSSD-001 / STR-001 | Pharmacy, stock, CSSD and stores | Medication order/dispense, stock ledger, supply/receipt and sterilization cycle/pack. |
| HR-001..009 | HR and roster | Leave, attendance, roster generation, review/approval/publication, fairness and transfer. |
| MNT-001..007 / IT-001..003 | Maintenance and IT support | Fault report, assignment, repair verification, resource hold, helpdesk and module health. |
| FIN-001..015 | Fees, billing, payment and payer | Fee version, ledger/invoice, payment/receipt, refund/adjustment, cashier reconciliation and payer claim. |
| CMP-001..008 | Complaints, corrections and compliance | Complaint lifecycle, correction request, record amendment and investigation. |
| INT-001..010 | Provider interfaces and durable processing | Adapters, simulation, outbox, retries, webhooks, reconciliation and notification privacy. |
| BR-001..020 | Business rules | Command-layer invariants, transition guards, capacity checks, approval and workflow consistency. |
| REP-001..009 / AUD-001..011 | Reports, access audit and module health | Scoped reports, exports, sensitive access audit, security alerts, degraded/maintenance page behaviour. |

**TRACEABILITY  **Range notation means all individual requirements in that range. The test plan must map each individual SRS requirement to at least one command/query, workflow, validation rule or end-to-end test; this summary table is not a substitute for the detailed requirements-to-test spreadsheet.

# 14. TBD Register and Required Approvals

| **ID** | **Decision required** | **Owner** | **Gate** |
| --- | --- | --- | --- |
| API-TBD-01 | Approve internal command/query/event names and payload schemas proposed in this document. | Technical Lead + Product Owner | Before contracts package/schema freeze. |
| API-TBD-02 | Confirm final TypeScript schema library/validation convention and package manager/repository path for shared contracts. | Backend Lead | At repository foundation. |
| API-TBD-03 | Official NADRA/CNIC/B-Form endpoints, request/response, authentication, error codes, SLA and reconciliation rules. | Government identity counterpart | Before official identity integration. |
| API-TBD-04 | Sehat Card Plus payer payloads, auth, idempotency semantics, callback signature, adjudication codes and certification. | Payer/government counterpart | Before official payer integration. |
| API-TBD-05 | SMS/OTP/push provider, template approvals, message limits, expiry/attempt rules and delivery receipt schema. | Notification provider / programme owner | Before live patient notification. |
| API-TBD-06 | PACS/DICOM profiles, study UID/accession mapping, worklist method and security/network boundary. | Pilot hospital / PACS vendor | Before live imaging integration. |
| API-TBD-07 | LIS/RIS vendor inventory and site-specific payloads, message delivery and manual fallback mapping. | Hospital lab/radiology leads and vendors | During each pilot site onboarding. |
| API-TBD-08 | FHIR R4 profiles, identifier systems, terminology bindings and permitted outbound data scope. | Interoperability / clinical data authority | Before interoperability export. |
| API-TBD-09 | Provider-specific timeout/retry/backoff limits, callback acknowledgment format, rate limits and error mapping. | Provider owners + Integration Lead | Before contract conformance. |
| API-TBD-10 | Exact cross-module transaction orchestrators and which module owns each multi-domain commit. | Architecture Board / module owners | Before dependent module code. |
| API-TBD-11 | Exact public API exposure (if any) for future third-party consumers; first-party internal REST API remains out of scope under current architecture. | Architecture Board / Government IT | Only before a new approved use case. |
| API-TBD-12 | Hospital timezone, date/calendar conventions and facility-specific service-day cutover. | Hospital onboarding owner | Before scheduling/queue implementation. |
| API-TBD-13 | Approved event retention/replay window, dead-letter retention and outbox worker throughput. | Platform Operations / Data Governance | Before production capacity design. |
| API-TBD-14 | Provider contract ownership and how official schema revisions are approved and released. | Integration Lead / programme governance | Before production integration. |

## 14.1 Review and approval checklist

| **Approval item** | **Approver** |
| --- | --- |
| Architecture topology and API boundary approved | Solution Architect / Technical Lead |
| Shared command/query/result/error contracts approved | Backend Lead / Frontend Lead |
| Domain ownership and dependencies approved | All Module Owners |
| Database field/model identifiers match the ERD dictionary | Database Architect |
| Authorization context matches Roles & Permissions Matrix | Security Lead / Product Owner |
| Internal event names and version policy approved | Integration Lead / Module Owners |
| External partner contracts correctly marked TBD pending official specifications | Integration Lead / Government counterparts |
| Cross-module transaction and failure semantics reviewed | Database Architect / QA / Clinical Lead |
| SRS traceability and contract tests accepted | QA Lead / Product Owner |
| Repository layout and PR/CI conventions agreed | Technical Lead / DevOps |

**IMPLEMENTATION GATE  **After owner review, create the machine-readable contracts package and initial domain command/query interfaces. Do not start parallel module feature work with separately invented DTOs. Official provider wiring remains blocked until provider TBDs and activation requirements are satisfied.

# Appendix A. Source References

| **Source document** | **Sections used** |
| --- | --- |
| Architecture v1.5 | §2.3 Server-first paradigm; §2.4 repository/deployable units; §2.5 multi-tenant topology; §2.6 technology baseline; §3 solution architecture and web interfaces; §4–§7 patient, clinical, support, HR and finance workflows; §14 external integration and durable processing; §15 dashboards and access; Appendix A ADRs. |
| SRS v0.1 | §6 External Interface Requirements (user interfaces, external services and internal interfaces); §7 Data Requirements; requirement groups ORG, IAM, PAT, ENC, ER, OPD, QUE, LAB, RAD, IPD, OT, PHR, CSSD, HR, MNT, IT, FIN, CMP, INT, BR, STR, REP and AUD; §8 failure/security/non-functional requirements. |
| Database ERD & Data Dictionary v0.1 | §2 canonical naming/type standards; §5–§11 domain entities; §12 relationships/constraints; §13 state/transaction invariants; §14.1–§14.4 shared project source, command envelope and developer rules; Appendix C module ownership. |
| Roles & Permissions Matrix v0.1 | §1 authorization model; §2 scope and canonical fields; §3 role catalogue; §7 module permission matrix; §8 patient privacy; §9 permission code catalogue; §10 restricted operations; §11 enforcement; Appendix B developer/AI contract. |

# Appendix B. Developer / AI Agent Handoff Instructions

Read all four controlling project documents before implementing a module: Architecture v1.5, SRS v0.1, Database ERD/Data Dictionary v0.1 and Roles & Permissions Matrix v0.1. Also read this contract and the assigned module specification.

Implement only the named module scope. Use exact model/field/role/permission/event names from the shared contracts; do not create aliases or duplicate DTOs.

If a required request field, event, relationship or permission is missing, raise a contract-change request and wait for the agreed shared definition; do not guess or store it as arbitrary JSON.

Call the owner module’s published command/query service. Do not bypass authorization, tenancy, transaction, audit, outbox, idempotency or business-state checks.

For every command add valid, invalid, forbidden, cross-tenant, duplicate, stale-version, provider-failure and concurrency tests as applicable.

Update this document and the shared machine-readable schema in the same reviewed pull request whenever a contract changes.

Never use real patient data, CNIC/B-Form, production credentials, secrets or identifiable logs in development fixtures or consumer AI prompts.

**NEXT BUILD ACTION  **Have the technical lead approve the [PROPOSED] operations and DTOs, then create `contracts/` schemas and shared domain interfaces in the repository. Once this common foundation compiles, parallel module implementation can begin against one contract.

KP-HMS-API-001  |  v0.1  |  10 November 2026  |  Page