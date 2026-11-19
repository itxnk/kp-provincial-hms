**KP PROVINCIAL HOSPITAL MANAGEMENT SYSTEM  |  ENGINEERING BASELINE**

**KP PROVINCIAL HMS**

**AUTHORITATIVE**
**PRISMA SCHEMA**

**E2 ENGINEERING DELIVERABLE  |  v0.1**

145 logical models  •  1,809 scalar fields  •  649 relationships

| **DOCUMENT STATUS — REVIEW CANDIDATE** Generated from the Master Database ERD & Data Dictionary v0.1 and reconciled with the SRS, role/permission baseline, API contracts, module specifications, configuration catalogue, E7, E8, E9 and E11. Static inventory checks pass. Prisma CLI validation, client generation, database migration tests and formal owner approval have NOT been completed. Do not apply to production. |
| --- |

Document ID: KP-HMS-PRISMA-001
Date: 12 November 2026
Prepared for: Data Architect, Technical Lead, Product Owner, Security Lead and QA Lead

**CONTROLLED PROJECT WORKING DOCUMENT**

# Document Control

| **Control** | **Value** |
| --- | --- |
| Document ID | KP-HMS-PRISMA-001 |
| Version / date | v0.1 / 12 November 2026 |
| Deliverable | Architecture v1.5 Appendix E — E2 Authoritative Prisma Schema |
| Status | Generated candidate for technical and data-architecture review; not implementation-approved |
| Controlling data source | KP Provincial HMS Master Database ERD & Data Dictionary v0.1 (KP-HMS-DB-001; 10 Nov 2026) |
| Platform target | Prisma ORM v7 + PostgreSQL; centralized modular monolith |
| Physical database model | One PostgreSQL database/schema for all hospitals; tenant ownership is enforced with hospitalId |
| Companion artefacts | schema.prisma; prisma.config.ts; PostgreSQL constraints/foreign-key migration; package README |
| Validation status | Static structural checks passed; Prisma CLI and live database checks not run |
| Approvers | Data Architect, Technical Lead, Product Owner; Security/Clinical/Finance/Legal owners for domain-specific decisions |

## Revision History

| **Version** | **Date** | **Change** | **Approval** |
| --- | --- | --- | --- |
| 0.1 | 12 Nov 2026 | Initial generated Prisma candidate, physical FK/constraint migration design and review notes | Pending |

# Executive Summary

This E2 package converts the approved logical data dictionary baseline into a proposed Prisma ORM representation and a companion PostgreSQL migration strategy. It preserves all 145 source logical models, their 1,809 scalar fields, the 649 source-declared relationships, canonical field names, native PostgreSQL scalar types, and tenant/global scope classifications.

The Prisma schema is intentionally a candidate rather than a signed executable baseline. The source ERD requires tenant-to-tenant composite foreign keys that include hospitalId on both sides. To keep each Prisma relation scalar unambiguous and nullable relations compatible, this package uses Prisma ORM v7 relationMode = "prisma" and installs the actual database foreign keys, including tenant-qualified composite keys, in an explicit SQL migration. This is a proposed engineering strategy and requires architecture approval.

| **Inventory / build item** | **Current count / status** |
| --- | --- |
| Logical models | 145 |
| Scalar columns / fields | 1,809 |
| Declared FK relationships | 649 |
| Tenant models | 110 |
| Global models | 28 |
| Global/hybrid models | 7 |
| Physical PostgreSQL FK constraints in companion SQL | 649 (152 composite tenant-qualified; 497 single-column global/other references) |
| Supplemental partial unique indexes | 3 |
| Exclusion constraints | 9 |
| CHECK constraints | 6 |
| Append-only triggers | 10 |
| Prisma CLI validate / format / generate | Not run — CLI unavailable in this environment |
| Migration from empty DB / upgrade test | Not run |
| Formal approval | Pending |

| **DO NOT CONFUSE DOCUMENT STATUS WITH IMPLEMENTATION STATUS** A generated schema file and an SQL patch do not mean the database has been migrated, a generated Prisma Client has compiled, a tenant-isolation test has passed, or any clinical workflow is ready for live use. |
| --- |

# Contents

1. Purpose, scope and source precedence

2. Architecture and data principles preserved

3. Prisma ORM v7 implementation layout

4. Tenant-safe relationship strategy and its trade-offs

5. Logical model inventory and coverage

6. Physical constraints and migration responsibilities

7. Canonical naming, types and identifier rules

8. Open decisions and schema TBDs

9. E10 synthetic-data dependency

10. Validation results and acceptance checklist

11. Implementation sequence and approval gates

12. Risks, limitations and prohibited shortcuts

Appendix A. Model inventory by domain

Appendix B. DB-TBD register

Appendix C. Constraint coverage summary

Appendix D. Source and technical references

Appendix E. Formal review and sign-off

# 1. Purpose, Scope and Source Precedence

E2 is the authoritative executable data-model deliverable required by Appendix E of Architecture v1.5. Its purpose is to convert the logical ERD and field dictionary into the canonical Prisma model contract, while keeping PostgreSQL-specific integrity controls in versioned migrations. It is not a user-interface, workflow or integration redesign.

## 1.1 Included

All 145 entities/models found in the source dictionary, with the source model name and primary key retained.

Scalar types mapped to Prisma types with PostgreSQL native annotations (UUID, TIMESTAMPTZ, DATE, TIME, JSONB, BYTEA, NUMERIC, VARCHAR, CHAR, TEXT, integer types).

All 649 relation pairs represented in Prisma Client, and all 649 physical foreign keys specified in the SQL migration.

Tenant composite FK constraints, target-side composite unique keys, and supporting indexes.

Partial unique indexes, exclusion constraints, field checks and append-only triggers where the source data dictionary states structural invariants.

Prisma v7 schema/config layout, environment handling, migration workflow, static QA report and approval gates.

## 1.2 Not included or not claimed

No generated Prisma Client, TypeScript compilation, actual database migration, migration-upgrade or restore test is claimed.

No RLS policy is shipped: tenant context propagation, connection-pool safety and privileged bypass policy need a separately approved design.

No official government/vendor provider schema, credential, endpoint or conformance result is invented.

No clinical terminology catalogue, triage protocol, formulary, fee value, retention period or site-specific value is fabricated.

No E10 seed package is bundled because its files were not available in the current Library view for independent verification.

## 1.3 Source precedence

| **Source document** | **Role in E2** | **Treatment** |
| --- | --- | --- |
| Final Architecture v1.5 | Controlling topology, tenancy, boundaries, ADRs and E1–E11 exit gates | Must not be contradicted |
| Master Database ERD & Data Dictionary v0.1 | Canonical model names, fields, types, relationships, scopes, invariants, seed and TBD rules | Primary schema source |
| SRS v0.1 | 252 numbered requirements and testable rules | Used for downstream data/acceptance impact |
| Roles & Permissions Matrix v0.1 | Role/scope/action, patient privacy and cross-hospital restrictions | Controls authorization semantics; not encoded as DB-only logic |
| API & Module Contracts v0.1 | Command/query/event and external provider contracts | Proposed internal names; official provider schemas remain TBD |
| Master Module Specifications v0.1 | 19 module boundaries, entity ownership, dependencies and transactions | Controls data ownership and write paths |
| Configuration Catalogue v0.1 | 41 configurable service capabilities | Configuration stored as data; no separate codebase per capability |
| E7 Infrastructure & Deployment Design v0.1 | PostgreSQL hosting, HA/DR, secrets, backup, CI and monitoring | Controls migration/ops acceptance |
| E8 Testing & Traceability Plan v0.1 | 252 SRS trace mappings and planned test suites | Validation requirements; not executed results |
| E9 Pilot Site Baseline v0.1 | Pilot site data and onboarding evidence template | Site facts remain pending until selection/survey |
| E11 Delivery Backlog v0.1 | Stories, dependencies and implementation ordering | Sequences E2 before feature modules |

# 2. Architecture and Data Principles Preserved

| **Principle** | **Schema/migration expression** |
| --- | --- |
| One provincial system / one DB | One PostgreSQL provider and one logical schema; no database-per-hospital or database-per-module. |
| Modular monolith | 19 modules are software ownership boundaries, not 19 independently deployed services. |
| Tenant ownership | 110 tenant models carry hospitalId NOT NULL. Tenant-to-tenant database FKs include hospitalId on both the child and parent keys. |
| Global records | 28 global models are province-wide and do not acquire hospitalId unless source classifies as hybrid. |
| Hybrid records | 7 global/hybrid models may carry nullable hospitalId where global and hospital-context events coexist. |
| Patient identity | Patient.patientId is the permanent UUID PK. CNIC/B-Form is encrypted identity data in PatientIdentity, with keyed HMAC lookup hash; never a PK/FK or login secret. |
| Canonical staff identity | GlobalUser.userId is the user key; StaffDeployment.staffDeploymentId is the hospital deployment key. |
| PostgreSQL is authoritative | Identity, encounter, queue, bed, inventory, finance, audit and workflow state are persisted in PostgreSQL. |
| Redis is rebuildable | Redis is cache/pub-sub/real-time acceleration, never authoritative for patient, queue, stock, payment or audit records. |
| No private module schema | Each entity/write path has one owner; other modules use published commands, queries and events. |
| External integrations | Simulated adapters can support testing; official providers are only enabled after approved schemas, credentials, legal approval and conformance. |

## 2.1 Canonical identifier rules

Patient.patientId is the primary identifier. PatientIdentity.identityLookupHash is province-wide unique and derived by keyed HMAC(identityType + normalizedIdentityNumber). identityNumberEncrypted is encrypted at the service layer.

GlobalUser.userId, StaffDeployment.staffDeploymentId, hospitalId and encounterId must be used exactly as named.

No aliases such as patientID, hospitalID, visitId, tokenId, doctorDeploymentId or module-local duplicate DTOs.

Browser-supplied hospitalId is never trusted. The server derives tenant context from authenticated assignment and hospital route.

All timestamps are UTC TIMESTAMPTZ. Render in the configured hospital timezone; calendar-only fields use DATE and time-of-day fields use TIME.

# 3. Prisma ORM v7 Implementation Layout

The candidate uses the Prisma ORM v7 `prisma-client` generator with an explicit output directory. In Prisma v7, the generator output is required. Connection URLs are configured in prisma.config.ts rather than the datasource block in schema.prisma. The supplied config keeps credentials in environment variables and does not embed any secret.

| generator client {   provider = "prisma-client"   output   = "../src/generated/prisma" }  datasource db {   provider     = "postgresql"   relationMode = "prisma" } |
| --- |

| // prisma.config.ts (project root) import "dotenv/config"; import { defineConfig, env } from "prisma/config";  export default defineConfig({   schema: "prisma/schema.prisma",   migrations: { path: "prisma/migrations" },   datasource: { url: env("DATABASE_URL") }, }); |
| --- |

| **Package / runtime component** | **Proposed use** |
| --- | --- |
| prisma | Prisma CLI for format, validate, generate and migration operations. |
| @prisma/client | Client runtime dependency. |
| @prisma/adapter-pg + pg | PostgreSQL driver adapter and pg driver required by the Prisma v7 runtime setup. |
| dotenv | Loads DATABASE_URL for CLI config in local development. |
| PostgreSQL | Authoritative relational database. Exact server version and managed service remain environment approval items. |

## 3.1 Recommended repository layout

| project-root/   prisma.config.ts   .env.example   prisma/     schema.prisma     migrations/       <generated_initial_schema>/migration.sql       <reviewed_e2_constraints>/migration.sql   src/     generated/prisma/       # generated; do not commit by hand-editing   package.json |
| --- |

| **OUTPUT PATH** The generator output is relative to prisma/schema.prisma. With the supplied layout, `../src/generated/prisma` resolves to `src/generated/prisma`. Do not move the schema without rechecking the configured output. |
| --- |

## 3.2 Runtime adapter note

Prisma ORM v7 uses a driver adapter for PostgreSQL. The project bootstrap should create one PrismaClient instance with the PostgreSQL adapter, manage its lifecycle with the app runtime, and avoid opening a new connection pool per request. Exact pool limits are set after E7 workload sizing and operations review.

| // Illustrative runtime bootstrap; wire into the application singleton. import { PrismaClient } from "../generated/prisma/client"; import { PrismaPg } from "@prisma/adapter-pg";  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! }); export const prisma = new PrismaClient({ adapter }); |
| --- |

# 4. Tenant-Safe Relationship Strategy and Trade-offs

The source dictionary has TEN-002: a tenant child row referencing a tenant parent must include hospitalId in the physical relationship. A simple foreign key from child.someId to parent.someId is not sufficient even if the UUID is globally unique; the database must also prove both rows belong to the same hospital.

The Prisma candidate represents each navigational relation using its single domain FK scalar (for example encounterId references Encounter.encounterId). The datasource sets relationMode = "prisma" so Prisma Migrate does not auto-create a weaker single-column FK. The companion PostgreSQL migration creates the actual database constraint: (hospitalId, encounterId) REFERENCES Encounter(hospitalId, encounterId). This avoids reusing the same hospitalId scalar in dozens of relation attributes and avoids mixed optionality for nullable FK columns.

## 4.1 Why this needs architecture approval

| **Area** | **Decision / consequence** |
| --- | --- |
| Prisma representation | Each Prisma @relation uses one FK scalar and references the target primary/unique field; relation fields remain available for typed navigation. |
| Prisma relation mode | relationMode = "prisma" prevents Prisma Migrate from creating its default single-column database FKs. |
| Database integrity | The companion SQL migration installs all 649 physical FKs; 152 are tenant-qualified composite FKs. PostgreSQL is the authoritative enforcement point, including for raw SQL, workers and webhook writes. |
| Prisma Client emulation | Prisma relationMode emulates some relation checks/actions in Prisma Client, adds query overhead and does not cover raw SQL. It does not emulate all create-time FK checks. Native SQL FKs remain mandatory. |
| Migration ownership | All physical FK changes must be delivered in reviewed SQL migrations. Do not switch relationMode to foreignKeys or use db push without architecture review. |
| Indexes | Because relationMode=prisma does not auto-create relation indexes, the schema includes explicit FK-scalar indexes and target-side unique tenant keys. |
| Approval gate | Data Architect + Technical Lead + Security Lead must approve the trade-off and the migration ownership model before schema freeze. |

| **ALTERNATIVE TO EVALUATE** The architecture/data team may instead choose a different relational mapping strategy if a validated Prisma version can safely represent the shared tenant discriminator in composite relations and maintain schema/migration drift control. This candidate does not claim that alternative has been validated. |
| --- |

## 4.2 Composite foreign key example

| -- Physical PostgreSQL constraint for tenant-owned encounters ALTER TABLE "ClinicalNote"   ADD CONSTRAINT "fk_clinicalnote_encounterid"   FOREIGN KEY ("hospitalId", "encounterId")   REFERENCES "Encounter" ("hospitalId", "encounterId")   ON DELETE RESTRICT ON UPDATE CASCADE; |
| --- |

All tenant models have a unique key on (hospitalId, primaryKey) so PostgreSQL can accept each target pair. PatientAllergy is global but its optional source encounter is tied to sourceHospitalId; its SQL FK uses (sourceHospitalId, sourceEncounterId) to Encounter(hospitalId, encounterId).

# 5. Canonical Names, Types and Model Scopes

| **Logical dictionary type** | **Prisma field representation** | **Notes** |
| --- | --- | --- |
| UUID | String @db.Uuid | PKs and FK scalars; UUID default on PK from source default rule. |
| TIMESTAMPTZ | DateTime @db.Timestamptz(6) | UTC instant; hospital timezone only at display boundary. |
| DATE | DateTime @db.Date | Calendar date only. |
| TIME | DateTime @db.Time(6) | Time of day; confirm service-day/timezone semantics during E9. |
| JSONB | Json @db.JsonB | Only for versioned/variable structured payloads; never use as shortcut for core relational fields. |
| BYTEA | Bytes @db.ByteA | Encrypted values, hashes and binary material as described by the source. |
| NUMERIC(p,s) | Decimal @db.Decimal(p, s) | Money and measured quantities; never FLOAT/REAL for financial values. |
| VARCHAR(n) | String @db.VarChar(n) | Canonical governed codes remain strings; source-approved values must be validated by shared contracts and/or SQL CHECK/code tables. |
| CHAR(n), TEXT | String @db.Char(n), String @db.Text | Only where the dictionary defines these logical types. |
| BOOLEAN, INT, BIGINT, SMALLINT | Boolean, Int, BigInt, Int @db.SmallInt | Preserve source precision/size. |

The candidate intentionally does not convert source VARCHAR status/code columns into PostgreSQL enum types. Values change under controlled governance and the data dictionary expresses them as strings/check catalogues. This avoids schema churn for routine value changes, but does not remove the need to validate codes consistently in the domain layer and database.

## 5.1 Scope summary

| **Scope** | **Models** | **Required treatment** |
| --- | --- | --- |
| TENANT | 110 | hospitalId UUID NOT NULL; explicit tenant relation rules; composite tenant FK for tenant-owned parents. |
| GLOBAL | 28 | Province-wide; no hospitalId unless the source specifically classifies the model otherwise. |
| GLOBAL/HYBRID | 7 | Global/system rows may carry nullable hospitalId for hospital context; tenant context must be scope-checked. |

# 6. Physical Constraints and Migration Responsibilities

Prisma schema language does not encode every database invariant in the source dictionary. The companion migration includes the structural PostgreSQL controls listed below. The migration must run after all model tables, primary keys, composite unique keys and indexes exist.

| **Control** | **Count** | **Purpose / implementation** |
| --- | --- | --- |
| Physical foreign keys | 649 | 497 standard references to global/ordinary parent keys; 152 tenant-qualified composite references. All use ON DELETE RESTRICT / ON UPDATE CASCADE in v0.1. |
| Partial unique indexes | 3 | One primary PatientIdentity per patient; one active BedAssignment per bed; one active BedAssignment per admission. |
| Exclusion constraints | 9 | Non-overlapping role assignment periods by scope; non-overlapping reservations for resource categories; non-overlapping approved/active fee periods. Uses btree_gist. |
| CHECK constraints | 6 | UserRoleAssignment scope shape; reservation time order and typed target; ClinicalAmendment target shape; RecordAmendment target shape; FeeScheduleVersion period order. |
| Append-only triggers | 10 | PatientMergeEvent, QueueEvent, StockLedger, AttendanceEvent, RepairWorkLog, ComplaintEvent, ClinicalAmendment, ReportAmendment, RecordAmendment and AuditEvent. |
| Indexes / unique keys | Schema-declared | Includes target-side (hospitalId, PK) keys and explicit relation-scalar indexes because relationMode=prisma does not auto-create them. |

## 6.1 Important application-level transaction invariants

QueueTicket creation + QueueCounter increment + idempotency result must be atomic and concurrency-safe.

Admission + BedAssignment + bed state + Encounter transition must be one transaction.

OT procedure and all required resource reservations must be committed as one reservation group; no partial reservation.

Dispense + DispenseLine + StockLedger movements must be atomic; StockLedger corrections are compensating rows.

Payment + PaymentTransaction + financial ledger + receipt eligibility must be atomic and maker-checker controlled when required.

Business state change + OutboxEvent must commit in one database transaction; enqueue-after-commit is prohibited.

Staff transfers must transactionally close/open dated StaffDeployment rows and update effective assignments.

Redis loss must not lose any authoritative clinical, token, bed, stock, finance, audit or workflow state.

## 6.2 Constraints deliberately left outside this v0.1 patch

Tenant Row-Level Security policies: require a reviewed transaction-scoped tenant context, connection-pool reset discipline and an emergency/platform bypass policy.

Hospital ACTIVE transition: enforced through the authorized domain command with HospitalGoLiveCheck evidence and approval; not a standalone status CHECK.

Outbox atomicity: implemented in transaction/service design and verified with crash-injection tests, not by a generic SQL trigger.

HousekeepingTask targetType=OTHER: source schema lacks a complete typed FK target for every possible reference. Resolve DB-TBD-21 before enforcing a full exactly-one-target database CHECK.

Full governed code CHECK catalogue: candidate uses VARCHAR/String; field-to-code-set mapping requires owner review, including local and policy-specific values.

# 7. Logical Model Inventory and Coverage

All source model names are preserved. Scope and domain names below are extracted from the logical model dictionary. The model list is not a claim that every module is ready to implement; it is the canonical logical inventory that downstream work must consume.

| **Domain** | **Count / scope** | **Models** |
| --- | --- | --- |
| Audit and security | 2 (HYBRID:2) | AuditEvent, SecurityAlert |
| Blood bank and transfusion | 5 (TENANT:5) | BloodDonor, BloodUnit, CrossmatchReservation, TransfusionEvent, TransfusionReaction |
| CSSD | 1 (TENANT:1) | SterilePack |
| Clinical access governance | 1 (GLOBAL:1) | BreakGlassAccess |
| Complaints and corrections | 5 (TENANT:5) | PatientComplaint, ComplaintAssignment, ComplaintEvent, RecordCorrectionRequest, RecordAmendment |
| Finance | 13 (GLOBAL:3, TENANT:10) | FeeSchedule, FeeScheduleVersion, FeeLine, BillingLedger, Invoice, InvoiceLine, PaymentTransaction, DigitalReceipt, RefundRequest, FinancialAdjustment, CashierShift, DailyReconciliation, PayerClaim |
| Global access | 7 (GLOBAL:7) | GlobalUser, Role, Permission, RolePermission, UserRoleAssignment, UserCredential, OneTimeCodeChallenge |
| Global identity | 4 (GLOBAL:4) | Patient, PatientIdentity, PatientGuardianLink, PatientMergeEvent |
| Global registry | 4 (GLOBAL:4) | District, Hospital, DepartmentTemplate, Specialty |
| HR and rostering | 8 (GLOBAL:1, TENANT:7) | Roster, ShiftAssignment, AttendanceEvent, LeaveRequest, TrainingRecord, CoverageDemand, FairnessLedger, StaffTransferOrder |
| Hospital configuration | 1 (TENANT:1) | HospitalDepartment |
| Hospital onboarding | 2 (TENANT:2) | HospitalGoLiveCheck, HospitalConfigurationVersion |
| IPD and beds | 6 (TENANT:6) | Ward, Bed, Admission, BedAssignment, WardTransfer, HousekeepingTask |
| Integration and reliability | 6 (GLOBAL:2, HYBRID:4) | IntegrationProviderConfig, OutboxEvent, WebhookReceipt, IntegrationAttempt, ReconciliationCase, Notification |
| Laboratory | 7 (TENANT:7) | LaboratoryTest, LaboratoryOrder, Specimen, LabWorklistItem, LabResult, ResultVerification, CriticalResultAlert |
| Longitudinal patient view | 1 (GLOBAL:1) | PatientClinicalSummary |
| Maintenance and IT | 6 (TENANT:6) | Asset, MaintenanceTicket, MaintenanceAssignment, RepairWorkLog, RepairVerification, ITSupportTicket |
| OPD and queues | 9 (TENANT:9) | QueueInterruptionPolicy, DoctorSchedule, DoctorCapacity, OPDAppointment, Queue, QueueCounter, QueueTicket, QueueEvent, QueueAllocationDecision |
| OT and surgery | 9 (GLOBAL:2, TENANT:7) | OtTheatre, OtSession, SurgicalRequest, SurgicalWaitingListEntry, OtProcedure, ResourceReservation, RecoverySlot, ScheduleVersion, ScheduleChange |
| Other hospital services | 6 (GLOBAL:1, TENANT:5) | TransportCrewAssignment, DietOrder, TransportRun, MortuaryCase, InfectionControlEvent, ImmunizationRecord |
| Patient care | 10 (GLOBAL:1, TENANT:9) | Encounter, EmergencyCase, ClinicalNote, Diagnosis, VitalObservation, Referral, DischargeSummary, ClinicalAmendment, PatientAllergy, EncounterCareTeamMember |
| Pharmacy and stores | 16 (GLOBAL:1, TENANT:15) | Medicine, FormularyItem, PharmacyLocation, PharmacyStockBatch, StockLedger, StockTransfer, MedicationOrder, MedicationOrderLine, Dispense, DispenseLine, Supplier, StoreIndent, StoreIndentLine, GoodsReceipt, GoodsReceiptLine, SterilizationLoad |
| Platform operations | 1 (HYBRID:1) | ModuleHealthStatus |
| Radiology | 9 (TENANT:9) | ImagingProcedureCatalog, ImagingResource, ImagingOrder, ImagingAppointment, ImagingStudy, RadiologyReport, ReportAmendment, CriticalImagingAlert, ImagingAvailability |
| Staff deployment | 2 (TENANT:2) | StaffSpecialtyQualification, StaffDeployment |
| Therapeutic services | 4 (TENANT:4) | DialysisSession, EndoscopySession, TherapyPlan, TherapySession |

# 8. Open Decisions and Schema TBDs

The data dictionary includes 21 open decisions. E2 carries the field shapes where possible but does not manufacture the authoritative policy value, code list or provider contract. These decisions must be assigned and closed before the affected module or live workflow is accepted.

| **ID** | **Open decision** | **Owner** | **Required gate** |
| --- | --- | --- | --- |
| DB-TBD-01 | Final terminology/code systems and local coding profile for diagnosis, procedures, medicines, laboratory analytes, units and imaging studies. | Clinical Informatics / Ministry or approved terminology steward | Before clinical schema freeze |
| DB-TBD-02 | CNIC/B-Form normalization rules, official verification request/response schema, matching/reconciliation authority and correction process. | Government identity counterpart + Privacy/Legal | Before official identity integration |
| DB-TBD-03 | Exact required fields for patient demographic/legal guardian and mandatory fields under applicable policy. | Patient administration + Legal/Governance | Before registration module acceptance |
| DB-TBD-04 | Detailed clinical note, diagnosis, vital, allergy and medication data profiles. | Clinical Informatics / specialty SMEs | Before relevant module build |
| DB-TBD-05 | Approved clinical urgency/triage categories, queue priority policies, reassessment periods and escalation protocols. | Clinical Safety Board | Before ER/OPD production use |
| DB-TBD-06 | OPD capacity values, consultation duration assumptions, doctor recommendation weights and over-capacity policy. | Hospital Clinical Leadership | During pilot onboarding |
| DB-TBD-07 | Laboratory test catalogue, analytes, reference ranges, units, collection requirements, critical thresholds and verification roles. | Lab Director / Pathology Governance | Before lab acceptance |
| DB-TBD-08 | Radiology modality/procedure catalogue, prep protocols, contrast safety checks, critical reporting and PACS/RIS interface fields. | Radiology Lead / Clinical Safety | Before radiology acceptance |
| DB-TBD-09 | OT priority bands, surgical wait-time targets, procedure duration algorithm, required resource classes and override policy. | OT Governance / Anaesthesia / Surgery | Before OT scheduling acceptance |
| DB-TBD-10 | Ward classes, bed fallback policy, isolation requirements and admission/transfer authority. | Hospital Clinical Leadership | During pilot onboarding |
| DB-TBD-11 | Approved medicine formulary, dose/unit representation, controlled medicine policy and inventory UOM. | Pharmacy & Therapeutics Committee | Before pharmacy build/production |
| DB-TBD-12 | Blood bank compatibility/crossmatch rules, screening and transfusion reaction protocols. | Transfusion Medicine / Clinical Safety | Before blood bank module |
| DB-TBD-13 | Fee values, exemption schedules, price scope and approval thresholds; no example amounts in this document are official. | Provincial Finance Authority | Before billing production use |
| DB-TBD-14 | Refund/adjustment approval thresholds and financial maker-checker policy. | Finance Authority / Audit | Before financial production use |
| DB-TBD-15 | Government record retention schedule, legal hold, medico-legal disclosure and patient access policy. | Legal / Records Authority / Government | Before production data migration |
| DB-TBD-16 | External provider schemas, auth, credentials, sandbox/production certification and SLAs for NADRA, Sehat Card, SMS, PACS, LIS and RIS. | Government/vendor integration owners | Before enabling official providers |
| DB-TBD-17 | Exact data residency, hosting topology, DR site, RPO/RTO validation and encryption key management. | Government IT / Infrastructure Authority | Before production hosting approval |
| DB-TBD-18 | Hospital onboarding checklist by facility tier and test evidence templates. | Programme Owner / Hospital Director / QA | Before each hospital activation |
| DB-TBD-19 | District list and official hospital codes/facility tiers from authoritative government registry. | Provincial Health Department | Before master data migration |
| DB-TBD-20 | Whether a patient may maintain multiple active identity documents and process for replacement, correction and disputed identity. | Identity Governance / Legal | Before identity service completion |
| DB-TBD-21 | Finalize unavoidable polymorphic event references (audit resource, outbox aggregate, stock movement source) and prove source identity through typed event contracts or dedicated reference tables. | Data Architect / Backend Lead | Before Prisma schema freeze |

# 9. E10 Synthetic-Data Dependency

| **CURRENT ACCESS STATUS** The prior working branch reports E10 — Synthetic Data Pack v0.1 and its fixtures were generated and validated. In the current Library view, the actual E10 document/archive and its manifest were not available for independent inspection. This E2 package therefore treats E10 as reported prepared, not independently verified. |
| --- |

Before the E10 data is used by Prisma migrations, CI, automated tests or staging, complete the following:

Locate the E10 archive and document in the shared project repository/Library, not only in a prior conversation transcript.

Check its manifest, generated file list, source dictionary version, schema version/hash and fixture generator revision.

Confirm exact canonical IDs: patientId, hospitalId, userId, staffDeploymentId, encounterId and queueTicketId.

Verify each FK, tenant scope, canonical enum/code, unique key, check/exclusion constraint and append-only behavior.

Ensure CNIC/B-Form-shaped values are deliberately non-real, no real phone numbers/addresses are included, and HMAC lookup hashes cannot correspond to real identity numbers.

Mark simulated provider responses as SIMULATED; do not imply NADRA verification, payer adjudication or official provider confirmation.

Run guarded reset/seed only against local/dev/test. The script must refuse staging/production without an explicit, separately approved process.

Pin a SHA-256 checksum for every seed source/fixture archive in CI.

# 10. Validation Results and Acceptance Checklist

| **Validation activity** | **Result in this task** | **Meaning** |
| --- | --- | --- |
| Source extraction / model inventory | PASS | 145 source models read; all model primary keys found. |
| Scalar field reconciliation | PASS | All 1,809 source scalar fields represented in the candidate schema. |
| Relation pairing | PASS | 649 named relations, each with exactly two Prisma relation fields (1,298 annotations). |
| Model/field syntax structural scan | PASS | No duplicate model names, missing source scalar fields, unexpected scalar fields, or duplicate generated field names found by custom static checks. |
| SQL foreign-key mapping | PASS | 649 migration FK statements; unique constraint names; target/field map and tenant pair mappings cross-checked against the source inventory. |
| Tenant composite references | PASS (static) | 152 composite FKs specified, including PatientAllergy sourceHospitalId/sourceEncounterId. |
| Supporting indexes / unique pairs | PASS (static) | Explicit relation scalar indexes and tenant target unique keys included. |
| Prisma format | NOT RUN | Prisma CLI not installed; npm registry resolution failed in this environment. |
| Prisma validate | NOT RUN | Requires Prisma CLI; static scan is not a substitute. |
| Prisma generate / TypeScript build | NOT RUN | Generated client and application compile not available. |
| Migration from empty PostgreSQL | NOT RUN | Requires a scratch DB and Prisma migration execution. |
| Migration upgrade / rollback | NOT RUN | Requires baseline and upgrade fixtures on scratch DB. |
| Tenant isolation integration suite | NOT RUN | E8 requires cross-hospital negative tests across all tenant models and operations. |
| E10 seed compatibility | NOT VERIFIED | E10 source archive/manifest was not accessible in this Library view. |
| Human Data Architect / security / product sign-off | PENDING | Required before schema freeze and feature implementation. |

| **WHY THE SCHEMA IS NOT CALLED VALIDATED** A static scan can reconcile generated names, fields and SQL mapping, but it cannot prove Prisma parser acceptance, generated TypeScript API correctness, migration SQL execution, PostgreSQL extension availability, runtime query behavior or tenant isolation. |
| --- |

## 10.1 CLI commands for the project environment

| # From the repository root; install/pin the reviewed v7 toolchain first. npm install --save-dev prisma@7 npm install @prisma/client@7 @prisma/adapter-pg@7 pg dotenv  npx prisma@7 format npx prisma@7 validate npx prisma@7 generate  # Create a draft base migration in a disposable development database. npx prisma@7 migrate dev --create-only --name e2_initial_schema  # Review base migration, then add the E2 supplemental SQL as its own migration. npx prisma@7 migrate dev  # CI/staging deployment after migration review and approvals. npx prisma@7 migrate deploy |
| --- |

Use a disposable PostgreSQL database and a separate shadow database for development migration checks. The companion SQL requires permission to create btree_gist. Do not run any migration against production before architecture review, backup/restore readiness, security approval and a controlled release gate.

# 11. Implementation Sequence and Approval Gates

| **Step** | **Work** | **Exit evidence / dependency** |
| --- | --- | --- |
| E2-01 | Data dictionary discrepancy review | Every model/field/FK/nullable rule and the 21 TBDs have a documented disposition. |
| E2-02 | Approve relationMode / physical FK strategy | Architecture Board, Data Architect and Security Lead accept PostgreSQL-owned composite FKs, Prisma relation mode, migration drift controls and app-level emulation trade-offs. |
| E2-03 | Validate schema with pinned Prisma v7 CLI | prisma format, prisma validate and prisma generate pass; output/client imports compile in the actual repository. |
| E2-04 | Generate initial migration from empty DB | Base migration applies to scratch PostgreSQL; all 145 tables, keys, indexes and defaults reconcile. |
| E2-05 | Apply supplemental constraints migration | 649 FKs and all supported checks/exclusion/partial unique/trigger objects apply; test all constraints and permissions. |
| E2-06 | Upgrade / rollback rehearsal | Upgrade path and controlled recovery strategy pass; no unreviewed destructive migration. |
| E2-07 | Tenant isolation and transaction testing | Cross-hospital FK attacks blocked; all E8 DATA/AUTH/CON/API cases pass; atomicity/idempotency validated. |
| E2-08 | Pin E10 fixtures and generate shared contracts | Synthetic pack manifest/hash and schema version pinned; seed/reset uses local/dev/test only. |
| E2-09 | Formal schema freeze | Data Architect, Technical Lead and Product Owner sign; Security/Clinical/Finance/Legal approvals remain attached for affected fields. |

## 11.1 Alignment with E11 delivery order

E11 places E2 in Wave 0 alongside identity/access/tenancy, shared contracts and the Prisma migration baseline. Feature module branches must not start parallel schema changes until shared names, entity ownership, relations, permissions, events and migration workflow are agreed and committed. Downstream module dependencies then follow the Module Specifications v0.1 sequence: hospital/patient foundations; front-door workflows; diagnostics and IPD; advanced operations; finance/compliance/reporting; hospital-specific activation.

# 12. Risks, Limitations and Prohibited Shortcuts

| **Risk / prohibited shortcut** | **Required control** |
| --- | --- |
| Using single-column FK alone for tenant-owned parent | Must not weaken TEN-002. Every child→tenant-parent relation is a physical composite FK with hospitalId. |
| Changing relationMode without review | Do not switch to foreignKeys or run db push against the approved database without an architecture change request. It can create different physical constraints and migration drift. |
| Treating static scan as Prisma validation | The schema must pass pinned Prisma CLI format/validate/generate and type/build checks. |
| Editing schema/DB directly in module branches | Only Data Architect/Technical Lead integrates schema and shared migrations; module owners submit change requests. |
| Creating alternate model/field names | Use the canonical data dictionary names. Amend through versioned coordinated change only. |
| Using PostgreSQL ENUM for source VARCHAR codes without approval | Keep the current source type and controlled code validation. Changes need Data Architect + product/domain approval. |
| Storing core entities in JSONB | JSONB only for explicitly versioned or variable structures; keep identity, clinical, finance, workflow and audit fields relational. |
| Making Redis authoritative | Never use Redis as source of truth for patient, queue, bed, stock, payment, audit or workflow state. |
| Calling E10 verified without artifact and manifest | Locate and hash the source pack; reconcile schema version and all FK/tenant constraints. |
| Copying real data / CNIC / credentials to synthetic fixtures or AI prompts | Use synthetic data only; encrypt identity values; protect secrets and PHI. |
| Turning on government providers before contracts exist | Keep simulated adapters; official endpoints only after contract, credential, legal/privacy and partner certification. |

# Appendix A. Complete Model Inventory by Domain

The list below is exhaustive for the 145 models extracted from the source dictionary. Each table row lists the scope of each model as TENANT, GLOBAL or HYBRID. Model name, not display label, is the canonical schema identifier.

## Audit and security

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| AuditEvent | HYBRID | auditEventId |
| SecurityAlert | HYBRID | securityAlertId |

## Blood bank and transfusion

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| BloodDonor | TENANT | bloodDonorId |
| BloodUnit | TENANT | bloodUnitId |
| CrossmatchReservation | TENANT | crossmatchReservationId |
| TransfusionEvent | TENANT | transfusionEventId |
| TransfusionReaction | TENANT | transfusionReactionId |

## CSSD

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| SterilePack | TENANT | sterilePackId |

## Clinical access governance

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| BreakGlassAccess | GLOBAL | breakGlassAccessId |

## Complaints and corrections

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| PatientComplaint | TENANT | patientComplaintId |
| ComplaintAssignment | TENANT | complaintAssignmentId |
| ComplaintEvent | TENANT | complaintEventId |
| RecordCorrectionRequest | TENANT | recordCorrectionRequestId |
| RecordAmendment | TENANT | recordAmendmentId |

## Finance

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| FeeSchedule | GLOBAL | feeScheduleId |
| FeeScheduleVersion | GLOBAL | feeScheduleVersionId |
| FeeLine | GLOBAL | feeLineId |
| BillingLedger | TENANT | billingLedgerId |
| Invoice | TENANT | invoiceId |
| InvoiceLine | TENANT | invoiceLineId |
| PaymentTransaction | TENANT | paymentTransactionId |
| DigitalReceipt | TENANT | digitalReceiptId |
| RefundRequest | TENANT | refundRequestId |
| FinancialAdjustment | TENANT | financialAdjustmentId |
| CashierShift | TENANT | cashierShiftId |
| DailyReconciliation | TENANT | dailyReconciliationId |
| PayerClaim | TENANT | payerClaimId |

## Global access

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| GlobalUser | GLOBAL | userId |
| Role | GLOBAL | roleId |
| Permission | GLOBAL | permissionId |
| RolePermission | GLOBAL | rolePermissionId |
| UserRoleAssignment | GLOBAL | userRoleAssignmentId |
| UserCredential | GLOBAL | userCredentialId |
| OneTimeCodeChallenge | GLOBAL | oneTimeCodeChallengeId |

## Global identity

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Patient | GLOBAL | patientId |
| PatientIdentity | GLOBAL | patientIdentityId |
| PatientGuardianLink | GLOBAL | patientGuardianLinkId |
| PatientMergeEvent | GLOBAL | patientMergeEventId |

## Global registry

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| District | GLOBAL | districtId |
| Hospital | GLOBAL | hospitalId |
| DepartmentTemplate | GLOBAL | departmentTemplateId |
| Specialty | GLOBAL | specialtyId |

## HR and rostering

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Roster | TENANT | rosterId |
| ShiftAssignment | TENANT | shiftAssignmentId |
| AttendanceEvent | TENANT | attendanceEventId |
| LeaveRequest | TENANT | leaveRequestId |
| TrainingRecord | TENANT | trainingRecordId |
| CoverageDemand | TENANT | coverageDemandId |
| FairnessLedger | TENANT | fairnessLedgerId |
| StaffTransferOrder | GLOBAL | staffTransferOrderId |

## Hospital configuration

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| HospitalDepartment | TENANT | hospitalDepartmentId |

## Hospital onboarding

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| HospitalGoLiveCheck | TENANT | hospitalGoLiveCheckId |
| HospitalConfigurationVersion | TENANT | hospitalConfigurationVersionId |

## IPD and beds

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Ward | TENANT | wardId |
| Bed | TENANT | bedId |
| Admission | TENANT | admissionId |
| BedAssignment | TENANT | bedAssignmentId |
| WardTransfer | TENANT | wardTransferId |
| HousekeepingTask | TENANT | housekeepingTaskId |

## Integration and reliability

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| IntegrationProviderConfig | GLOBAL | integrationProviderConfigId |
| OutboxEvent | HYBRID | outboxEventId |
| WebhookReceipt | GLOBAL | webhookReceiptId |
| IntegrationAttempt | HYBRID | integrationAttemptId |
| ReconciliationCase | HYBRID | reconciliationCaseId |
| Notification | HYBRID | notificationId |

## Laboratory

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| LaboratoryTest | TENANT | laboratoryTestId |
| LaboratoryOrder | TENANT | laboratoryOrderId |
| Specimen | TENANT | specimenId |
| LabWorklistItem | TENANT | labWorklistItemId |
| LabResult | TENANT | labResultId |
| ResultVerification | TENANT | resultVerificationId |
| CriticalResultAlert | TENANT | criticalResultAlertId |

## Longitudinal patient view

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| PatientClinicalSummary | GLOBAL | patientClinicalSummaryId |

## Maintenance and IT

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Asset | TENANT | assetId |
| MaintenanceTicket | TENANT | maintenanceTicketId |
| MaintenanceAssignment | TENANT | maintenanceAssignmentId |
| RepairWorkLog | TENANT | repairWorkLogId |
| RepairVerification | TENANT | repairVerificationId |
| ITSupportTicket | TENANT | itSupportTicketId |

## OPD and queues

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| QueueInterruptionPolicy | TENANT | queueInterruptionPolicyId |
| DoctorSchedule | TENANT | doctorScheduleId |
| DoctorCapacity | TENANT | doctorCapacityId |
| OPDAppointment | TENANT | opdAppointmentId |
| Queue | TENANT | queueId |
| QueueCounter | TENANT | queueCounterId |
| QueueTicket | TENANT | queueTicketId |
| QueueEvent | TENANT | queueEventId |
| QueueAllocationDecision | TENANT | queueAllocationDecisionId |

## OT and surgery

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| OtTheatre | TENANT | otTheatreId |
| OtSession | TENANT | otSessionId |
| SurgicalRequest | TENANT | surgicalRequestId |
| SurgicalWaitingListEntry | TENANT | surgicalWaitingListEntryId |
| OtProcedure | TENANT | otProcedureId |
| ResourceReservation | TENANT | resourceReservationId |
| RecoverySlot | TENANT | recoverySlotId |
| ScheduleVersion | GLOBAL | scheduleVersionId |
| ScheduleChange | GLOBAL | scheduleChangeId |

## Other hospital services

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| TransportCrewAssignment | TENANT | transportCrewAssignmentId |
| DietOrder | TENANT | dietOrderId |
| TransportRun | TENANT | transportRunId |
| MortuaryCase | TENANT | mortuaryCaseId |
| InfectionControlEvent | TENANT | infectionControlEventId |
| ImmunizationRecord | GLOBAL | immunizationRecordId |

## Patient care

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Encounter | TENANT | encounterId |
| EmergencyCase | TENANT | emergencyCaseId |
| ClinicalNote | TENANT | clinicalNoteId |
| Diagnosis | TENANT | diagnosisId |
| VitalObservation | TENANT | vitalObservationId |
| Referral | TENANT | referralId |
| DischargeSummary | TENANT | dischargeSummaryId |
| ClinicalAmendment | TENANT | clinicalAmendmentId |
| PatientAllergy | GLOBAL | patientAllergyId |
| EncounterCareTeamMember | TENANT | encounterCareTeamMemberId |

## Pharmacy and stores

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| Medicine | GLOBAL | medicineId |
| FormularyItem | TENANT | formularyItemId |
| PharmacyLocation | TENANT | pharmacyLocationId |
| PharmacyStockBatch | TENANT | pharmacyStockBatchId |
| StockLedger | TENANT | stockLedgerId |
| StockTransfer | TENANT | stockTransferId |
| MedicationOrder | TENANT | medicationOrderId |
| MedicationOrderLine | TENANT | medicationOrderLineId |
| Dispense | TENANT | dispenseId |
| DispenseLine | TENANT | dispenseLineId |
| Supplier | TENANT | supplierId |
| StoreIndent | TENANT | storeIndentId |
| StoreIndentLine | TENANT | storeIndentLineId |
| GoodsReceipt | TENANT | goodsReceiptId |
| GoodsReceiptLine | TENANT | goodsReceiptLineId |
| SterilizationLoad | TENANT | sterilizationLoadId |

## Platform operations

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| ModuleHealthStatus | HYBRID | moduleHealthStatusId |

## Radiology

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| ImagingProcedureCatalog | TENANT | imagingProcedureCatalogId |
| ImagingResource | TENANT | imagingResourceId |
| ImagingOrder | TENANT | imagingOrderId |
| ImagingAppointment | TENANT | imagingAppointmentId |
| ImagingStudy | TENANT | imagingStudyId |
| RadiologyReport | TENANT | radiologyReportId |
| ReportAmendment | TENANT | reportAmendmentId |
| CriticalImagingAlert | TENANT | criticalImagingAlertId |
| ImagingAvailability | TENANT | imagingAvailabilityId |

## Staff deployment

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| StaffSpecialtyQualification | TENANT | staffSpecialtyQualificationId |
| StaffDeployment | TENANT | staffDeploymentId |

## Therapeutic services

| **Model** | **Scope** | **Primary key** |
| --- | --- | --- |
| DialysisSession | TENANT | dialysisSessionId |
| EndoscopySession | TENANT | endoscopySessionId |
| TherapyPlan | TENANT | therapyPlanId |
| TherapySession | TENANT | therapySessionId |

# Appendix B. Source Structural Rules Carried into E2

| **Rule ID** | **Source invariant** | **E2 implementation boundary** |
| --- | --- | --- |
| TEN-001 | Every tenant-owned table has hospitalId NOT NULL. | Schema field nullability |
| TEN-002 | Tenant child FKs include hospitalId on both sides when parent is tenant-owned. | SQL composite foreign keys; 152 pairs |
| TEN-003 | Global tables do not carry hospitalId unless explicitly GLOBAL/HYBRID. | Scope classification |
| PAT-001 | Patient.patientId is PK; CNIC/B-Form never a PK/FK. | Patient/PatientIdentity model split |
| PAT-002 | identityLookupHash is unique province-wide; keyed HMAC; encrypted number. | Unique identity lookup field; app crypto remains in service layer |
| PAT-003 | Normal registration identity required; emergency temporary identity is exception. | Domain workflow invariant; not only schema |
| BED-001/002 | Only one active BedAssignment per bed and per admission. | Two partial unique indexes |
| QUE-001/002 | Queue counter unique by queue/date; token uniqueness and idempotency. | Unique keys + serializable/locked transaction |
| QUE-003 | QueueEvent append-only. | Immutable trigger + domain state machine |
| SCH-001/002 | No resource overlap; OT bundle checks every required resource. | Exclusion constraints + transaction orchestrator |
| FIN-001/002/003 | No overlapping fee periods; NUMERIC money; immutable snapshots; maker/checker. | Exclusion, NUMERIC columns, domain approval |
| INV-001 | StockLedger append-only. | Immutable trigger + compensating movements |
| INT-001 | Outbox row commits atomically with business operation and has unique idempotency. | Unique key + same transaction in domain command |
| AUD-001 | AuditEvent append-only and restricted to service-level writer. | Immutable trigger + DB role and service controls |
| CFG-001 | Only actual hospital capabilities are enabled. | Configuration validation and onboarding gate |
| ROLE-001/002 | Scope columns align to scopeType; no overlapping duplicate user/role/scope periods. | CHECK + exclusion constraints |
| PAT-004 | At most one primary identity per patient. | Partial unique index |
| AUTH-001 | Argon2id password hashes and hashed OTP challenge only. | Field storage only; algorithm/verification in auth service |
| REF-001 | Typed FKs for patient/identity corrections. | RecordAmendment typed references + CHECK |
| IMG-001 | Direct access only when configured and actively approved. | Domain policy + audit; clinical owner approval |
| RES-001 | Typed target references and exactly one target selected. | ResourceReservation CHECK; HousekeepingTask gap remains |

# Appendix C. Constraint Migration Coverage

| **Object type** | **Objects** | **Tables / notes** |
| --- | --- | --- |
| Foreign keys | 649 | All models; 152 tenant-qualified composite keys; 497 standard FKs. |
| Partial unique indexes | 3 | PatientIdentity primary; BedAssignment active per bed; BedAssignment active per admission. |
| Exclusion constraints | 9 | UserRoleAssignment province/district/hospital periods (3); ResourceReservation staff/theatre/asset/recovery/bed-class (5); FeeScheduleVersion period (1). |
| CHECK constraints | 6 | UserRoleAssignment scope; ResourceReservation time/target; ClinicalAmendment target; RecordAmendment target; FeeScheduleVersion period ordering. |
| Append-only triggers | 10 | PatientMergeEvent; QueueEvent; StockLedger; AttendanceEvent; RepairWorkLog; ComplaintEvent; ClinicalAmendment; ReportAmendment; RecordAmendment; AuditEvent. |
| PostgreSQL extension | 1 | btree_gist required by equality/range exclusion constraints; DBA privilege/managed service extension availability must be verified. |

# Appendix D. Source and Technical References

Project source: KP Provincial HMS Final Architecture v1.5.pdf (10 Nov 2026).

Project source: KP_Provincial_HMS_Master_Database_ERD_and_Data_Dictionary_v0.1.docx (KP-HMS-DB-001; 10 Nov 2026).

Project source: KP_Provincial_HMS_Software_Requirements_Specification_SRS_v0.1.docx.

Project source: KP_Provincial_HMS_Roles_and_Permissions_Matrix_v0.1.docx.

Project source: KP_Provincial_HMS_API_and_Module_Contracts_v0.1.docx.

Project source: KP_Provincial_HMS_Master_Module_Specifications_v0.1.docx.

Project source: KP_Provincial_HMS_Configuration_Catalogue_v0.1.docx.

Project source: KP_Provincial_HMS_Infrastructure_and_Deployment_Design_v0.1.docx (E7).

Project source: KP_Provincial_HMS_Testing_and_Traceability_Plan_v0.1.docx (E8).

Project source: KP_Provincial_HMS_Pilot_Site_Baseline_v0.1.docx (E9).

Project source: KP_Provincial_HMS_Delivery_Backlog_v0.1.docx (E11).

## Prisma official documentation used for ORM v7 conventions

Generating Prisma Client (generator and required output) — https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/generating-prisma-client

Prisma Config reference (schema, migrations and datasource URL) — https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference

Relation mode (foreignKeys vs prisma; emulation and migration behavior) — https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/relation-mode

Data model relations (relation fields and scalar references) — https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations

# Appendix E. Formal Review and Sign-off

| **Review / approval** | **Accountable owner** | **Status** | **Name / date / signature** |
| --- | --- | --- | --- |
| Logical model and field reconciliation | Data Architect | Pending |  |
| Prisma relation strategy and relationMode approval | Architecture Board / Technical Lead | Pending |  |
| Tenant composite FKs and cross-hospital safeguards | Data Architect / Security Lead | Pending |  |
| Identity and patient privacy fields | Security / Privacy / Identity Governance | Pending |  |
| Clinical code catalogues and state fields | Clinical Informatics Lead | Pending |  |
| Finance fields, rates and maker-checker | Provincial Finance Authority | Pending |  |
| Legal retention / medico-legal rules | Legal / Records Authority | Pending |  |
| Official integration provider contracts | Integration Lead / Government counterparts | Pending |  |
| Prisma format, validate, generate and build | Backend Lead | Not run |  |
| Empty DB, upgrade and tenant isolation test evidence | QA Lead / DBA | Not run |  |
| Schema freeze and implementation handoff | Product Owner + Technical Lead | Pending |  |

| **E2 EXIT CRITERION** E2 is considered implementation-ready only when the data model, relation strategy and migration package are approved; `prisma format`, `prisma validate`, `prisma generate`, clean build, migration-from-empty and upgrade tests pass; SQL composite FKs/checks/indexes/triggers are proven on scratch PostgreSQL; tenant-negative tests pass; and the named owners sign the schema baseline. |
| --- |

*END OF DOCUMENT*

KP-HMS-PRISMA-001  |  v0.1  |  12 Nov 2026  |  Page