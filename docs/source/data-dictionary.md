KP PROVINCIAL HMS  |  MASTER DATABASE CONTRACT

**MASTER DATABASE**
**ERD ****&**** DATA DICTIONARY**

**KP Provincial Hospital Management System**

Canonical logical data contract for all developers and AI coding agents

| **DOCUMENT STATUS  **Version 0.1 — working logical baseline for review. It is the shared naming and data contract for module design. It is NOT yet an executable Prisma schema or proof of production readiness. |
| --- |

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5 (10 November 2026)

**Requirements source: **KP Provincial HMS SRS v0.1 and decisions approved by the project owner

**System model: **One centrally operated modular monolith; one logical PostgreSQL schema; multiple hospital tenants

**Canonical identifiers: **UUID primary keys; patientId is the permanent Patient key; government identity is separately stored

**Initial interface: **Responsive browser-based application; no physical kiosks in initial scope

**Review rule: **Unspecified clinical, legal, government and site-specific values are marked TBD; do not invent them

# Document Control and Usage

| **Field** | **Value** |
| --- | --- |
| Document ID | KP-HMS-DB-001 |
| Version | 0.1 |
| Date | 10 November 2026 |
| Status | Draft logical baseline for architecture/data review |
| Owners | Data Architect / Technical Lead; Product Owner; Clinical Informatics Lead |
| Applies to | All HMS modules, developers, reviewers, testers and AI coding agents |
| Supersedes | No executable schema; expands the logical entity catalogue in Architecture v1.5 and SRS v0.1 |

## Revision and approval record

| **Version** | **Change** | **Approval status** |
| --- | --- | --- |
| 0.1 | Initial canonical logical ERD, entity/field dictionary, naming rules and integration contracts. | Prepared; owner review required. |
| 0.2+ | Changes after review must include change request, impact analysis, migration plan and approval. | Not yet issued. |

## How every developer must use this document

This document is the single naming authority for logical entities and fields. Do not independently rename a model, field, enum value, event, or relation in a module branch.

Before coding, each developer/AI agent must read Architecture v1.5, SRS v0.1, this data dictionary, the relevant module specification, the shared API/event contracts and current ADRs.

The first accepted implementation becomes the executable source of truth: prisma/schema.prisma, migration history, generated Prisma client, shared TypeScript types, and contract tests. Documentation and code must be changed together through reviewed pull requests.

If a required field or relationship is missing, raise a data-model change request. Do not invent a local alias, create a duplicate table, or store the value in untyped JSON merely to finish a ticket.

No module is allowed to bypass the shared domain/service layer for writes. Web actions, workers and webhook handlers use the same command service, authorization, tenant context, audit and idempotency controls.

| **IMPORTANT  **This is a logical ERD and data dictionary, not a claim that every clinical or finance rule is already confirmed. TBD values must be resolved by the named authority before implementing the affected rule. |
| --- |

# Contents

1. System Data Architecture and Scope

2. Canonical Naming and Type Standards

3. Global Registry, Patient Identity and Access Data

4. Hospital Operations and Clinical Data

5. OPD, Doctor Scheduling and Queue Data

6. Laboratory and Radiology Data

7. IPD, Beds, OT and Surgical Scheduling Data

8. Pharmacy, Stores and CSSD Data

9. HR, Maintenance and IT Support Data

10. Finance, Billing and Complaints Data

11. Audit, Integration and Operational Reliability Data

12. Relationships, Constraints and Index Strategy

13. State Machines and Transaction Invariants

14. Cross-Module Contracts and Developer Rules

15. Data Security, Privacy, Retention and Recovery

16. Seed Data and Environment Separation

17. TBD Register and Sign-off Checklist

Appendix A. Canonical Enum/Code Catalogues

Appendix B. Deprecated/Non-Canonical Naming Map

Appendix C. Module Ownership and Dependency Matrix

# 1. System Data Architecture and Scope

The database is one logical PostgreSQL database and one schema for the centrally operated modular monolith. It is not one database per module and not one database per hospital. PostgreSQL is the authoritative system of record. Redis is limited to cache, pub/sub and rebuildable transient acceleration; queue tokens, operational states, stock movements, appointments and financial events are persisted in PostgreSQL.

Global records exist once for the province: Hospital, District, Patient identity, GlobalUser, Role, Permission, global catalogues, fee policies, audit/integration records where their scope is global.

Tenant records belong to one hospital and carry hospitalId: encounters, queues, staff deployments, beds, admissions, diagnostic orders, inventory, finance, maintenance, local configuration and operations.

A global Patient is referenced by many hospital-specific Encounter records. Each Encounter has exactly one owning hospital. Patient-level history is a protected longitudinal view, not permission to edit another hospital’s source encounter.

New hospitals are inserted into the global Hospital registry and configured through HospitalDepartment, resources, staff, schedules, fee-policy assignment and onboarding checks. No fixed hospital count or code branch is allowed.

The first version is web-only: patient, hospital and provincial portals. Physical kiosks and kiosk-specific offline flows are out of scope for the initial build.

| **TENANCY RULE  **Every tenant table has hospitalId NOT NULL and tenant-safe composite foreign keys for tenant-owned parent rows. A global table must not have a hospitalId merely for convenience. Hybrid tables may have nullable hospitalId only when their global/provincial operation is explicitly designed and scope-checked. |
| --- |

# 2. Canonical Naming and Type Standards

| **Concern** | **Mandatory convention** | **Example** |
| --- | --- | --- |
| Model/table name | Singular PascalCase; one canonical spelling. | Patient, Encounter, QueueTicket |
| Field/property name | camelCase; never use snake_case in Prisma/TypeScript model fields. | staffDeploymentId |
| Primary key | UUID; name the field after the entity. | patientId, doctorScheduleId |
| Foreign key | Use the exact referenced entity key + Id. | patientId → Patient.patientId |
| Tenant discriminator | Exact field name hospitalId on tenant-owned models. | Encounter.hospitalId |
| Time fields | UTC TIMESTAMPTZ; suffix with At. Date-only calendar fields use DATE. | createdAt, scheduledStartAt, serviceDate |
| Boolean | is/has/can prefix. | isActive, maintenanceHold |
| Codes | Use *Code for governed catalogue codes. | statusCode, specialtyCode |
| Amounts | NUMERIC(14,2) or larger; never FLOAT/REAL for money. | unitAmount NUMERIC(14,2) |
| Quantities | NUMERIC with explicit unit-of-measure code. | quantityOnHand NUMERIC(14,3) |
| JSON | JSONB only for versioned/variable structured payloads; not a shortcut for core relational data. | configurationPayload JSONB |
| Enums | Use stable string code catalogue; values are version-controlled and documented. | WAITING, IN_SERVICE |
| Database constraints | Named PK/FK/UNIQUE/CHECK indexes, including tenant identity. | uq_queue_ticket_token |
| API/event names | Stable dot-delimited event/permission codes. | queue.ticket.called |

## 2.1 Canonical identifier rules

Do not use `id`, `ID`, `Id`, `patientCnic` or `doctor_id` as alternatives to a canonical key. Every model has one explicit entity-specific UUID primary key, except any model explicitly approved otherwise.

Patient.patientId is the permanent internal key. CNIC/B-Form is mandatory for normal registration and is stored in PatientIdentity as encrypted identity data plus a keyed unique lookup hash. It is never the Patient primary key.

GlobalUser.userId identifies staff/system users. StaffDeployment.staffDeploymentId identifies a specific hospital deployment. Role assignments are separate and scoped.

A browser-supplied hospitalId is never trusted. Tenant context is resolved from the authenticated assignment and approved hospital route. The server injects hospitalId.

Names are case-sensitive in source code. Database mappings to snake_case may be used only through a documented Prisma @map/@@map rule; the application-level canonical names remain camelCase.

## 2.2 Standard technical types

| **Logical type** | **PostgreSQL type** | **Use** |
| --- | --- | --- |
| Primary/foreign identifier | UUID | Entity keys and references. |
| Short code | VARCHAR(n) | Role, status, specialty, service, provider and reason codes. |
| Long text | TEXT | Narratives, notes, descriptions; encrypt sensitive clinical narratives. |
| Date/time instant | TIMESTAMPTZ | All event timestamps; store UTC, render in hospital timezone. |
| Calendar date | DATE | Birth date, service date, leave date, effective date. |
| Time of day | TIME | Recurring clinic/shift time fields. |
| Money | NUMERIC(14,2) | Amount, unit price and totals; currency code explicit. |
| Measurement | NUMERIC(p,s) | Clinical value/stock amount plus unit code. |
| Flag | BOOLEAN | True/false attributes only. |
| Structured variable payload | JSONB | Versioned external payload/config only; relational fields stay relational. |
| Encrypted data | BYTEA | Ciphertext protected by managed keys; key IDs/rotation outside DB. |
| Integrity hash | BYTEA | HMAC/hash for lookup or tamper evidence. |
| Counter | BIGINT | Monotonic durable queue/ledger sequence where required. |

# 3. Global Registry, Patient Identity and Access Data

## Global registry

### District  [GLOBAL | Global registry ]

Official district registry used for hospital jurisdiction and DC scope.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| districtId | UUID | NOT NULL | PK | District identifier. |
| districtCode | VARCHAR(30) | NOT NULL | UNIQUE | Stable government-approved district code; exact code list TBD. |
| name | VARCHAR(120) | NOT NULL | UNIQUE | District display name. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Whether district can be selected for new configuration. |

### Hospital  [GLOBAL | Global registry ]

Province-wide facility registry; new hospitals are added as data, not code branches.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| hospitalId | UUID | NOT NULL | PK | Hospital identifier. |
| hospitalCode | VARCHAR(40) | NOT NULL | UNIQUE | Official facility code, if issued. |
| slug | VARCHAR(80) | NOT NULL | UNIQUE | Stable lower-case URL slug. |
| name | VARCHAR(200) | NOT NULL |  | Official hospital name. |
| tier | VARCHAR(20) | NOT NULL | CHECK against HospitalTier catalogue | TERTIARY, DHQ, THQ or approved future facility type. |
| districtId | UUID | NOT NULL | FK District.districtId | District where hospital is located. |
| address | JSONB | NULL |  | Structured address; approved shape TBD. |
| status | VARCHAR(24) | NOT NULL | CHECK HospitalStatus | DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED. |
| goLiveApprovedAt | TIMESTAMPTZ | NULL |  | Go-live approval timestamp. |
| goLiveApprovedByUserId | UUID | NULL | FK GlobalUser.userId | Approving provincial/hospital authority. |

### DepartmentTemplate  [GLOBAL | Global registry ]

Reusable department/service catalogue; each hospital enables only its real capabilities.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| departmentTemplateId | UUID | NOT NULL | PK | Department template identifier. |
| departmentCode | VARCHAR(50) | NOT NULL | UNIQUE | Stable canonical department code. |
| name | VARCHAR(150) | NOT NULL |  | Department name. |
| groupCode | VARCHAR(40) | NOT NULL |  | Medical, surgical, diagnostic, therapeutic or non-clinical group. |
| description | TEXT | NULL |  | Purpose and scope. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Whether available for hospital configuration. |

### Specialty  [GLOBAL | Global registry ]

Canonical medical specialty catalogue used for doctor eligibility and OPD selection.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| specialtyId | UUID | NOT NULL | PK | Specialty identifier. |
| specialtyCode | VARCHAR(50) | NOT NULL | UNIQUE | Stable code. |
| name | VARCHAR(120) | NOT NULL |  | Display name. |
| parentSpecialtyId | UUID | NULL | FK Specialty.specialtyId | Optional specialty hierarchy. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Whether selectable. |

## Global identity

### Patient  [GLOBAL | Global identity ]

One provincial patient identity with longitudinal history across all hospitals.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientId | UUID | NOT NULL | PK | Permanent patient identifier; used by every clinical and operational FK. |
| fullName | VARCHAR(200) | NOT NULL |  | Patient full name as recorded. |
| dateOfBirth | DATE | NULL |  | Date of birth; accuracy/source may be recorded separately. |
| genderCode | VARCHAR(24) | NULL | TBD clinical catalogue | Gender value from an approved catalogue. |
| phoneEncrypted | BYTEA | NULL |  | Encrypted contact number. |
| phoneLookupHash | BYTEA | NULL | INDEX; not display value | Protected lookup hash if phone search is enabled. |
| addressEncrypted | BYTEA | NULL |  | Encrypted address payload. |
| identityStatus | VARCHAR(24) | NOT NULL | CHECK IdentityStatus | PENDING, VERIFIED, FAILED, UNAVAILABLE, UNVERIFIED_EMERGENCY. |
| recordStatus | VARCHAR(24) | NOT NULL | CHECK PatientStatus | ACTIVE, MERGED, INACTIVE; merge lineage retained. |
| mergedIntoPatientId | UUID | NULL | FK Patient.patientId | Surviving patient when duplicate record is merged. |

### PatientIdentity  [GLOBAL | Global identity ]

Stores CNIC/B-Form identity separately from Patient PK; supports uniqueness and verification history.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientIdentityId | UUID | NOT NULL | PK | Identity row identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient that owns this identity. |
| identityType | VARCHAR(20) | NOT NULL | CHECK CNIC or B_FORM | Government identity document type. |
| identityNumberEncrypted | BYTEA | NOT NULL |  | Encrypted CNIC/B-Form for tightly controlled display/verification. |
| identityLookupHash | BYTEA | NOT NULL | UNIQUE | Keyed hash of identityType + normalized identity number; unique province-wide. |
| verificationStatus | VARCHAR(24) | NOT NULL | CHECK IdentityVerificationStatus | PENDING, VERIFIED, FAILED, UNAVAILABLE, SIMULATED. |
| verificationSource | VARCHAR(30) | NOT NULL |  | MANUAL, SIMULATED_PROVIDER, OFFICIAL_PROVIDER, APPROVED_EXCEPTION. |
| verifiedAt | TIMESTAMPTZ | NULL |  | Timestamp of official/manual verification. |
| isPrimary | BOOLEAN | NOT NULL | DEFAULT true | Primary current identity for this patient. |

### PatientGuardianLink  [GLOBAL | Global identity ]

Controls verified guardian/representative access for a child or patient requiring assistance.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientGuardianLinkId | UUID | NOT NULL | PK | Link identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient receiving representation. |
| guardianPatientId | UUID | NULL | FK Patient.patientId | Guardian if also a patient. |
| guardianName | VARCHAR(200) | NOT NULL |  | Guardian name when not linked to patient record. |
| relationshipCode | VARCHAR(30) | NOT NULL | TBD catalogue | Parent, legal guardian or other approved relationship. |
| authorityEvidenceRef | VARCHAR(200) | NULL |  | Restricted reference to legal/authority evidence. |
| validFrom | TIMESTAMPTZ | NOT NULL |  | Access start. |
| validTo | TIMESTAMPTZ | NULL |  | Access end; null while active. |
| status | VARCHAR(20) | NOT NULL | CHECK | PENDING, VERIFIED, REVOKED, EXPIRED. |

### PatientMergeEvent  [GLOBAL | Global identity ]

Immutable record of duplicate patient review and merge.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientMergeEventId | UUID | NOT NULL | PK | Merge event identifier. |
| sourcePatientId | UUID | NOT NULL | FK Patient.patientId | Duplicate/source patient. |
| targetPatientId | UUID | NOT NULL | FK Patient.patientId | Surviving patient. |
| reason | TEXT | NOT NULL |  | Reason and evidence. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Authorized approver. |
| mergedAt | TIMESTAMPTZ | NOT NULL |  | Merge timestamp. |

## Global access

### GlobalUser  [GLOBAL | Global access ]

One staff/user identity across the province; deployments and scoped role assignments are separate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| userId | UUID | NOT NULL | PK | Stable user identifier. |
| staffIdentityEncrypted | BYTEA | NULL |  | Encrypted CNIC/staff identity. |
| staffIdentityLookupHash | BYTEA | NULL | UNIQUE where supplied | HMAC lookup for staff identity; never store raw CNIC as PK. |
| sessionVersion | BIGINT | NOT NULL | DEFAULT 1 | Increment to revoke previously issued sessions. |
| fullName | VARCHAR(200) | NOT NULL |  | User display name. |
| email | VARCHAR(254) | NULL | UNIQUE where supplied | Login/contact email. |
| phoneEncrypted | BYTEA | NULL |  | Encrypted contact phone. |
| accountStatus | VARCHAR(24) | NOT NULL | CHECK AccountStatus | INVITED, ACTIVE, SUSPENDED, LOCKED, DISABLED. |
| mfaRequired | BOOLEAN | NOT NULL | DEFAULT false | Privileged roles must have MFA enabled by policy. |
| lastLoginAt | TIMESTAMPTZ | NULL |  | Last successful login. |

### Role  [GLOBAL | Global access ]

Data-driven role catalogue; role meaning and access scope are defined in the permission matrix.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| roleId | UUID | NOT NULL | PK | Role identifier. |
| roleCode | VARCHAR(60) | NOT NULL | UNIQUE | Canonical role code; e.g. PROVINCIAL_SUPER_ADMIN, HOSPITAL_ADMIN. |
| name | VARCHAR(120) | NOT NULL |  | Display name. |
| description | TEXT | NOT NULL |  | Role purpose and boundary. |
| isReadOnly | BOOLEAN | NOT NULL | DEFAULT false | Whether role is restricted to read actions. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Whether role can be assigned. |

### Permission  [GLOBAL | Global access ]

Atomic permission catalogue applied through RolePermission and scoped assignments.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| permissionId | UUID | NOT NULL | PK | Permission identifier. |
| permissionCode | VARCHAR(100) | NOT NULL | UNIQUE | Canonical code, e.g. patient.encounter.read_care_context. |
| resourceCode | VARCHAR(60) | NOT NULL |  | Protected resource/module. |
| actionCode | VARCHAR(40) | NOT NULL |  | READ, CREATE, UPDATE, APPROVE, ASSIGN, EXPORT, etc. |
| description | TEXT | NOT NULL |  | Exact permission effect. |

### RolePermission  [GLOBAL | Global access ]

Many-to-many assignment of atomic permissions to roles.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| rolePermissionId | UUID | NOT NULL | PK | Relation identifier. |
| roleId | UUID | NOT NULL | FK Role.roleId | Role. |
| permissionId | UUID | NOT NULL | FK Permission.permissionId | Permission. |
| effect | VARCHAR(10) | NOT NULL | CHECK ALLOW or DENY | Explicit permission effect. |
| UNIQUE(roleId,permissionId) | CONSTRAINT |  | UNIQUE | One effect per role/permission pair. |

### UserRoleAssignment  [GLOBAL | Global access ]

Assigns a role to a user at PROVINCE, DISTRICT or HOSPITAL scope; no hard-coded user counts.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| userRoleAssignmentId | UUID | NOT NULL | PK | Assignment identifier. |
| userId | UUID | NOT NULL | FK GlobalUser.userId | Assigned user. |
| roleId | UUID | NOT NULL | FK Role.roleId | Assigned role. |
| scopeType | VARCHAR(16) | NOT NULL | CHECK PROVINCE, DISTRICT, HOSPITAL | Scope level. |
| districtId | UUID | NULL | FK District.districtId | Required only for DISTRICT scope. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Required only for HOSPITAL scope. |
| validFrom | TIMESTAMPTZ | NOT NULL |  | Assignment start. |
| validTo | TIMESTAMPTZ | NULL |  | Assignment end. |
| assignedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Assigning authority. |
| status | VARCHAR(16) | NOT NULL | CHECK | PENDING, ACTIVE, REVOKED, EXPIRED. |

### UserCredential  [GLOBAL | Global access ]

Credential metadata and password hash; raw passwords and MFA secrets are never stored.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| userCredentialId | UUID | NOT NULL | PK | Credential identifier. |
| userId | UUID | NOT NULL | FK GlobalUser.userId | Account owner. |
| credentialType | VARCHAR(24) | NOT NULL |  | PASSWORD, EXTERNAL_SSO, OTHER. |
| passwordHash | TEXT | NULL |  | Argon2id password hash when local password is used. |
| hashAlgorithm | VARCHAR(24) | NULL |  | Argon2id and parameter version. |
| credentialStatus | VARCHAR(20) | NOT NULL |  | ACTIVE, RESET_REQUIRED, REVOKED, EXPIRED. |
| passwordChangedAt | TIMESTAMPTZ | NULL |  | Last change. |
| failedAttemptCount | INT | NOT NULL | DEFAULT 0 | Failed authentication counter. |
| lockedUntil | TIMESTAMPTZ | NULL |  | Temporary lock expiry. |

### OneTimeCodeChallenge  [GLOBAL | Global access ]

OTP challenge for patient portal login/verification; store hash, never the one-time code.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| oneTimeCodeChallengeId | UUID | NOT NULL | PK | Challenge identifier. |
| patientId | UUID | NULL | FK Patient.patientId | Patient challenge. |
| userId | UUID | NULL | FK GlobalUser.userId | Staff challenge if applicable. |
| destinationLookupHash | BYTEA | NOT NULL |  | Protected destination reference. |
| codeHash | BYTEA | NOT NULL |  | Hash of OTP code. |
| purposeCode | VARCHAR(30) | NOT NULL |  | LOGIN, PHONE_VERIFICATION, PASSWORD_RESET. |
| expiresAt | TIMESTAMPTZ | NOT NULL |  | Expiry. |
| attemptCount | SMALLINT | NOT NULL | DEFAULT 0 | Attempt count. |
| usedAt | TIMESTAMPTZ | NULL |  | Consumption time. |
| status | VARCHAR(20) | NOT NULL |  | PENDING, VERIFIED, EXPIRED, LOCKED, CANCELLED. |

# 4. Hospital Operations and Clinical Data

## Hospital configuration

### HospitalDepartment  [TENANT | Hospital configuration ]

Hospital-specific activation/configuration of a department from DepartmentTemplate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| hospitalDepartmentId | UUID | NOT NULL | PK | Hospital department identifier. |
| departmentTemplateId | UUID | NOT NULL | FK DepartmentTemplate.departmentTemplateId | Canonical department template. |
| localName | VARCHAR(150) | NULL |  | Optional local display name. |
| status | VARCHAR(20) | NOT NULL | CHECK | PLANNED, ACTIVE, SUSPENDED, RETIRED. |
| serviceHours | JSONB | NULL |  | Approved local operating hours. |
| capabilityConfig | JSONB | NULL |  | Approved local services/equipment capability; schema versioned. |
| UNIQUE(hospitalId,departmentTemplateId) | CONSTRAINT |  | UNIQUE | Department enabled once per hospital unless approved sub-units are modelled separately. |

## Staff deployment

### StaffSpecialtyQualification  [TENANT | Staff deployment ]

Links a staff deployment to one or more approved specialties/qualifications.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| staffSpecialtyQualificationId | UUID | NOT NULL | PK | Qualification link. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff deployment. |
| specialtyId | UUID | NOT NULL | FK Specialty.specialtyId | Specialty. |
| qualificationCode | VARCHAR(60) | NULL |  | Qualification/credential code. |
| credentialRef | VARCHAR(200) | NULL |  | Restricted proof reference. |
| isPrimary | BOOLEAN | NOT NULL | DEFAULT false | Primary specialty display flag. |
| verifiedByUserId | UUID | NULL | FK GlobalUser.userId | Credential verifier. |
| verifiedAt | TIMESTAMPTZ | NULL |  | Verification time. |
| status | VARCHAR(20) | NOT NULL |  | PENDING, VERIFIED, EXPIRED, REVOKED. |
| UNIQUE(staffDeploymentId,specialtyId) | CONSTRAINT |  | UNIQUE | One specialty qualification row per deployment/specialty. |

### StaffDeployment  [TENANT | Staff deployment ]

Hospital-specific employment/deployment of a GlobalUser.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| staffDeploymentId | UUID | NOT NULL | PK | Deployment identifier. |
| userId | UUID | NOT NULL | FK GlobalUser.userId | Person deployed. |
| hospitalDepartmentId | UUID | NULL | Composite FK to HospitalDepartment | Department assignment. |
| jobTitleCode | VARCHAR(60) | NOT NULL |  | Canonical job title. |
| specialtyId | UUID | NULL | FK Specialty.specialtyId | Clinical specialty, where applicable. |
| employmentStatus | VARCHAR(24) | NOT NULL | CHECK | ACTIVE, ON_LEAVE, SUSPENDED, ENDED. |
| effectiveFrom | DATE | NOT NULL |  | Deployment start date. |
| effectiveTo | DATE | NULL |  | Deployment end date. |
| supervisorDeploymentId | UUID | NULL | FK StaffDeployment.staffDeploymentId | Local reporting line, if applicable. |

## Patient care

### Encounter  [TENANT | Patient care ]

One care episode at one hospital; patient history spans multiple encounters and hospitals.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| encounterId | UUID | NOT NULL | PK | Encounter identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Global patient. |
| encounterNumber | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,encounterNumber) | Human-readable local visit number. |
| encounterType | VARCHAR(12) | NOT NULL | CHECK ER, OPD, IPD | Original encounter type. |
| status | VARCHAR(24) | NOT NULL | CHECK EncounterStatus | OPEN, IN_PROGRESS, ADMITTED, REFERRED, DISPOSITIONED, CLOSED. |
| departmentId | UUID | NULL | Composite FK HospitalDepartment | Primary department. |
| openedAt | TIMESTAMPTZ | NOT NULL |  | Encounter start. |
| closedAt | TIMESTAMPTZ | NULL |  | Encounter closure. |
| sourceEncounterId | UUID | NULL | FK Encounter.encounterId | Origin encounter for linked follow-up/referral, if needed. |
| identityExceptionCode | VARCHAR(32) | NULL | CHECK approved exception | Temporary emergency identity exception marker. |

### EmergencyCase  [TENANT | Patient care ]

Emergency arrival and identity exception workflow; care must not wait for registration.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| emergencyCaseId | UUID | NOT NULL | PK | Emergency case identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Temporary or confirmed patient record. |
| encounterId | UUID | NOT NULL | FK Encounter.encounterId; UNIQUE | ER encounter. |
| identityState | VARCHAR(24) | NOT NULL | CHECK | KNOWN, UNKNOWN, PENDING_RECONCILIATION, VERIFIED. |
| arrivalMode | VARCHAR(24) | NOT NULL |  | WALK_IN, AMBULANCE, POLICE, TRANSFER, OTHER. |
| triageAcuity | VARCHAR(12) | NULL | CHECK approved acuity set | Clinical triage category. |
| arrivedAt | TIMESTAMPTZ | NOT NULL |  | Arrival timestamp. |
| stabilizedAt | TIMESTAMPTZ | NULL |  | Stabilization timestamp. |
| identityReconciledAt | TIMESTAMPTZ | NULL |  | Identity reconciliation timestamp. |

### ClinicalNote  [TENANT | Patient care ]

Signed clinical note attached to an encounter; amendments are separate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| clinicalNoteId | UUID | NOT NULL | PK | Clinical note identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| authorUserId | UUID | NOT NULL | FK GlobalUser.userId | Author. |
| noteTypeCode | VARCHAR(40) | NOT NULL |  | Consultation, progress, ER, discharge planning or approved type. |
| noteTextEncrypted | BYTEA | NOT NULL |  | Encrypted clinical narrative. |
| signedAt | TIMESTAMPTZ | NULL |  | Signature/finalization timestamp. |
| versionNumber | INT | NOT NULL | DEFAULT 1 | Version; amendment history separate. |
| status | VARCHAR(20) | NOT NULL | CHECK | DRAFT, SIGNED, AMENDED, VOIDED_WITH_REASON. |

### Diagnosis  [TENANT | Patient care ]

Coded diagnosis recorded for an encounter.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| diagnosisId | UUID | NOT NULL | PK | Diagnosis row identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Owning encounter. |
| codeSystem | VARCHAR(30) | NOT NULL |  | Approved terminology system. |
| diagnosisCode | VARCHAR(50) | NOT NULL |  | Code from configured terminology. |
| displayText | VARCHAR(250) | NOT NULL |  | Human-readable label. |
| clinicalStatus | VARCHAR(20) | NOT NULL |  | ACTIVE, RESOLVED, etc. per approved terminology. |
| recordedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Clinician recording diagnosis. |
| recordedAt | TIMESTAMPTZ | NOT NULL |  | Record time. |

### VitalObservation  [TENANT | Patient care ]

Time-stamped observations such as BP, temperature, pulse, weight and oxygen saturation.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| vitalObservationId | UUID | NOT NULL | PK | Observation identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient for patient timeline. |
| observationCode | VARCHAR(40) | NOT NULL |  | Canonical observation code. |
| valueNumeric | NUMERIC(14,4) | NULL |  | Numeric result. |
| valueText | VARCHAR(120) | NULL |  | Text result where appropriate. |
| unitCode | VARCHAR(24) | NULL |  | UCUM or approved unit. |
| observedAt | TIMESTAMPTZ | NOT NULL |  | Observation time. |
| observedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Observer. |

### Referral  [TENANT | Patient care ]

Referral to another department or hospital.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| referralId | UUID | NOT NULL | PK | Referral identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Source encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| targetHospitalId | UUID | NULL | FK Hospital.hospitalId | Target facility when cross-hospital. |
| targetDepartmentTemplateId | UUID | NULL | FK DepartmentTemplate.departmentTemplateId | Target service/department type; resolve the active target hospital department at destination. |
| referralType | VARCHAR(20) | NOT NULL |  | INTERNAL, EXTERNAL, EMERGENCY_TRANSFER. |
| clinicalReasonEncrypted | BYTEA | NOT NULL |  | Reason and clinical context. |
| urgencyCode | VARCHAR(20) | NOT NULL |  | Clinician-approved urgency. |
| status | VARCHAR(24) | NOT NULL | CHECK | REQUESTED, ACCEPTED, DECLINED, BOOKED, TRANSFERRED, COMPLETED, CANCELLED. |

### DischargeSummary  [TENANT | Patient care ]

Signed summary for encounter discharge; not deleted or overwritten.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dischargeSummaryId | UUID | NOT NULL | PK | Summary identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter; UNIQUE | Encounter discharge summary. |
| authorUserId | UUID | NOT NULL | FK GlobalUser.userId | Signing consultant. |
| summaryEncrypted | BYTEA | NOT NULL |  | Structured clinical summary payload. |
| signedAt | TIMESTAMPTZ | NOT NULL |  | Signature time. |
| followUpPlan | JSONB | NULL |  | Structured follow-up plan, versioned. |
| documentRef | VARCHAR(255) | NULL |  | Reference to generated document storage, if used. |

### ClinicalAmendment  [TENANT | Patient care ]

Append-only correction to a signed clinical record; target is a typed FK, never a free-form table/id pair.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| clinicalAmendmentId | UUID | NOT NULL | PK | Amendment identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| targetType | VARCHAR(32) | NOT NULL |  | CLINICAL_NOTE, DIAGNOSIS, VITAL_OBSERVATION, MEDICATION_ORDER, REFERRAL, DISCHARGE_SUMMARY. |
| clinicalNoteId | UUID | NULL | Composite FK ClinicalNote | Target when targetType=CLINICAL_NOTE. |
| diagnosisId | UUID | NULL | Composite FK Diagnosis | Target when targetType=DIAGNOSIS. |
| vitalObservationId | UUID | NULL | Composite FK VitalObservation | Target when targetType=VITAL_OBSERVATION. |
| medicationOrderId | UUID | NULL | Composite FK MedicationOrder | Target when targetType=MEDICATION_ORDER. |
| referralId | UUID | NULL | Composite FK Referral | Target when targetType=REFERRAL. |
| dischargeSummaryId | UUID | NULL | Composite FK DischargeSummary | Target when targetType=DISCHARGE_SUMMARY. |
| previousVersion | INT | NOT NULL |  | Version being amended. |
| amendmentTextEncrypted | BYTEA | NOT NULL |  | Correction/addendum and rationale. |
| reasonCode | VARCHAR(40) | NOT NULL |  | Approved reason code. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Authorized approver. |
| approvedAt | TIMESTAMPTZ | NOT NULL |  | Approval time. |
| CHECK(targetType matches exactly one typed FK) | CONSTRAINT |  | CHECK | Database constraint ensures exactly one selected target. |

### PatientAllergy  [GLOBAL | Patient care ]

Longitudinal patient allergy entry with source and review state.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientAllergyId | UUID | NOT NULL | PK | Allergy identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| substanceCode | VARCHAR(80) | NOT NULL |  | Substance code. |
| substanceDisplay | VARCHAR(160) | NOT NULL |  | Display name. |
| reactionEncrypted | BYTEA | NULL |  | Reaction narrative. |
| severityCode | VARCHAR(24) | NULL |  | Severity per approved clinical terminology. |
| verificationStatus | VARCHAR(20) | NOT NULL |  | UNCONFIRMED, CONFIRMED, REFUTED. |
| sourceHospitalId | UUID | NULL | FK Hospital.hospitalId | Source hospital. |
| sourceEncounterId | UUID | NULL | FK Encounter.encounterId | Source encounter. |
| recordedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Recorder. |

### EncounterCareTeamMember  [TENANT | Patient care ]

Links authorized staff to an encounter for care-purpose access.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| encounterCareTeamMemberId | UUID | NOT NULL | PK | Care team membership. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff deployment. |
| careRoleCode | VARCHAR(40) | NOT NULL |  | ATTENDING, CONSULTING, NURSING, OTHER. |
| validFrom | TIMESTAMPTZ | NOT NULL |  | Access start. |
| validTo | TIMESTAMPTZ | NULL |  | Access end. |
| assignedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Assigner. |

## Longitudinal patient view

### PatientClinicalSummary  [GLOBAL | Longitudinal patient view ]

Derived longitudinal summary across encounters; projection only, source records remain at owning hospitals.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| patientClinicalSummaryId | UUID | NOT NULL | PK | Projection identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId; UNIQUE | Patient. |
| summaryVersion | INT | NOT NULL |  | Projection version. |
| summaryPayload | JSONB | NOT NULL |  | Derived conditions/allergies/procedures/medication history with source references. |
| sourceWatermark | TIMESTAMPTZ | NULL |  | Latest source event included. |
| refreshedAt | TIMESTAMPTZ | NOT NULL |  | Last projection refresh. |
| projectionStatus | VARCHAR(20) | NOT NULL |  | CURRENT, STALE, REBUILD_REQUIRED. |

## Clinical access governance

### BreakGlassAccess  [GLOBAL | Clinical access governance ]

Temporary emergency clinical access with reason, scope, expiry and retrospective review.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| breakGlassAccessId | UUID | NOT NULL | PK | Break-glass session. |
| userId | UUID | NOT NULL | FK GlobalUser.userId | Clinician requesting access. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId | Hospital context. |
| reasonCode | VARCHAR(40) | NOT NULL |  | Approved emergency reason. |
| reasonText | TEXT | NOT NULL |  | Specific explanation. |
| startedAt | TIMESTAMPTZ | NOT NULL |  | Access start. |
| expiresAt | TIMESTAMPTZ | NOT NULL |  | Short expiry; maximum duration policy TBD. |
| reviewedByUserId | UUID | NULL | FK GlobalUser.userId | Retrospective reviewer. |
| reviewStatus | VARCHAR(20) | NOT NULL |  | PENDING_REVIEW, ACCEPTED, ESCALATED. |

# 5. OPD, Doctor Scheduling and Queue Data

### QueueInterruptionPolicy  [TENANT | OPD and queues ]

Configurable behavior when an emergency interrupts a shared OPD resource; 15-20 minutes is a reassessment interval, not a fixed maximum delay.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueInterruptionPolicyId | UUID | NOT NULL | PK | Policy. |
| policyCode | VARCHAR(50) | NOT NULL | UNIQUE(hospitalId,policyCode) | Policy identifier. |
| triggerCode | VARCHAR(30) | NOT NULL |  | ER_EMERGENCY, CODE_BLUE, OTHER_APPROVED. |
| reassessmentIntervalMinutes | INT | NOT NULL | CHECK > 0 | Approved interval; initial suggested interval 15-20 minutes, configurable. |
| affectedQueueTypes | JSONB | NOT NULL |  | Queue types that may be paused. |
| notifyPatients | BOOLEAN | NOT NULL | DEFAULT true | Send revised wait information. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Clinical/policy approver. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Effective date. |
| effectiveTo | TIMESTAMPTZ | NULL |  | End date. |

### DoctorSchedule  [TENANT | OPD and queues ]

Versioned clinician clinic/OPD/OT duty schedule; local roster pattern is configurable.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| doctorScheduleId | UUID | NOT NULL | PK | Schedule row. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Doctor deployment. |
| hospitalDepartmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Department. |
| scheduleType | VARCHAR(20) | NOT NULL |  | OPD, OT, ON_CALL, OTHER. |
| dayOfWeek | SMALLINT | NOT NULL | CHECK 1-7 | Weekday. |
| startTime | TIME | NOT NULL |  | Start time local to hospital. |
| endTime | TIME | NOT NULL |  | End time local to hospital. |
| effectiveFrom | DATE | NOT NULL |  | Start date. |
| effectiveTo | DATE | NULL |  | End date. |
| scheduleVersion | INT | NOT NULL |  | Version number. |

### DoctorCapacity  [TENANT | OPD and queues ]

Configurable approved workload capacity; values must be set by hospital policy, not guessed.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| doctorCapacityId | UUID | NOT NULL | PK | Capacity record. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Doctor. |
| hospitalDepartmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Service/department. |
| capacityType | VARCHAR(24) | NOT NULL |  | PATIENTS_PER_SESSION, CONSULTATION_MINUTES, DAILY_LIMIT. |
| capacityValue | NUMERIC(10,2) | NOT NULL | CHECK > 0 | Approved value. |
| effectiveFrom | DATE | NOT NULL |  | Effective date. |
| effectiveTo | DATE | NULL |  | End date. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Approver. |

### OPDAppointment  [TENANT | OPD and queues ]

Appointment for an encounter with a selected/recommended doctor.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| opdAppointmentId | UUID | NOT NULL | PK | Appointment identifier. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| encounterId | UUID | NULL | Composite FK Encounter | Encounter created when patient attends. |
| hospitalDepartmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Department. |
| staffDeploymentId | UUID | NULL | Composite FK StaffDeployment | Selected doctor; nullable until assigned. |
| scheduledStartAt | TIMESTAMPTZ | NOT NULL |  | Appointment start. |
| scheduledEndAt | TIMESTAMPTZ | NULL |  | Appointment end. |
| selectionMode | VARCHAR(20) | NOT NULL |  | PATIENT_CHOICE, SYSTEM_RECOMMENDED, STAFF_ASSISTED, FOLLOW_UP. |
| status | VARCHAR(24) | NOT NULL | CHECK | BOOKED, CONFIRMED, ARRIVED, IN_CONSULTATION, COMPLETED, NO_SHOW, CANCELLED, RESCHEDULED. |
| idempotencyKey | UUID | NOT NULL | UNIQUE(hospitalId,idempotencyKey) | Prevents duplicate booking on retry. |

### Queue  [TENANT | OPD and queues ]

Configurable departmental queue definition and priority policy.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueId | UUID | NOT NULL | PK | Queue identifier. |
| queueCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,queueCode) | Canonical hospital queue code. |
| name | VARCHAR(120) | NOT NULL |  | Display name. |
| queueType | VARCHAR(24) | NOT NULL |  | ER, OPD, LAB, RADIOLOGY, PHARMACY, BLOOD_BANK, OTHER. |
| priorityPolicyCode | VARCHAR(40) | NOT NULL |  | Configured priority policy. |
| noShowPolicy | JSONB | NULL |  | Approved recall/skip parameters. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Queue active status. |

### QueueCounter  [TENANT | OPD and queues ]

Durable token counter for hospital + queue + service date; PostgreSQL is source of truth.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueCounterId | UUID | NOT NULL | PK | Counter row. |
| queueId | UUID | NOT NULL | Composite FK Queue | Queue. |
| serviceDate | DATE | NOT NULL |  | Local service date. |
| lastTokenNumber | BIGINT | NOT NULL | CHECK >= 0 | Last committed token. |
| UNIQUE(queueId,serviceDate) | CONSTRAINT |  | UNIQUE | One sequence per queue/date. |

### QueueTicket  [TENANT | OPD and queues ]

Durable queue ticket. Redis is not authoritative for ticket/token data.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueTicketId | UUID | NOT NULL | PK | Ticket identifier. |
| queueId | UUID | NOT NULL | Composite FK Queue | Target queue. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| encounterId | UUID | NULL | Composite FK Encounter | Encounter when clinical queue. |
| opdAppointmentId | UUID | NULL | Composite FK OPDAppointment | Appointment if pre-booked. |
| serviceDate | DATE | NOT NULL |  | Queue service date. |
| tokenNumber | BIGINT | NOT NULL | UNIQUE(hospitalId,queueId,serviceDate,tokenNumber) | Durable token number. |
| priorityCode | VARCHAR(24) | NOT NULL |  | Priority derived from approved policy/clinical state. |
| state | VARCHAR(24) | NOT NULL | CHECK QueueTicketState | WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED, CLOSED. |
| idempotencyKey | UUID | NOT NULL | UNIQUE(hospitalId,idempotencyKey) | Duplicate check-in prevention. |
| issuedAt | TIMESTAMPTZ | NOT NULL |  | Token creation time. |
| closedAt | TIMESTAMPTZ | NULL |  | Closure time. |

### QueueEvent  [TENANT | OPD and queues ]

Append-only queue state transition history.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueEventId | UUID | NOT NULL | PK | Event identifier. |
| queueTicketId | UUID | NOT NULL | Composite FK QueueTicket | Ticket. |
| fromState | VARCHAR(24) | NULL |  | Previous state. |
| toState | VARCHAR(24) | NOT NULL |  | New state. |
| actionCode | VARCHAR(40) | NOT NULL |  | CALL, SKIP, RECALL, SUSPEND, RESUME, SERVE, CANCEL, PRIORITY_CHANGE. |
| reasonCode | VARCHAR(40) | NULL |  | Required for override/reassignment/cancel where policy says. |
| actorUserId | UUID | NULL | FK GlobalUser.userId | Actor; system jobs may be service account. |
| occurredAt | TIMESTAMPTZ | NOT NULL |  | Event time. |

### QueueAllocationDecision  [TENANT | OPD and queues ]

Auditable record of doctor recommendation and capacity-aware allocation.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| queueAllocationDecisionId | UUID | NOT NULL | PK | Allocation decision. |
| queueTicketId | UUID | NOT NULL | Composite FK QueueTicket | Queue ticket. |
| candidateStaffDeploymentIds | JSONB | NOT NULL |  | Eligible candidates and capacity snapshot; data schema versioned. |
| selectedStaffDeploymentId | UUID | NULL | Composite FK StaffDeployment | Doctor allocated. |
| selectionMode | VARCHAR(24) | NOT NULL |  | PATIENT_SELECTED, RECOMMENDED, MANUAL_OVERRIDE. |
| decisionReason | TEXT | NULL |  | Explanation when manual override or patient-specific request. |
| decidedAt | TIMESTAMPTZ | NOT NULL |  | Decision timestamp. |

# 6. Laboratory and Radiology Data

## Laboratory

### LaboratoryTest  [TENANT | Laboratory ]

Hospital-enabled laboratory test catalogue and direct-access eligibility.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| laboratoryTestId | UUID | NOT NULL | PK | Test identifier. |
| testCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,testCode) | Local canonical code mapped to terminology. |
| name | VARCHAR(160) | NOT NULL |  | Test name. |
| specimenTypeCode | VARCHAR(40) | NULL |  | Required specimen type. |
| requiresOrder | BOOLEAN | NOT NULL | DEFAULT true | False only for a clinically approved direct-access test. |
| directAccessApprovalRef | VARCHAR(100) | NULL |  | Approval/policy reference for direct-access service. |
| turnaroundTargetMinutes | INT | NULL |  | Approved operational target; TBD per test. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Service availability. |

### LaboratoryOrder  [TENANT | Laboratory ]

Electronic order linked to encounter; direct-access orders carry approved basis.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| laboratoryOrderId | UUID | NOT NULL | PK | Order identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| laboratoryTestId | UUID | NOT NULL | Composite FK LaboratoryTest | Requested test. |
| orderedByUserId | UUID | NULL | FK GlobalUser.userId | Ordering clinician; null only for configured direct-access pathway. |
| orderSource | VARCHAR(24) | NOT NULL |  | CLINICIAN, APPROVED_DIRECT_ACCESS, ER_PROTOCOL. |
| priorityCode | VARCHAR(24) | NOT NULL |  | STAT, URGENT, INPATIENT, ROUTINE per approved policy. |
| status | VARCHAR(24) | NOT NULL |  | ORDERED, IN_PROGRESS, RESULT_ENTERED, VERIFIED, RELEASED, CANCELLED. |
| orderedAt | TIMESTAMPTZ | NOT NULL |  | Order timestamp. |

### Specimen  [TENANT | Laboratory ]

Specimen identity, barcode and lifecycle from collection to rejection/release.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| specimenId | UUID | NOT NULL | PK | Specimen identifier. |
| laboratoryOrderId | UUID | NOT NULL | Composite FK LaboratoryOrder | Order. |
| specimenBarcode | VARCHAR(100) | NOT NULL | UNIQUE(hospitalId,specimenBarcode) | Barcode printed/scanned. |
| specimenTypeCode | VARCHAR(40) | NOT NULL |  | Blood, urine, tissue, etc. from catalogue. |
| collectedAt | TIMESTAMPTZ | NULL |  | Collection time. |
| collectedByUserId | UUID | NULL | FK GlobalUser.userId | Collector. |
| receivedAt | TIMESTAMPTZ | NULL |  | Lab receipt time. |
| status | VARCHAR(28) | NOT NULL | CHECK SpecimenState | ORDERED, COLLECTED, RECEIVED, IN_PROCESS, REJECTED, RECOLLECTION_REQUIRED, COMPLETED, CANCELLED. |
| rejectionReasonCode | VARCHAR(40) | NULL |  | Required when rejected. |

### LabWorklistItem  [TENANT | Laboratory ]

Worklist task/assignment for processing a specimen/order.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| labWorklistItemId | UUID | NOT NULL | PK | Worklist row. |
| laboratoryOrderId | UUID | NOT NULL | Composite FK LaboratoryOrder | Order. |
| specimenId | UUID | NULL | Composite FK Specimen | Specimen where applicable. |
| workstationCode | VARCHAR(50) | NULL |  | Instrument/bench/station. |
| assignedToUserId | UUID | NULL | FK GlobalUser.userId | Assigned technician. |
| priorityRank | INT | NOT NULL |  | Computed from approved priority policy. |
| status | VARCHAR(24) | NOT NULL |  | PENDING, ASSIGNED, PROCESSING, WAITING_VERIFICATION, COMPLETED. |
| startedAt | TIMESTAMPTZ | NULL |  | Processing start. |
| completedAt | TIMESTAMPTZ | NULL |  | Processing complete. |

### LabResult  [TENANT | Laboratory ]

Structured and/or narrative result for a test order.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| labResultId | UUID | NOT NULL | PK | Result identifier. |
| laboratoryOrderId | UUID | NOT NULL | Composite FK LaboratoryOrder | Order. |
| specimenId | UUID | NULL | Composite FK Specimen | Specimen. |
| resultPayload | JSONB | NOT NULL |  | Versioned structured analyte/result payload; analyte schema TBD by lab. |
| abnormalFlag | BOOLEAN | NOT NULL | DEFAULT false | Abnormal indicator. |
| criticalFlag | BOOLEAN | NOT NULL | DEFAULT false | Critical indicator. |
| enteredByUserId | UUID | NOT NULL | FK GlobalUser.userId | Result entrant. |
| enteredAt | TIMESTAMPTZ | NOT NULL |  | Entry time. |
| verifiedAt | TIMESTAMPTZ | NULL |  | Verification time. |
| releasedAt | TIMESTAMPTZ | NULL |  | Patient-visible release time. |

### ResultVerification  [TENANT | Laboratory ]

Verification/approval record; verifier must be distinct where policy requires.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| resultVerificationId | UUID | NOT NULL | PK | Verification identifier. |
| labResultId | UUID | NOT NULL | Composite FK LabResult | Result. |
| verifierUserId | UUID | NOT NULL | FK GlobalUser.userId | Authorized verifier. |
| decision | VARCHAR(20) | NOT NULL |  | APPROVED, REJECTED, RETURN_FOR_CORRECTION. |
| comment | TEXT | NULL |  | Verification note. |
| verifiedAt | TIMESTAMPTZ | NOT NULL |  | Decision time. |

### CriticalResultAlert  [TENANT | Laboratory ]

Tracks acknowledgement and escalation of critical laboratory results.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| criticalResultAlertId | UUID | NOT NULL | PK | Alert identifier. |
| labResultId | UUID | NOT NULL | Composite FK LabResult | Critical result. |
| recipientUserId | UUID | NULL | FK GlobalUser.userId | Responsible clinician/user. |
| alertLevel | VARCHAR(20) | NOT NULL |  | Configured criticality. |
| acknowledgedAt | TIMESTAMPTZ | NULL |  | Acknowledgement time. |
| escalatedAt | TIMESTAMPTZ | NULL |  | Escalation time. |
| status | VARCHAR(20) | NOT NULL |  | PENDING, ACKNOWLEDGED, ESCALATED, CLOSED. |

## Radiology

### ImagingProcedureCatalog  [TENANT | Radiology ]

Hospital-enabled imaging study catalogue with preparation and direct-access policy.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingProcedureCatalogId | UUID | NOT NULL | PK | Procedure catalogue row. |
| procedureCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,procedureCode) | Study code. |
| name | VARCHAR(160) | NOT NULL |  | Study name. |
| modalityCode | VARCHAR(24) | NOT NULL |  | XRAY, ULTRASOUND, FLUOROSCOPY, CT, MRI. |
| requiresClinicianOrder | BOOLEAN | NOT NULL | DEFAULT true | Default authorization requirement. |
| directAccessAllowed | BOOLEAN | NOT NULL | DEFAULT false | Only if formally approved. |
| directAccessApprovalRef | VARCHAR(100) | NULL |  | Clinical governance approval. |
| preparationPolicyRef | VARCHAR(100) | NULL |  | Preparation protocol reference. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Availability. |

### ImagingResource  [TENANT | Radiology ]

Imaging machine/room resource; capability and maintenance state are distinct.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingResourceId | UUID | NOT NULL | PK | Resource ID. |
| resourceCode | VARCHAR(50) | NOT NULL | UNIQUE(hospitalId,resourceCode) | Machine/room code. |
| modalityCode | VARCHAR(24) | NOT NULL |  | XRAY, ULTRASOUND, FLUOROSCOPY, CT, MRI. |
| displayName | VARCHAR(150) | NOT NULL |  | Machine name. |
| departmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Owning department. |
| assetId | UUID | NULL | Composite FK Asset | Maintainable imaging machine asset. |
| operationalStatus | VARCHAR(24) | NOT NULL |  | ACTIVE, OUT_OF_SERVICE, MAINTENANCE, RETIRED. |
| maintenanceHold | BOOLEAN | NOT NULL | DEFAULT false | Maintenance reservation/lock state. |

### ImagingOrder  [TENANT | Radiology ]

Electronic imaging order; approval/direct-access basis and urgency are explicit.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingOrderId | UUID | NOT NULL | PK | Order identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| modalityCode | VARCHAR(24) | NOT NULL |  | XRAY, ULTRASOUND, FLUOROSCOPY, CT, MRI. |
| procedureCode | VARCHAR(60) | NOT NULL |  | Configured study code. |
| orderedByUserId | UUID | NULL | FK GlobalUser.userId | Ordering clinician. |
| orderSource | VARCHAR(24) | NOT NULL |  | CLINICIAN, APPROVED_DIRECT_ACCESS, ER_PROTOCOL. |
| priorityCode | VARCHAR(24) | NOT NULL |  | STAT, URGENT, INPATIENT, ROUTINE. |
| clinicalIndicationEncrypted | BYTEA | NULL |  | Indication and safety context. |
| status | VARCHAR(24) | NOT NULL |  | ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED, REPORT_PENDING, REPORTED, RELEASED, CANCELLED. |

### ImagingAppointment  [TENANT | Radiology ]

Appointment slot for imaging that requires scheduled capacity.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingAppointmentId | UUID | NOT NULL | PK | Appointment. |
| imagingOrderId | UUID | NOT NULL | Composite FK ImagingOrder | Order. |
| imagingResourceId | UUID | NOT NULL | Composite FK ImagingResource | Machine/room. |
| scheduledStartAt | TIMESTAMPTZ | NOT NULL |  | Start. |
| scheduledEndAt | TIMESTAMPTZ | NOT NULL |  | End. |
| preparationStatus | VARCHAR(24) | NOT NULL |  | NOT_REQUIRED, INSTRUCTIONS_SENT, CONFIRMED, NOT_READY. |
| status | VARCHAR(24) | NOT NULL |  | BOOKED, CONFIRMED, ARRIVED, COMPLETED, NO_SHOW, CANCELLED, RESCHEDULED. |

### ImagingStudy  [TENANT | Radiology ]

Study metadata and PACS identifiers; images remain in PACS.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingStudyId | UUID | NOT NULL | PK | Study row. |
| imagingOrderId | UUID | NOT NULL | Composite FK ImagingOrder | Order. |
| accessionNumber | VARCHAR(80) | NOT NULL | UNIQUE(hospitalId,accessionNumber) | Study accession. |
| pacsStudyUid | VARCHAR(128) | NULL | UNIQUE where supplied | DICOM Study Instance UID/reference. |
| performedAt | TIMESTAMPTZ | NULL |  | Study performed time. |
| performedByUserId | UUID | NULL | FK GlobalUser.userId | Technologist. |
| pacsStatus | VARCHAR(24) | NOT NULL |  | NOT_SENT, SENT, RECEIVED, FAILED, UNAVAILABLE. |
| status | VARCHAR(24) | NOT NULL |  | SCHEDULED, ACQUIRED, REPORT_PENDING, REPORTED, CANCELLED. |

### RadiologyReport  [TENANT | Radiology ]

Radiologist report linked to imaging study and encounter.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| radiologyReportId | UUID | NOT NULL | PK | Report identifier. |
| imagingStudyId | UUID | NOT NULL | Composite FK ImagingStudy | Study. |
| radiologistUserId | UUID | NOT NULL | FK GlobalUser.userId | Reporting radiologist. |
| reportTextEncrypted | BYTEA | NOT NULL |  | Report narrative. |
| impressionEncrypted | BYTEA | NULL |  | Impression. |
| criticalFlag | BOOLEAN | NOT NULL | DEFAULT false | Critical finding flag. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, SIGNED, AMENDED, RELEASED. |
| signedAt | TIMESTAMPTZ | NULL |  | Signature time. |
| releasedAt | TIMESTAMPTZ | NULL |  | Patient-visible release time. |

### ReportAmendment  [TENANT | Radiology ]

Append-only amendment to a signed radiology report.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| reportAmendmentId | UUID | NOT NULL | PK | Amendment identifier. |
| radiologyReportId | UUID | NOT NULL | Composite FK RadiologyReport | Report. |
| previousVersion | INT | NOT NULL |  | Original report version. |
| amendmentTextEncrypted | BYTEA | NOT NULL |  | Amendment/addendum. |
| reasonCode | VARCHAR(40) | NOT NULL |  | Approved reason. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Approver. |
| amendedAt | TIMESTAMPTZ | NOT NULL |  | Amendment time. |

### CriticalImagingAlert  [TENANT | Radiology ]

Critical imaging finding acknowledgement and escalation.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| criticalImagingAlertId | UUID | NOT NULL | PK | Alert identifier. |
| radiologyReportId | UUID | NOT NULL | Composite FK RadiologyReport | Report. |
| recipientUserId | UUID | NULL | FK GlobalUser.userId | Recipient. |
| status | VARCHAR(20) | NOT NULL |  | PENDING, ACKNOWLEDGED, ESCALATED, CLOSED. |
| acknowledgedAt | TIMESTAMPTZ | NULL |  | Acknowledgement. |
| escalatedAt | TIMESTAMPTZ | NULL |  | Escalation. |

### ImagingAvailability  [TENANT | Radiology ]

Published availability windows for each imaging resource.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| imagingAvailabilityId | UUID | NOT NULL | PK | Availability. |
| imagingResourceId | UUID | NOT NULL | Composite FK ImagingResource | Resource. |
| startAt | TIMESTAMPTZ | NOT NULL |  | Window start. |
| endAt | TIMESTAMPTZ | NOT NULL |  | Window end. |
| availabilityType | VARCHAR(24) | NOT NULL |  | OPEN, RESERVED_FOR_INPATIENT, MAINTENANCE, CLOSED. |
| scheduleVersion | INT | NOT NULL |  | Published schedule version. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |

# 7. IPD, Beds, OT and Surgical Scheduling Data

## IPD and beds

### Ward  [TENANT | IPD and beds ]

Hospital ward configuration and bed-class information.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| wardId | UUID | NOT NULL | PK | Ward identifier. |
| wardCode | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,wardCode) | Ward code. |
| name | VARCHAR(120) | NOT NULL |  | Ward name. |
| wardClassCode | VARCHAR(24) | NOT NULL |  | GENERAL, ICU, CCU, NICU, HDU, OBSERVATION, BURN or approved class. |
| departmentId | UUID | NULL | Composite FK HospitalDepartment | Responsible department. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Operational availability. |

### Bed  [TENANT | IPD and beds ]

Physical bed resource; maintenanceHold is independent from clinical operational state.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| bedId | UUID | NOT NULL | PK | Bed identifier. |
| wardId | UUID | NOT NULL | Composite FK Ward | Ward. |
| bedCode | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,bedCode) | Bed label. |
| bedClassCode | VARCHAR(24) | NOT NULL |  | Bed type/class. |
| operationalStatus | VARCHAR(20) | NOT NULL |  | AVAILABLE, OCCUPIED, CLEANING, RESERVED, OUT_OF_SERVICE. |
| maintenanceHold | BOOLEAN | NOT NULL | DEFAULT false | Maintenance lock independent of operationalStatus. |
| isolationCapability | BOOLEAN | NOT NULL | DEFAULT false | Configured capability flag. |
| assetId | UUID | NULL | Composite FK Asset | Maintainable bed asset, if applicable. |

### Admission  [TENANT | IPD and beds ]

Admission episode linked to the source encounter; does not own a single permanent bedId.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| admissionId | UUID | NOT NULL | PK | Admission identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter; UNIQUE where one admission per source encounter | Source encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| consultantDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Responsible consultant. |
| admissionStatus | VARCHAR(24) | NOT NULL |  | REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED, TRANSFERRED, DISCHARGED, CANCELLED. |
| requestedBedClassCode | VARCHAR(24) | NOT NULL |  | Required bed class. |
| admittedAt | TIMESTAMPTZ | NULL |  | Admission time. |
| dischargedAt | TIMESTAMPTZ | NULL |  | Discharge time. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Consultant/authorized approver. |

### BedAssignment  [TENANT | IPD and beds ]

Historical occupancy allocation; only one ACTIVE assignment per bed.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| bedAssignmentId | UUID | NOT NULL | PK | Assignment identifier. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| bedId | UUID | NOT NULL | Composite FK Bed | Bed. |
| assignedAt | TIMESTAMPTZ | NOT NULL |  | Assignment time. |
| releasedAt | TIMESTAMPTZ | NULL |  | Release time. |
| assignmentStatus | VARCHAR(16) | NOT NULL | CHECK ACTIVE, RELEASED, CANCELLED | Assignment state. |
| assignedByUserId | UUID | NULL | FK GlobalUser.userId | Allocator/authorized actor. |
| releaseReasonCode | VARCHAR(40) | NULL |  | Discharge, transfer, bed reconfiguration, etc. |

### WardTransfer  [TENANT | IPD and beds ]

Patient transfer between beds/wards with history.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| wardTransferId | UUID | NOT NULL | PK | Transfer identifier. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| fromBedAssignmentId | UUID | NULL | Composite FK BedAssignment | Previous bed assignment. |
| toBedAssignmentId | UUID | NOT NULL | Composite FK BedAssignment | New bed assignment. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver where required. |
| reasonCode | VARCHAR(40) | NOT NULL |  | Transfer reason. |
| transferredAt | TIMESTAMPTZ | NOT NULL |  | Transfer time. |

### HousekeepingTask  [TENANT | IPD and beds ]

Bed/ward/theatre/room cleaning and release verification task; typed resource links avoid unconstrained polymorphic IDs.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| housekeepingTaskId | UUID | NOT NULL | PK | Task identifier. |
| targetType | VARCHAR(24) | NOT NULL |  | BED, WARD, THEATRE, ROOM, OTHER. |
| bedId | UUID | NULL | Composite FK Bed | Bed target. |
| wardId | UUID | NULL | Composite FK Ward | Ward target. |
| otTheatreId | UUID | NULL | Composite FK OtTheatre | Theatre target. |
| roomCode | VARCHAR(50) | NULL |  | Room code when separately registered. |
| taskType | VARCHAR(30) | NOT NULL |  | TURNOVER, TERMINAL_CLEAN, ROUTINE, BIOHAZARD. |
| status | VARCHAR(24) | NOT NULL |  | OPEN, ASSIGNED, IN_PROGRESS, AWAITING_VERIFICATION, VERIFIED, CANCELLED. |
| assignedToUserId | UUID | NULL | FK GlobalUser.userId | Housekeeping worker. |
| verifiedByUserId | UUID | NULL | FK GlobalUser.userId | Verifier. |
| completedAt | TIMESTAMPTZ | NULL |  | Completion time. |
| CHECK(targetType matches exactly one target) | CONSTRAINT |  | CHECK | Enforce target-type consistency in database. |

## OT and surgery

### OtTheatre  [TENANT | OT and surgery ]

Operating theatre registry; operational status and maintenance hold are separate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| otTheatreId | UUID | NOT NULL | PK | Theatre identifier. |
| theatreCode | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,theatreCode) | Theatre code. |
| name | VARCHAR(120) | NOT NULL |  | Theatre name. |
| specialtyCapability | JSONB | NULL |  | Configured specialties/procedures. |
| operationalStatus | VARCHAR(24) | NOT NULL |  | ACTIVE, OUT_OF_SERVICE, RESERVED, RETIRED. |
| maintenanceHold | BOOLEAN | NOT NULL | DEFAULT false | Maintenance lock. |
| assetId | UUID | NULL | Composite FK Asset | Maintainable theatre asset. |
| departmentId | UUID | NULL | Composite FK HospitalDepartment | Owning department. |

### OtSession  [TENANT | OT and surgery ]

Theatre operating session with configured start/end and published schedule version.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| otSessionId | UUID | NOT NULL | PK | Session identifier. |
| otTheatreId | UUID | NOT NULL | Composite FK OtTheatre | Theatre. |
| scheduleVersionId | UUID | NOT NULL | Composite FK ScheduleVersion | Schedule version. |
| startAt | TIMESTAMPTZ | NOT NULL |  | Session start. |
| endAt | TIMESTAMPTZ | NOT NULL |  | Session end. |
| sessionType | VARCHAR(24) | NOT NULL |  | ELECTIVE, EMERGENCY_STANDBY, SPECIAL_LIST, OTHER. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, PUBLISHED, BLOCKED, COMPLETED, CANCELLED. |

### SurgicalRequest  [TENANT | OT and surgery ]

Clinician-requested procedure requiring clinical assessment and waiting-list placement.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| surgicalRequestId | UUID | NOT NULL | PK | Request identifier. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission episode. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| procedureCode | VARCHAR(60) | NOT NULL |  | Approved procedure catalogue code. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Consultant requesting surgery. |
| clinicalUrgencyCode | VARCHAR(24) | NOT NULL |  | Approved clinical urgency classification. |
| readinessStatus | VARCHAR(24) | NOT NULL |  | AWAITING_ASSESSMENT, READY, NEEDS_OPTIMIZATION, ON_HOLD. |
| requestedAt | TIMESTAMPTZ | NOT NULL |  | Waiting-list entry time. |
| status | VARCHAR(24) | NOT NULL |  | REQUESTED, APPROVED, WAITLISTED, SCHEDULED, COMPLETED, CANCELLED. |

### SurgicalWaitingListEntry  [TENANT | OT and surgery ]

Auditable elective/urgent surgery waiting-list position based on approved rules.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| surgicalWaitingListEntryId | UUID | NOT NULL | PK | Waiting-list entry. |
| surgicalRequestId | UUID | NOT NULL | Composite FK SurgicalRequest; UNIQUE | Surgical request. |
| priorityBand | VARCHAR(24) | NOT NULL |  | Approved urgency band. |
| priorityScore | NUMERIC(10,3) | NULL |  | Computed only by approved published algorithm. |
| waitingSince | TIMESTAMPTZ | NOT NULL |  | Original waiting start; never silently reset. |
| latestSuitableDate | DATE | NULL |  | Date used for wait-time metrics. |
| queuePositionSnapshot | INT | NULL |  | Auditable published position snapshot. |
| status | VARCHAR(24) | NOT NULL |  | WAITING, OFFERED, SCHEDULED, ON_HOLD, CANCELLED, COMPLETED. |

### OtProcedure  [TENANT | OT and surgery ]

Booked/performed surgical procedure. Reservation integrity prevents resource conflicts.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| otProcedureId | UUID | NOT NULL | PK | Procedure record. |
| surgicalRequestId | UUID | NOT NULL | Composite FK SurgicalRequest | Source request. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| otSessionId | UUID | NOT NULL | Composite FK OtSession | Session. |
| otTheatreId | UUID | NOT NULL | Composite FK OtTheatre | Theatre. |
| surgeonDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Lead surgeon. |
| scheduledStartAt | TIMESTAMPTZ | NOT NULL |  | Scheduled start. |
| plannedMinutes | INT | NOT NULL | CHECK > 0 | Duration estimate; algorithm/config policy TBD. |
| actualStartAt | TIMESTAMPTZ | NULL |  | Actual start. |
| actualEndAt | TIMESTAMPTZ | NULL |  | Actual end. |
| status | VARCHAR(24) | NOT NULL |  | SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED, POSTPONED. |

### ResourceReservation  [TENANT | OT and surgery ]

Typed transactional reservation for surgeon/staff, theatre, equipment, recovery or required bed class. Exactly one target column is populated.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| resourceReservationId | UUID | NOT NULL | PK | Reservation. |
| reservationGroupId | UUID | NOT NULL | INDEX | Groups all reservations for one case. |
| otProcedureId | UUID | NOT NULL | Composite FK OtProcedure | Procedure. |
| targetType | VARCHAR(24) | NOT NULL |  | STAFF, THEATRE, ASSET, RECOVERY_SLOT, BED_CLASS. |
| staffDeploymentId | UUID | NULL | Composite FK StaffDeployment | Staff target when targetType=STAFF. |
| otTheatreId | UUID | NULL | Composite FK OtTheatre | Theatre target when targetType=THEATRE. |
| assetId | UUID | NULL | Composite FK Asset | Equipment target when targetType=ASSET. |
| recoverySlotId | UUID | NULL | Composite FK RecoverySlot | Recovery target when targetType=RECOVERY_SLOT. |
| bedClassCode | VARCHAR(24) | NULL |  | Required bed class when targetType=BED_CLASS. |
| startAt | TIMESTAMPTZ | NOT NULL |  | Reserved start. |
| endAt | TIMESTAMPTZ | NOT NULL |  | Reserved end. |
| status | VARCHAR(16) | NOT NULL |  | HELD, CONFIRMED, RELEASED, CANCELLED. |
| idempotencyKey | UUID | NOT NULL | UNIQUE(hospitalId,idempotencyKey) | Double-booking/retry protection. |
| CHECK(targetType matches exactly one target) | CONSTRAINT |  | CHECK | Enforce target-type consistency in database. |

### RecoverySlot  [TENANT | OT and surgery ]

Post-anaesthesia recovery capacity slot.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| recoverySlotId | UUID | NOT NULL | PK | Recovery slot. |
| resourceCode | VARCHAR(40) | NOT NULL |  | PACU bay/slot. |
| otProcedureId | UUID | NULL | Composite FK OtProcedure | Linked procedure. |
| startAt | TIMESTAMPTZ | NOT NULL |  | Start. |
| endAt | TIMESTAMPTZ | NOT NULL |  | End. |
| status | VARCHAR(20) | NOT NULL |  | AVAILABLE, HELD, OCCUPIED, CLEANING, BLOCKED. |
| maintenanceHold | BOOLEAN | NOT NULL | DEFAULT false | Maintenance lock. |

### ScheduleVersion  [GLOBAL | OT and surgery ]

Versioned schedule policy/config; applicability is explicit and approvals are auditable.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| scheduleVersionId | UUID | NOT NULL | PK | Schedule version. |
| scopeType | VARCHAR(16) | NOT NULL |  | PROVINCE or HOSPITAL. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Required only for hospital scope. |
| versionNumber | INT | NOT NULL |  | Monotonic version in scope. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Effective date/time. |
| effectiveTo | TIMESTAMPTZ | NULL |  | End date/time. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, PENDING_APPROVAL, APPROVED, PUBLISHED, SUPERSEDED. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| configuration | JSONB | NOT NULL |  | Versioned config with schemaVersion. |

### ScheduleChange  [GLOBAL | OT and surgery ]

Change proposal and audit trail for schedule changes with appointment impact.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| scheduleChangeId | UUID | NOT NULL | PK | Change request. |
| scheduleVersionId | UUID | NOT NULL | FK ScheduleVersion.scheduleVersionId | Affected version. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| reason | TEXT | NOT NULL |  | Mandatory business reason. |
| effectiveAt | TIMESTAMPTZ | NOT NULL |  | Effective time. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| impactAssessment | JSONB | NULL |  | Affected doctors, sessions, cases and notifications. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, APPROVED, REJECTED, IMPLEMENTED, CANCELLED. |

# 8. Pharmacy, Stores and CSSD Data

## Pharmacy and stores

### Medicine  [GLOBAL | Pharmacy and stores ]

Canonical medicine catalogue; hospital formulary controls local availability.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| medicineId | UUID | NOT NULL | PK | Medicine identifier. |
| medicineCode | VARCHAR(60) | NOT NULL | UNIQUE | Canonical medicine code. |
| genericName | VARCHAR(180) | NOT NULL |  | Generic name. |
| strength | VARCHAR(80) | NOT NULL |  | Strength. |
| dosageForm | VARCHAR(50) | NOT NULL |  | Tablet, capsule, injection, etc. |
| routeCode | VARCHAR(30) | NULL |  | Approved route. |
| activeIngredientCode | VARCHAR(80) | NULL |  | Ingredient mapping. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Catalogue availability. |

### FormularyItem  [TENANT | Pharmacy and stores ]

Hospital-enabled formulary item and local restrictions.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| formularyItemId | UUID | NOT NULL | PK | Formulary row. |
| medicineId | UUID | NOT NULL | FK Medicine.medicineId | Medicine. |
| formularyStatus | VARCHAR(20) | NOT NULL |  | ACTIVE, RESTRICTED, NON_FORMULARY, RETIRED. |
| requiresPrescription | BOOLEAN | NOT NULL | DEFAULT true | Prescription requirement. |
| restrictedUsePolicyRef | VARCHAR(100) | NULL |  | Approved policy reference. |
| isAvailable | BOOLEAN | NOT NULL | DEFAULT true | Local availability. |

### PharmacyLocation  [TENANT | Pharmacy and stores ]

Central pharmacy, ward sub-pharmacy or store location.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| pharmacyLocationId | UUID | NOT NULL | PK | Location. |
| locationCode | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,locationCode) | Location code. |
| name | VARCHAR(120) | NOT NULL |  | Location name. |
| locationType | VARCHAR(24) | NOT NULL |  | CENTRAL, WARD_SUBPHARMACY, EMERGENCY, STORE. |
| parentLocationId | UUID | NULL | Composite FK PharmacyLocation | Parent store. |
| isActive | BOOLEAN | NOT NULL | DEFAULT true | Availability. |

### PharmacyStockBatch  [TENANT | Pharmacy and stores ]

Batch-level stock with expiry, quantity and traceability.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| pharmacyStockBatchId | UUID | NOT NULL | PK | Batch identifier. |
| pharmacyLocationId | UUID | NOT NULL | Composite FK PharmacyLocation | Location. |
| medicineId | UUID | NOT NULL | FK Medicine.medicineId | Medicine. |
| batchNumber | VARCHAR(80) | NOT NULL |  | Manufacturer batch. |
| expiryDate | DATE | NOT NULL |  | Expiry. |
| quantityOnHand | NUMERIC(14,3) | NOT NULL | CHECK >= 0 | Current balance projection from ledger. |
| unitOfMeasureCode | VARCHAR(24) | NOT NULL |  | Approved unit. |
| UNIQUE(hospitalId,pharmacyLocationId,medicineId,batchNumber) | CONSTRAINT |  | UNIQUE | Batch uniqueness at location. |

### StockLedger  [TENANT | Pharmacy and stores ]

Immutable inventory movement ledger; stock balance is derived/reconciled.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| stockLedgerId | UUID | NOT NULL | PK | Movement identifier. |
| pharmacyStockBatchId | UUID | NOT NULL | Composite FK PharmacyStockBatch | Batch. |
| movementType | VARCHAR(24) | NOT NULL |  | RECEIPT, DISPENSE, TRANSFER_OUT, TRANSFER_IN, RETURN, ADJUSTMENT, EXPIRY, WASTAGE. |
| quantityDelta | NUMERIC(14,3) | NOT NULL | Non-zero | Positive/negative stock movement. |
| sourceType | VARCHAR(40) | NOT NULL |  | Source business object type. |
| sourceId | UUID | NOT NULL |  | Source record id. |
| reasonCode | VARCHAR(40) | NULL |  | Mandatory for adjustment/wastage/return. |
| postedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Poster. |
| postedAt | TIMESTAMPTZ | NOT NULL |  | Posting time. |

### StockTransfer  [TENANT | Pharmacy and stores ]

Hospital-internal stock transfer between locations; inter-hospital transfer requires separately approved workflow.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| stockTransferId | UUID | NOT NULL | PK | Transfer. |
| fromLocationId | UUID | NOT NULL | Composite FK PharmacyLocation | Source. |
| toLocationId | UUID | NOT NULL | Composite FK PharmacyLocation | Destination. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, APPROVED, PICKED, IN_TRANSIT, RECEIVED, CANCELLED. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| dispatchedAt | TIMESTAMPTZ | NULL |  | Dispatch time. |
| receivedAt | TIMESTAMPTZ | NULL |  | Receipt time. |

### MedicationOrder  [TENANT | Pharmacy and stores ]

Electronic prescription at encounter level; dispensing links to order lines.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| medicationOrderId | UUID | NOT NULL | PK | Prescription identifier. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| prescriberUserId | UUID | NOT NULL | FK GlobalUser.userId | Prescriber. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, SIGNED, PARTIALLY_DISPENSED, DISPENSED, CANCELLED. |
| signedAt | TIMESTAMPTZ | NULL |  | Signing time. |
| clinicalNoteRef | UUID | NULL | FK ClinicalNote.clinicalNoteId | Associated note. |

### MedicationOrderLine  [TENANT | Pharmacy and stores ]

One prescribed medicine and dosing instruction.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| medicationOrderLineId | UUID | NOT NULL | PK | Prescription line. |
| medicationOrderId | UUID | NOT NULL | Composite FK MedicationOrder | Parent order. |
| medicineId | UUID | NOT NULL | FK Medicine.medicineId | Medicine. |
| doseText | VARCHAR(120) | NOT NULL |  | Dose as prescribed. |
| routeCode | VARCHAR(30) | NOT NULL |  | Route. |
| frequencyCode | VARCHAR(40) | NOT NULL |  | Frequency. |
| durationDays | INT | NULL | CHECK > 0 | Duration if specified. |
| quantityPrescribed | NUMERIC(14,3) | NOT NULL | CHECK > 0 | Quantity prescribed. |
| instructionsEncrypted | BYTEA | NULL |  | Patient-specific instructions. |

### Dispense  [TENANT | Pharmacy and stores ]

Dispensing event; pharmacy completion is separate from queue ticket status.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dispenseId | UUID | NOT NULL | PK | Dispense event. |
| medicationOrderId | UUID | NOT NULL | Composite FK MedicationOrder | Prescription. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| pharmacyLocationId | UUID | NOT NULL | Composite FK PharmacyLocation | Dispensing location. |
| dispensedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Pharmacist. |
| dispensedAt | TIMESTAMPTZ | NOT NULL |  | Dispense time. |
| status | VARCHAR(20) | NOT NULL |  | COMPLETED, PARTIAL, REVERSED. |

### DispenseLine  [TENANT | Pharmacy and stores ]

Quantity issued from a specific batch against a prescription line.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dispenseLineId | UUID | NOT NULL | PK | Dispense line. |
| dispenseId | UUID | NOT NULL | Composite FK Dispense | Dispense. |
| medicationOrderLineId | UUID | NOT NULL | Composite FK MedicationOrderLine | Prescription line. |
| pharmacyStockBatchId | UUID | NOT NULL | Composite FK PharmacyStockBatch | Batch. |
| quantityDispensed | NUMERIC(14,3) | NOT NULL | CHECK > 0 | Quantity dispensed. |
| barcodeVerified | BOOLEAN | NOT NULL | DEFAULT false | Barcode/patient/medicine verification result. |

### Supplier  [TENANT | Pharmacy and stores ]

Supplier master for local procurement/receipt workflows.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| supplierId | UUID | NOT NULL | PK | Supplier. |
| supplierCode | VARCHAR(50) | NOT NULL | UNIQUE(hospitalId,supplierCode) | Local supplier code. |
| name | VARCHAR(180) | NOT NULL |  | Supplier name. |
| contactEncrypted | BYTEA | NULL |  | Restricted contact data. |
| status | VARCHAR(20) | NOT NULL |  | ACTIVE, SUSPENDED, INACTIVE. |

### StoreIndent  [TENANT | Pharmacy and stores ]

Department request for medicine, supply, implant or consumable.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| storeIndentId | UUID | NOT NULL | PK | Indent. |
| requestingDepartmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Requesting department. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| status | VARCHAR(24) | NOT NULL |  | DRAFT, SUBMITTED, APPROVED, PARTIALLY_ISSUED, ISSUED, REJECTED, CANCELLED. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| submittedAt | TIMESTAMPTZ | NULL |  | Submission. |
| approvedAt | TIMESTAMPTZ | NULL |  | Approval. |

### StoreIndentLine  [TENANT | Pharmacy and stores ]

Requested item and quantity on an indent.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| storeIndentLineId | UUID | NOT NULL | PK | Line. |
| storeIndentId | UUID | NOT NULL | Composite FK StoreIndent | Indent. |
| itemCode | VARCHAR(60) | NOT NULL |  | Medicine/catalogue or stock item code. |
| description | VARCHAR(200) | NOT NULL |  | Requested item. |
| quantityRequested | NUMERIC(14,3) | NOT NULL | CHECK > 0 | Requested quantity. |
| quantityIssued | NUMERIC(14,3) | NOT NULL | DEFAULT 0 | Issued quantity. |
| unitOfMeasureCode | VARCHAR(24) | NOT NULL |  | Unit. |

### GoodsReceipt  [TENANT | Pharmacy and stores ]

Receipt document confirming supplied goods and batch/expiry details.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| goodsReceiptId | UUID | NOT NULL | PK | Receipt. |
| supplierId | UUID | NOT NULL | Composite FK Supplier | Supplier. |
| purchaseReference | VARCHAR(80) | NULL |  | Purchase order/reference. |
| receivedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Receiver. |
| receivedAt | TIMESTAMPTZ | NOT NULL |  | Receipt time. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, VERIFIED, POSTED, REJECTED. |
| postedAt | TIMESTAMPTZ | NULL |  | Stock posting time. |

### GoodsReceiptLine  [TENANT | Pharmacy and stores ]

Received item quantity and batch details.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| goodsReceiptLineId | UUID | NOT NULL | PK | Receipt line. |
| goodsReceiptId | UUID | NOT NULL | Composite FK GoodsReceipt | Receipt. |
| medicineId | UUID | NULL | FK Medicine.medicineId | Medicine if medicinal. |
| itemCode | VARCHAR(60) | NOT NULL |  | Stock item code. |
| batchNumber | VARCHAR(80) | NULL |  | Batch. |
| expiryDate | DATE | NULL |  | Expiry where relevant. |
| quantityReceived | NUMERIC(14,3) | NOT NULL | CHECK >= 0 | Quantity. |
| unitOfMeasureCode | VARCHAR(24) | NOT NULL |  | Unit. |

### SterilizationLoad  [TENANT | Pharmacy and stores ]

Autoclave/load cycle and indicator record; failed load quarantines all associated packs.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| sterilizationLoadId | UUID | NOT NULL | PK | Load. |
| loadCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,loadCode) | Load identifier. |
| machineAssetId | UUID | NOT NULL | Composite FK Asset | Autoclave asset. |
| cycleStartedAt | TIMESTAMPTZ | NULL |  | Cycle start. |
| cycleEndedAt | TIMESTAMPTZ | NULL |  | Cycle end. |
| cycleParameters | JSONB | NULL |  | Machine parameters. |
| biologicalIndicatorResult | VARCHAR(20) | NULL |  | PENDING, PASS, FAIL. |
| status | VARCHAR(20) | NOT NULL |  | PLANNED, RUNNING, PASSED, FAILED, QUARANTINED. |

## CSSD

### SterilePack  [TENANT | CSSD ]

Barcoded sterile pack traceable to sterilization load and expiry.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| sterilePackId | UUID | NOT NULL | PK | Pack. |
| packCode | VARCHAR(80) | NOT NULL | UNIQUE(hospitalId,packCode) | Barcode. |
| sterilizationLoadId | UUID | NOT NULL | Composite FK SterilizationLoad | Sterilization load. |
| packTypeCode | VARCHAR(50) | NOT NULL |  | Pack type. |
| sterilizedAt | TIMESTAMPTZ | NOT NULL |  | Sterilization time. |
| expiresAt | TIMESTAMPTZ | NOT NULL |  | Expiry/resterilization date. |
| status | VARCHAR(24) | NOT NULL |  | QUARANTINED, AVAILABLE, RESERVED, ISSUED, EXPIRED, REPROCESS_REQUIRED. |

## Blood bank and transfusion

### BloodDonor  [TENANT | Blood bank and transfusion ]

Donor screening and eligibility record; sensitive screening data is restricted.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| bloodDonorId | UUID | NOT NULL | PK | Donor identifier. |
| patientId | UUID | NULL | FK Patient.patientId | Donor if registered as a patient; otherwise separate donor identity process TBD. |
| donorCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,donorCode) | Local donor code. |
| screeningStatus | VARCHAR(24) | NOT NULL |  | PENDING, ELIGIBLE, DEFERRED, REJECTED. |
| screeningResultsEncrypted | BYTEA | NULL |  | Restricted infectious screening results. |
| screenedAt | TIMESTAMPTZ | NULL |  | Screening time. |
| screenedByUserId | UUID | NULL | FK GlobalUser.userId | Screening staff. |

### BloodUnit  [TENANT | Blood bank and transfusion ]

Blood component inventory with group, expiry and cold-storage traceability.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| bloodUnitId | UUID | NOT NULL | PK | Unit identifier. |
| unitCode | VARCHAR(80) | NOT NULL | UNIQUE(hospitalId,unitCode) | Barcode/unit code. |
| bloodDonorId | UUID | NOT NULL | Composite FK BloodDonor | Donor. |
| componentCode | VARCHAR(24) | NOT NULL |  | PACKED_RBC, FFP, PLATELETS, OTHER. |
| aboGroup | VARCHAR(4) | NOT NULL |  | ABO group. |
| rhType | VARCHAR(4) | NOT NULL |  | POSITIVE/NEGATIVE. |
| collectedAt | TIMESTAMPTZ | NOT NULL |  | Collection. |
| expiresAt | TIMESTAMPTZ | NOT NULL |  | Expiry. |
| storageLocationCode | VARCHAR(50) | NOT NULL |  | Cold-storage location. |
| status | VARCHAR(24) | NOT NULL |  | QUARANTINED, AVAILABLE, RESERVED, ISSUED, EXPIRED, DISCARDED. |

### CrossmatchReservation  [TENANT | Blood bank and transfusion ]

Transactional reservation of blood units for a patient/admission.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| crossmatchReservationId | UUID | NOT NULL | PK | Reservation. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| bloodUnitId | UUID | NOT NULL | Composite FK BloodUnit | Unit. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requesting clinician. |
| reservedAt | TIMESTAMPTZ | NOT NULL |  | Reservation time. |
| expiresAt | TIMESTAMPTZ | NOT NULL |  | Reservation expiry. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, TESTING, COMPATIBLE, RESERVED, ISSUED, RELEASED, INCOMPATIBLE. |

### TransfusionEvent  [TENANT | Blood bank and transfusion ]

Administration event linked to patient/admission and issued component.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| transfusionEventId | UUID | NOT NULL | PK | Transfusion event. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| bloodUnitId | UUID | NOT NULL | Composite FK BloodUnit | Issued unit. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| startedAt | TIMESTAMPTZ | NULL |  | Start. |
| completedAt | TIMESTAMPTZ | NULL |  | Completion. |
| administeredByUserId | UUID | NOT NULL | FK GlobalUser.userId | Responsible clinician/nurse. |
| status | VARCHAR(20) | NOT NULL |  | PLANNED, STARTED, COMPLETED, STOPPED, CANCELLED. |

### TransfusionReaction  [TENANT | Blood bank and transfusion ]

Reaction/incident record and escalation.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| transfusionReactionId | UUID | NOT NULL | PK | Reaction. |
| transfusionEventId | UUID | NOT NULL | Composite FK TransfusionEvent | Transfusion. |
| reactionCode | VARCHAR(40) | NOT NULL |  | Approved reaction code. |
| descriptionEncrypted | BYTEA | NOT NULL |  | Clinical narrative. |
| reportedAt | TIMESTAMPTZ | NOT NULL |  | Report time. |
| reportedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Reporter. |
| investigationStatus | VARCHAR(20) | NOT NULL |  | OPEN, INVESTIGATING, RESOLVED, CLOSED. |

## Therapeutic services

### DialysisSession  [TENANT | Therapeutic services ]

Dialysis appointment/session linked to admission or outpatient encounter and machine.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dialysisSessionId | UUID | NOT NULL | PK | Session. |
| encounterId | UUID | NULL | Composite FK Encounter | Outpatient encounter. |
| admissionId | UUID | NULL | Composite FK Admission | Inpatient admission. |
| assetId | UUID | NOT NULL | Composite FK Asset | Dialysis machine/station. |
| scheduledStartAt | TIMESTAMPTZ | NOT NULL |  | Scheduled start. |
| scheduledEndAt | TIMESTAMPTZ | NOT NULL |  | Scheduled end. |
| status | VARCHAR(24) | NOT NULL |  | BOOKED, ARRIVED, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW. |
| sessionRecordEncrypted | BYTEA | NULL |  | Clinical session record. |

### EndoscopySession  [TENANT | Therapeutic services ]

Endoscopy booking with resource and sedation checklist gate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| endoscopySessionId | UUID | NOT NULL | PK | Session. |
| encounterId | UUID | NOT NULL | Composite FK Encounter | Encounter. |
| assetId | UUID | NOT NULL | Composite FK Asset | Endoscopy equipment. |
| scheduledStartAt | TIMESTAMPTZ | NOT NULL |  | Scheduled start. |
| scheduledEndAt | TIMESTAMPTZ | NOT NULL |  | Scheduled end. |
| sedationChecklistStatus | VARCHAR(20) | NOT NULL |  | NOT_STARTED, IN_PROGRESS, PASSED, FAILED, NOT_REQUIRED. |
| status | VARCHAR(20) | NOT NULL |  | BOOKED, ARRIVED, IN_PROGRESS, COMPLETED, CANCELLED. |

### TherapyPlan  [TENANT | Therapeutic services ]

Approved therapy plan linked to encounter/admission.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| therapyPlanId | UUID | NOT NULL | PK | Plan. |
| encounterId | UUID | NULL | Composite FK Encounter | Outpatient source. |
| admissionId | UUID | NULL | Composite FK Admission | Inpatient source. |
| planPayload | JSONB | NOT NULL |  | Structured therapy plan using approved schema. |
| startDate | DATE | NOT NULL |  | Start date. |
| endDate | DATE | NULL |  | End date. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, ACTIVE, COMPLETED, CANCELLED. |

### TherapySession  [TENANT | Therapeutic services ]

Individual planned/completed therapy session.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| therapySessionId | UUID | NOT NULL | PK | Session. |
| therapyPlanId | UUID | NOT NULL | Composite FK TherapyPlan | Plan. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Therapist. |
| scheduledAt | TIMESTAMPTZ | NOT NULL |  | Scheduled time. |
| completedAt | TIMESTAMPTZ | NULL |  | Completion. |
| functionalScore | JSONB | NULL |  | Approved assessment payload. |
| status | VARCHAR(20) | NOT NULL |  | SCHEDULED, COMPLETED, MISSED, CANCELLED. |

# 9. HR, Maintenance and IT Support Data

## HR and rostering

### Roster  [TENANT | HR and rostering ]

Weekly/period roster publication and solver input/output.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| rosterId | UUID | NOT NULL | PK | Roster. |
| weekStartDate | DATE | NOT NULL |  | Roster period start. |
| weekEndDate | DATE | NOT NULL |  | Roster period end. |
| versionNumber | INT | NOT NULL |  | Roster version. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, GENERATED, UNDER_REVIEW, APPROVED, PUBLISHED, SUPERSEDED. |
| generatedAt | TIMESTAMPTZ | NULL |  | Solver execution time. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Human approver. |
| publishedAt | TIMESTAMPTZ | NULL |  | Publication time. |

### ShiftAssignment  [TENANT | HR and rostering ]

Staff assignment to shift, department and station.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| shiftAssignmentId | UUID | NOT NULL | PK | Shift assignment. |
| rosterId | UUID | NOT NULL | Composite FK Roster | Roster. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff member. |
| hospitalDepartmentId | UUID | NULL | Composite FK HospitalDepartment | Department. |
| shiftCode | VARCHAR(30) | NOT NULL |  | Configured shift code. |
| stationCode | VARCHAR(50) | NULL |  | Station/ward/clinic. |
| startAt | TIMESTAMPTZ | NOT NULL |  | Start. |
| endAt | TIMESTAMPTZ | NOT NULL |  | End. |
| status | VARCHAR(20) | NOT NULL |  | ASSIGNED, CONFIRMED, SWAPPED, CANCELLED, COMPLETED. |

### AttendanceEvent  [TENANT | HR and rostering ]

Immutable attendance event (clock-in/out, correction request and approval).

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| attendanceEventId | UUID | NOT NULL | PK | Attendance event. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff. |
| shiftAssignmentId | UUID | NULL | Composite FK ShiftAssignment | Expected shift. |
| eventType | VARCHAR(20) | NOT NULL |  | CLOCK_IN, CLOCK_OUT, MANUAL_CORRECTION, APPROVED_EXCEPTION. |
| eventAt | TIMESTAMPTZ | NOT NULL |  | Event time. |
| source | VARCHAR(24) | NOT NULL |  | WEB, DEVICE, IMPORT, APPROVED_MANUAL. |
| recordedByUserId | UUID | NULL | FK GlobalUser.userId | Actor. |
| approvalRef | UUID | NULL |  | Reference to approval record if manual correction. |

### LeaveRequest  [TENANT | HR and rostering ]

Staff leave request and decision.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| leaveRequestId | UUID | NOT NULL | PK | Leave request. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff. |
| leaveTypeCode | VARCHAR(30) | NOT NULL |  | Approved leave type. |
| startDate | DATE | NOT NULL |  | Leave start. |
| endDate | DATE | NOT NULL |  | Leave end. |
| reasonEncrypted | BYTEA | NULL |  | Restricted reason. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, APPROVED, REJECTED, CANCELLED. |
| decidedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |

### TrainingRecord  [TENANT | HR and rostering ]

Staff training and credential/competency record.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| trainingRecordId | UUID | NOT NULL | PK | Training record. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff. |
| trainingCode | VARCHAR(50) | NOT NULL |  | Training/credential code. |
| completedAt | DATE | NULL |  | Completion date. |
| expiresAt | DATE | NULL |  | Expiry/renewal date. |
| evidenceRef | VARCHAR(255) | NULL |  | Restricted evidence reference. |
| status | VARCHAR(20) | NOT NULL |  | PLANNED, COMPLETED, EXPIRED, VERIFIED. |

### CoverageDemand  [TENANT | HR and rostering ]

Required staff coverage for a station/role/shift.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| coverageDemandId | UUID | NOT NULL | PK | Coverage requirement. |
| hospitalDepartmentId | UUID | NOT NULL | Composite FK HospitalDepartment | Department. |
| roleCode | VARCHAR(60) | NOT NULL |  | Required role. |
| stationCode | VARCHAR(50) | NULL |  | Station. |
| shiftCode | VARCHAR(30) | NOT NULL |  | Shift. |
| requiredCount | INT | NOT NULL | CHECK >= 0 | Approved minimum staff. |
| effectiveFrom | DATE | NOT NULL |  | Effective date. |
| effectiveTo | DATE | NULL |  | End date. |

### FairnessLedger  [TENANT | HR and rostering ]

Transparent fairness metrics used by roster solver.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| fairnessLedgerId | UUID | NOT NULL | PK | Metric record. |
| rosterId | UUID | NOT NULL | Composite FK Roster | Roster. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Staff member. |
| metricCode | VARCHAR(40) | NOT NULL |  | NIGHT_SHIFT_COUNT, WEEKEND_COUNT, OVERTIME, OTHER. |
| metricValue | NUMERIC(12,3) | NOT NULL |  | Computed value. |
| calculatedAt | TIMESTAMPTZ | NOT NULL |  | Calculation time. |

### StaffTransferOrder  [GLOBAL | HR and rostering ]

Provincial/hospital staff transfer order; updates deployments transactionally.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| staffTransferOrderId | UUID | NOT NULL | PK | Transfer order. |
| userId | UUID | NOT NULL | FK GlobalUser.userId | Staff identity. |
| fromHospitalId | UUID | NULL | FK Hospital.hospitalId | Previous hospital. |
| toHospitalId | UUID | NOT NULL | FK Hospital.hospitalId | Destination hospital. |
| effectiveDate | DATE | NOT NULL |  | Transfer effective date. |
| reason | TEXT | NOT NULL |  | Transfer reason. |
| approvedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Approver. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, APPROVED, COMPLETED, CANCELLED. |

## Maintenance and IT

### Asset  [TENANT | Maintenance and IT ]

Maintainable asset; maintenance hold is separate from operational state.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| assetId | UUID | NOT NULL | PK | Asset identifier. |
| assetCode | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,assetCode) | Asset code. |
| assetTypeCode | VARCHAR(50) | NOT NULL |  | BED, THEATRE, IMAGING_MACHINE, GENERATOR, VENTILATOR, OTHER. |
| divisionCode | VARCHAR(30) | NOT NULL |  | BIOMED, ELECTRICAL, PLUMBING, HVAC, CIVIL or approved division. |
| locationText | VARCHAR(160) | NOT NULL |  | Physical location. |
| operationalStatus | VARCHAR(24) | NOT NULL |  | ACTIVE, IN_USE, OUT_OF_SERVICE, CLEANING, RETIRED. |
| maintenanceHold | BOOLEAN | NOT NULL | DEFAULT false | Whether allocators must exclude this asset. |
| commissionedAt | DATE | NULL |  | Commissioning date. |

### MaintenanceTicket  [TENANT | Maintenance and IT ]

Any authorized staff member can report a fault; ticket routes to responsible division.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| maintenanceTicketId | UUID | NOT NULL | PK | Ticket. |
| assetId | UUID | NOT NULL | Composite FK Asset | Faulty asset. |
| reportedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Reporter. |
| priorityCode | VARCHAR(12) | NOT NULL |  | P1, P2, P3 according to approved SLA. |
| faultCategoryCode | VARCHAR(50) | NOT NULL |  | Fault classification. |
| description | TEXT | NOT NULL |  | Problem details. |
| status | VARCHAR(32) | NOT NULL |  | OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS, RESOLVED_PENDING_VERIFICATION, VERIFIED, CLOSED, REOPENED. |
| openedAt | TIMESTAMPTZ | NOT NULL |  | Opened. |
| resolvedAt | TIMESTAMPTZ | NULL |  | Resolved. |

### MaintenanceAssignment  [TENANT | Maintenance and IT ]

Technician assignment to a maintenance ticket.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| maintenanceAssignmentId | UUID | NOT NULL | PK | Assignment. |
| maintenanceTicketId | UUID | NOT NULL | Composite FK MaintenanceTicket | Ticket. |
| assignedToDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Technician. |
| assignedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Assigner. |
| assignedAt | TIMESTAMPTZ | NOT NULL |  | Assignment time. |
| unassignedAt | TIMESTAMPTZ | NULL |  | Unassignment time. |
| status | VARCHAR(20) | NOT NULL |  | ACTIVE, COMPLETED, REASSIGNED. |

### RepairWorkLog  [TENANT | Maintenance and IT ]

Append-only work performed, parts used and repair progress.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| repairWorkLogId | UUID | NOT NULL | PK | Work log. |
| maintenanceTicketId | UUID | NOT NULL | Composite FK MaintenanceTicket | Ticket. |
| technicianUserId | UUID | NOT NULL | FK GlobalUser.userId | Technician. |
| workDescription | TEXT | NOT NULL |  | Work performed. |
| partsUsed | JSONB | NULL |  | Parts and consumption refs. |
| loggedAt | TIMESTAMPTZ | NOT NULL |  | Log time. |

### RepairVerification  [TENANT | Maintenance and IT ]

Verification before asset returns to service.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| repairVerificationId | UUID | NOT NULL | PK | Verification. |
| maintenanceTicketId | UUID | NOT NULL | Composite FK MaintenanceTicket | Ticket. |
| verifiedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Verifier; separation from technician where required. |
| decision | VARCHAR(20) | NOT NULL |  | PASS, FAIL, REWORK_REQUIRED. |
| verificationNote | TEXT | NULL |  | Findings. |
| verifiedAt | TIMESTAMPTZ | NOT NULL |  | Verification time. |

### ITSupportTicket  [TENANT | Maintenance and IT ]

Staff-reported application/device/network issue with escalation to provincial IT.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| itSupportTicketId | UUID | NOT NULL | PK | IT ticket. |
| ticketNumber | VARCHAR(40) | NOT NULL | UNIQUE(hospitalId,ticketNumber) | Human-readable ticket. |
| reportedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Reporter. |
| categoryCode | VARCHAR(40) | NOT NULL |  | LOGIN, ACCESS, DEVICE, NETWORK, MODULE_OUTAGE, DATA_ISSUE, OTHER. |
| priorityCode | VARCHAR(12) | NOT NULL |  | P1, P2, P3, P4 per support policy. |
| description | TEXT | NOT NULL |  | Issue details; no patient data unless strictly necessary. |
| status | VARCHAR(24) | NOT NULL |  | OPEN, TRIAGED, ASSIGNED, IN_PROGRESS, ESCALATED, RESOLVED, CLOSED. |
| assignedTeamCode | VARCHAR(40) | NULL |  | LOCAL_IT or PROVINCIAL_IT. |
| escalatedAt | TIMESTAMPTZ | NULL |  | Escalation time. |

# 10. Finance, Billing and Complaints Data

## Finance

### FeeSchedule  [GLOBAL | Finance ]

Versioned fee schedule at province or hospital scope; scope/approval must be explicit.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| feeScheduleId | UUID | NOT NULL | PK | Fee schedule. |
| scheduleCode | VARCHAR(60) | NOT NULL |  | Stable schedule code. |
| scopeType | VARCHAR(16) | NOT NULL |  | PROVINCE or HOSPITAL. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Required for hospital-specific exception. |
| currencyCode | CHAR(3) | NOT NULL | DEFAULT PKR | Currency. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, PENDING_APPROVAL, APPROVED, PUBLISHED, SUPERSEDED. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |

### FeeScheduleVersion  [GLOBAL | Finance ]

Immutable version with effective dates; bills snapshot the applied version.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| feeScheduleVersionId | UUID | NOT NULL | PK | Version. |
| feeScheduleId | UUID | NOT NULL | FK FeeSchedule.feeScheduleId | Schedule. |
| versionNumber | INT | NOT NULL |  | Monotonic version. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Start. |
| effectiveTo | TIMESTAMPTZ | NULL |  | End. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, APPROVED, ACTIVE, SUPERSEDED. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| changeReason | TEXT | NOT NULL |  | Reason for rate revision. |

### FeeLine  [GLOBAL | Finance ]

Price for a specific service under one fee schedule version.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| feeLineId | UUID | NOT NULL | PK | Fee line. |
| feeScheduleVersionId | UUID | NOT NULL | FK FeeScheduleVersion.feeScheduleVersionId | Version. |
| serviceCode | VARCHAR(60) | NOT NULL |  | Canonical service code. |
| serviceName | VARCHAR(160) | NOT NULL |  | Display name snapshot. |
| amount | NUMERIC(14,2) | NOT NULL | CHECK >= 0 | Approved charge. |
| exemptionCode | VARCHAR(40) | NULL |  | Approved exemption/waiver code. |
| taxCode | VARCHAR(30) | NULL |  | Tax handling only if legally applicable/TBD. |

### BillingLedger  [TENANT | Finance ]

Append-only operational financial ledger attached to patient/encounter.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| billingLedgerId | UUID | NOT NULL | PK | Ledger entry. |
| patientId | UUID | NULL | FK Patient.patientId | Patient where identifiable. |
| encounterId | UUID | NULL | Composite FK Encounter | Encounter. |
| entryType | VARCHAR(24) | NOT NULL |  | CHARGE, PAYMENT, REFUND, ADJUSTMENT, REVERSAL, PAYER_CREDIT. |
| serviceCode | VARCHAR(60) | NULL |  | Service/item code. |
| descriptionSnapshot | VARCHAR(200) | NOT NULL |  | Description at posting time. |
| quantity | NUMERIC(14,3) | NOT NULL | CHECK >= 0 | Quantity. |
| unitAmount | NUMERIC(14,2) | NOT NULL |  | Price applied at time of transaction. |
| totalAmount | NUMERIC(14,2) | NOT NULL |  | Signed ledger amount. |
| feeScheduleVersionId | UUID | NULL | FK FeeScheduleVersion.feeScheduleVersionId | Price version used. |
| postedAt | TIMESTAMPTZ | NOT NULL |  | Posting time. |
| postedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Poster. |

### Invoice  [TENANT | Finance ]

Billing document composed from ledger lines.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| invoiceId | UUID | NOT NULL | PK | Invoice. |
| invoiceNumber | VARCHAR(50) | NOT NULL | UNIQUE(hospitalId,invoiceNumber) | Invoice number. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| encounterId | UUID | NULL | Composite FK Encounter | Encounter. |
| issuedAt | TIMESTAMPTZ | NOT NULL |  | Issue time. |
| currencyCode | CHAR(3) | NOT NULL | DEFAULT PKR | Currency. |
| grossAmount | NUMERIC(14,2) | NOT NULL |  | Gross amount. |
| discountAmount | NUMERIC(14,2) | NOT NULL |  | Approved waiver/discount. |
| netAmount | NUMERIC(14,2) | NOT NULL |  | Amount payable. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, ISSUED, PART_PAID, PAID, VOIDED_WITH_REASON. |

### InvoiceLine  [TENANT | Finance ]

Invoice line with historical description and applied rate snapshot.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| invoiceLineId | UUID | NOT NULL | PK | Invoice line. |
| invoiceId | UUID | NOT NULL | Composite FK Invoice | Invoice. |
| billingLedgerId | UUID | NULL | Composite FK BillingLedger | Source ledger entry. |
| serviceCode | VARCHAR(60) | NOT NULL |  | Service code. |
| descriptionSnapshot | VARCHAR(200) | NOT NULL |  | Description snapshot. |
| quantity | NUMERIC(14,3) | NOT NULL |  | Quantity. |
| unitAmount | NUMERIC(14,2) | NOT NULL |  | Unit price snapshot. |
| lineTotal | NUMERIC(14,2) | NOT NULL |  | Line total. |

### PaymentTransaction  [TENANT | Finance ]

Payment event with channel/reference and reconciliation status.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| paymentTransactionId | UUID | NOT NULL | PK | Payment. |
| invoiceId | UUID | NOT NULL | Composite FK Invoice | Invoice. |
| paymentMethodCode | VARCHAR(24) | NOT NULL |  | CASH, CARD, DIGITAL, PAYER, OTHER. |
| amount | NUMERIC(14,2) | NOT NULL | CHECK > 0 | Payment amount. |
| externalReference | VARCHAR(120) | NULL |  | External payment reference. |
| receivedByUserId | UUID | NULL | FK GlobalUser.userId | Cashier/receiver. |
| receivedAt | TIMESTAMPTZ | NOT NULL |  | Receipt time. |
| status | VARCHAR(20) | NOT NULL |  | PENDING, CONFIRMED, FAILED, REVERSED. |

### DigitalReceipt  [TENANT | Finance ]

Receipt reference generated only from committed payment/ledger events.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| digitalReceiptId | UUID | NOT NULL | PK | Receipt. |
| receiptNumber | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,receiptNumber) | Unique receipt number. |
| paymentTransactionId | UUID | NOT NULL | Composite FK PaymentTransaction; UNIQUE | Payment. |
| issuedAt | TIMESTAMPTZ | NOT NULL |  | Issue time. |
| documentRef | VARCHAR(255) | NULL |  | Receipt rendering reference. |
| status | VARCHAR(16) | NOT NULL |  | ISSUED, VOIDED_WITH_REASON. |

### RefundRequest  [TENANT | Finance ]

Refund workflow with maker-checker segregation.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| refundRequestId | UUID | NOT NULL | PK | Refund request. |
| paymentTransactionId | UUID | NOT NULL | Composite FK PaymentTransaction | Original payment. |
| requestedAmount | NUMERIC(14,2) | NOT NULL | CHECK > 0 | Requested refund. |
| reason | TEXT | NOT NULL |  | Reason. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver; must differ where policy requires. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, UNDER_REVIEW, APPROVED, REJECTED, POSTED, REVERSED. |
| postedAt | TIMESTAMPTZ | NULL |  | Posting time. |

### FinancialAdjustment  [TENANT | Finance ]

Controlled correction/reversal; never silently overwrites ledger values.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| financialAdjustmentId | UUID | NOT NULL | PK | Adjustment. |
| billingLedgerId | UUID | NOT NULL | Composite FK BillingLedger | Original ledger row. |
| adjustmentType | VARCHAR(24) | NOT NULL |  | CORRECTION, WAIVER, REVERSAL, WRITE_OFF. |
| amountDelta | NUMERIC(14,2) | NOT NULL |  | Signed adjustment. |
| reason | TEXT | NOT NULL |  | Mandatory explanation. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Maker. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Checker; distinct from maker per policy. |
| status | VARCHAR(20) | NOT NULL |  | REQUESTED, UNDER_REVIEW, APPROVED, POSTED, REJECTED, REVERSED. |
| postedAt | TIMESTAMPTZ | NULL |  | Posting time. |

### CashierShift  [TENANT | Finance ]

Cash counter shift opening/closing and cash variance.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| cashierShiftId | UUID | NOT NULL | PK | Shift. |
| counterCode | VARCHAR(40) | NOT NULL |  | Cash counter. |
| cashierUserId | UUID | NOT NULL | FK GlobalUser.userId | Cashier. |
| openedAt | TIMESTAMPTZ | NOT NULL |  | Open time. |
| openingFloat | NUMERIC(14,2) | NOT NULL | CHECK >= 0 | Opening cash. |
| closedAt | TIMESTAMPTZ | NULL |  | Close time. |
| countedClosingCash | NUMERIC(14,2) | NULL |  | Physical count. |
| expectedClosingCash | NUMERIC(14,2) | NULL |  | System expectation. |
| varianceAmount | NUMERIC(14,2) | NULL |  | Difference. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, CLOSED, VARIANCE_REVIEW, SUSPENDED. |

### DailyReconciliation  [TENANT | Finance ]

Daily summary across cash, pharmacy stock and payer claims.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dailyReconciliationId | UUID | NOT NULL | PK | Reconciliation. |
| businessDate | DATE | NOT NULL |  | Local business date. |
| reconciliationType | VARCHAR(24) | NOT NULL |  | CASH, PHARMACY, PAYER, COMBINED. |
| expectedAmount | NUMERIC(16,2) | NOT NULL |  | System total. |
| actualAmount | NUMERIC(16,2) | NULL |  | Count/settlement actual. |
| varianceAmount | NUMERIC(16,2) | NULL |  | Variance. |
| preparedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Preparer. |
| reviewedByUserId | UUID | NULL | FK GlobalUser.userId | Reviewer. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, SUBMITTED, REVIEWED, DISCREPANCY, CLOSED. |
| UNIQUE(hospitalId,businessDate,reconciliationType) | CONSTRAINT |  | UNIQUE | One reconciliation per type/date. |

### PayerClaim  [TENANT | Finance ]

Claim tracking for Sehat Card Plus or other configured payer.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| payerClaimId | UUID | NOT NULL | PK | Claim. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Covered admission. |
| payerCode | VARCHAR(40) | NOT NULL |  | Payer code. |
| externalClaimId | VARCHAR(120) | NULL |  | Provider-returned claim ID. |
| idempotencyKey | UUID | NOT NULL | UNIQUE(hospitalId,idempotencyKey) | No duplicate submission. |
| claimAmount | NUMERIC(16,2) | NOT NULL |  | Claim amount. |
| status | VARCHAR(24) | NOT NULL |  | DRAFT, PENDING, SUBMITTED, ACKNOWLEDGED, APPROVED, REJECTED, PARTIALLY_APPROVED, REQUIRES_REVIEW. |
| submittedAt | TIMESTAMPTZ | NULL |  | Submission time. |
| lastReconciledAt | TIMESTAMPTZ | NULL |  | Last status reconciliation. |

## Complaints and corrections

### PatientComplaint  [TENANT | Complaints and corrections ]

Patient complaint ticket with restricted identity and appropriate functional access.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| patientComplaintId | UUID | NOT NULL | PK | Complaint. |
| complaintNumber | VARCHAR(50) | NOT NULL | UNIQUE(hospitalId,complaintNumber) | Human-readable number. |
| patientId | UUID | NULL | FK Patient.patientId | Patient; may be anonymous if policy permits. |
| encounterId | UUID | NULL | Composite FK Encounter | Related encounter. |
| categoryCode | VARCHAR(40) | NOT NULL |  | BILLING, REGISTRATION, CLINICAL, PHARMACY, LAB, RADIOLOGY, SERVICE, OTHER. |
| descriptionEncrypted | BYTEA | NOT NULL |  | Complaint narrative. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, TRIAGED, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, REOPENED. |
| submittedAt | TIMESTAMPTZ | NOT NULL |  | Submission time. |
| closedAt | TIMESTAMPTZ | NULL |  | Closure time. |

### ComplaintAssignment  [TENANT | Complaints and corrections ]

Assigns complaint to staff/team without exposing unrelated clinical details.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| complaintAssignmentId | UUID | NOT NULL | PK | Assignment. |
| patientComplaintId | UUID | NOT NULL | Composite FK PatientComplaint | Complaint. |
| assignedToUserId | UUID | NOT NULL | FK GlobalUser.userId | Assignee. |
| assignedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Assigner. |
| assignedAt | TIMESTAMPTZ | NOT NULL |  | Assignment time. |
| unassignedAt | TIMESTAMPTZ | NULL |  | Unassignment. |

### ComplaintEvent  [TENANT | Complaints and corrections ]

Append-only complaint history.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| complaintEventId | UUID | NOT NULL | PK | Event. |
| patientComplaintId | UUID | NOT NULL | Composite FK PatientComplaint | Complaint. |
| eventCode | VARCHAR(40) | NOT NULL |  | CREATED, ASSIGNED, COMMENTED, STATUS_CHANGED, ESCALATED, RESOLVED, REOPENED. |
| noteEncrypted | BYTEA | NULL |  | Restricted note. |
| actorUserId | UUID | NULL | FK GlobalUser.userId | Actor. |
| occurredAt | TIMESTAMPTZ | NOT NULL |  | Event time. |

### RecordCorrectionRequest  [TENANT | Complaints and corrections ]

Request to correct patient demographics/identity/record metadata.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| recordCorrectionRequestId | UUID | NOT NULL | PK | Request. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| targetType | VARCHAR(24) | NOT NULL |  | PATIENT or PATIENT_IDENTITY. |
| targetPatientIdentityId | UUID | NULL | FK PatientIdentity.patientIdentityId | Target when targetType=PATIENT_IDENTITY; patientId identifies patient-level target. |
| requestedChangeEncrypted | BYTEA | NOT NULL |  | Proposed change; protected. |
| reason | TEXT | NOT NULL |  | Reason and evidence. |
| requestedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Requester. |
| status | VARCHAR(20) | NOT NULL |  | SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, APPLIED, CANCELLED. |
| reviewedByUserId | UUID | NULL | FK GlobalUser.userId | Reviewer. |

### RecordAmendment  [TENANT | Complaints and corrections ]

Append-only amendment for patient demographics or identity; target is a typed FK.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| recordAmendmentId | UUID | NOT NULL | PK | Amendment. |
| recordCorrectionRequestId | UUID | NULL | Composite FK RecordCorrectionRequest | Request. |
| targetType | VARCHAR(24) | NOT NULL |  | PATIENT, PATIENT_IDENTITY. |
| patientId | UUID | NULL | FK Patient.patientId | Patient target. |
| patientIdentityId | UUID | NULL | FK PatientIdentity.patientIdentityId | Identity target. |
| previousValueEncrypted | BYTEA | NULL |  | Prior value snapshot. |
| newValueEncrypted | BYTEA | NOT NULL |  | New value. |
| reason | TEXT | NOT NULL |  | Reason. |
| appliedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Applying actor. |
| appliedAt | TIMESTAMPTZ | NOT NULL |  | Applied time. |
| CHECK(targetType matches exactly one typed FK) | CONSTRAINT |  | CHECK | Database constraint ensures exactly one selected target. |

# 11. Audit, Integration and Operational Reliability Data

## Integration and reliability

### IntegrationProviderConfig  [GLOBAL | Integration and reliability ]

Replaceable provider configuration; credentials are stored in secret manager and referenced, not stored in database.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| integrationProviderConfigId | UUID | NOT NULL | PK | Provider configuration. |
| providerCode | VARCHAR(60) | NOT NULL | UNIQUE | Stable provider key. |
| providerFamily | VARCHAR(30) | NOT NULL |  | IDENTITY, PAYER, NOTIFICATION, PACS, LIS, RIS, OTHER. |
| environment | VARCHAR(24) | NOT NULL |  | SIMULATED, SANDBOX, OFFICIAL_PRODUCTION. |
| contractVersion | VARCHAR(40) | NOT NULL |  | Adapter contract version. |
| endpointBaseUrl | VARCHAR(500) | NULL |  | Endpoint; not a secret. |
| secretReference | VARCHAR(200) | NULL |  | Vault reference only. |
| enabled | BOOLEAN | NOT NULL | DEFAULT false | Provider enabled. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approval to enable this environment. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Start time. |
| effectiveTo | TIMESTAMPTZ | NULL |  | End time. |

### OutboxEvent  [GLOBAL/HYBRID | Integration and reliability ]

Durable event committed atomically with business transaction; worker delivery is at-least-once and idempotent.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| outboxEventId | UUID | NOT NULL | PK | Event ID. |
| scopeType | VARCHAR(16) | NOT NULL |  | PROVINCE or HOSPITAL. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId; required for hospital scope | Tenant if event belongs to hospital. |
| aggregateType | VARCHAR(60) | NOT NULL |  | Source aggregate/model. |
| aggregateId | UUID | NOT NULL |  | Source record ID. |
| eventType | VARCHAR(100) | NOT NULL |  | Canonical event name. |
| eventVersion | INT | NOT NULL |  | Schema version. |
| payload | JSONB | NOT NULL |  | Minimal event payload; no unnecessary clinical detail. |
| idempotencyKey | UUID | NOT NULL | UNIQUE | Deduplication key. |
| status | VARCHAR(24) | NOT NULL |  | PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED, DEAD_LETTER, REQUIRES_REVIEW. |
| attemptCount | INT | NOT NULL | DEFAULT 0 | Number of delivery attempts. |
| nextAttemptAt | TIMESTAMPTZ | NULL |  | Retry schedule. |
| processedAt | TIMESTAMPTZ | NULL |  | Successful processing time. |

### WebhookReceipt  [GLOBAL | Integration and reliability ]

Verified inbound webhook receipt with replay protection and reconciliation state.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| webhookReceiptId | UUID | NOT NULL | PK | Receipt. |
| providerCode | VARCHAR(60) | NOT NULL |  | Provider. |
| providerEventId | VARCHAR(160) | NOT NULL |  | Partner event ID. |
| signatureVerified | BOOLEAN | NOT NULL |  | Signature validation outcome. |
| replayWindowValid | BOOLEAN | NOT NULL |  | Replay protection outcome. |
| payloadHash | BYTEA | NOT NULL |  | Integrity hash; raw payload retention controlled. |
| receivedAt | TIMESTAMPTZ | NOT NULL |  | Receipt time. |
| status | VARCHAR(24) | NOT NULL |  | RECEIVED, REJECTED, QUEUED, PROCESSED, DUPLICATE, FAILED. |
| UNIQUE(providerCode,providerEventId) | CONSTRAINT |  | UNIQUE | Provider event deduplication. |

### IntegrationAttempt  [GLOBAL/HYBRID | Integration and reliability ]

Logs each outbound provider attempt, result and retry without storing unnecessary sensitive payload.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| integrationAttemptId | UUID | NOT NULL | PK | Attempt. |
| providerCode | VARCHAR(60) | NOT NULL |  | Provider key. |
| operationCode | VARCHAR(80) | NOT NULL |  | Operation. |
| outboxEventId | UUID | NULL | FK OutboxEvent.outboxEventId | Source event where asynchronous. |
| correlationId | UUID | NOT NULL | INDEX | End-to-end correlation ID. |
| attemptNumber | INT | NOT NULL |  | Attempt sequence. |
| startedAt | TIMESTAMPTZ | NOT NULL |  | Attempt start. |
| completedAt | TIMESTAMPTZ | NULL |  | Attempt end. |
| httpStatus | SMALLINT | NULL |  | HTTP status where applicable. |
| outcomeCode | VARCHAR(40) | NOT NULL |  | SUCCESS, TIMEOUT, PROVIDER_ERROR, VALIDATION_ERROR, NETWORK_ERROR. |
| responseHash | BYTEA | NULL |  | Response integrity hash. |
| environment | VARCHAR(20) | NOT NULL |  | SIMULATED, SANDBOX, OFFICIAL_PRODUCTION. |

### ReconciliationCase  [GLOBAL/HYBRID | Integration and reliability ]

Work item for unresolved external transaction mismatch or delayed provider response.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| reconciliationCaseId | UUID | NOT NULL | PK | Case. |
| providerCode | VARCHAR(60) | NOT NULL |  | Provider. |
| sourceType | VARCHAR(40) | NOT NULL |  | PAYER_CLAIM, IDENTITY, NOTIFICATION, PACS, OTHER. |
| sourceId | UUID | NOT NULL |  | Source record identifier. |
| reasonCode | VARCHAR(40) | NOT NULL |  | MISSING_CALLBACK, STATUS_MISMATCH, TIMEOUT, DUPLICATE, OTHER. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, ASSIGNED, INVESTIGATING, RESOLVED, CLOSED. |
| assignedToUserId | UUID | NULL | FK GlobalUser.userId | Responsible operator. |
| resolvedAt | TIMESTAMPTZ | NULL |  | Resolution time. |

### Notification  [GLOBAL/HYBRID | Integration and reliability ]

Notification request and delivery lifecycle; payload must minimize sensitive information.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| notificationId | UUID | NOT NULL | PK | Notification. |
| recipientUserId | UUID | NULL | FK GlobalUser.userId | Staff recipient. |
| patientId | UUID | NULL | FK Patient.patientId | Patient recipient. |
| channelCode | VARCHAR(20) | NOT NULL |  | SMS, EMAIL, PUSH, IN_APP. |
| templateCode | VARCHAR(60) | NOT NULL |  | Approved template. |
| payload | JSONB | NOT NULL |  | Minimal data; avoid diagnosis/clinical narrative. |
| providerCode | VARCHAR(60) | NULL |  | Delivery provider. |
| status | VARCHAR(24) | NOT NULL |  | PENDING, QUEUED, SENT, DELIVERED, FAILED, EXPIRED. |
| idempotencyKey | UUID | NOT NULL | UNIQUE | Prevents duplicate sends. |
| sentAt | TIMESTAMPTZ | NULL |  | Send time. |
| deliveredAt | TIMESTAMPTZ | NULL |  | Delivery receipt time. |

## Audit and security

### AuditEvent  [GLOBAL/HYBRID | Audit and security ]

Append-only audit event for record reads, writes, exports, approvals, admin changes and worker actions.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| auditEventId | UUID | NOT NULL | PK | Audit ID. |
| occurredAt | TIMESTAMPTZ | NOT NULL |  | UTC event time. |
| actorUserId | UUID | NULL | FK GlobalUser.userId | Human/service actor. |
| actorType | VARCHAR(20) | NOT NULL |  | USER, SERVICE, SYSTEM. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Hospital context. |
| scopeType | VARCHAR(16) | NOT NULL |  | PROVINCE, DISTRICT, HOSPITAL, PATIENT, SYSTEM. |
| actionCode | VARCHAR(100) | NOT NULL |  | Canonical action. |
| resourceType | VARCHAR(60) | NOT NULL |  | Resource/model. |
| resourceId | UUID | NULL |  | Target identifier. |
| outcome | VARCHAR(20) | NOT NULL |  | SUCCESS, DENIED, FAILURE. |
| reasonCode | VARCHAR(40) | NULL |  | Override/break-glass/change reason. |
| correlationId | UUID | NULL | INDEX | Request/transaction correlation. |
| changeSummary | JSONB | NULL |  | Minimized before/after metadata; never store secrets or unnecessary clinical narrative. |
| previousHash | BYTEA | NULL |  | Tamper-evidence chain pointer/hash. |
| eventHash | BYTEA | NOT NULL |  | Integrity hash. |

### SecurityAlert  [GLOBAL/HYBRID | Audit and security ]

Detection record for suspicious access or administrative patterns.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| securityAlertId | UUID | NOT NULL | PK | Alert. |
| alertCode | VARCHAR(60) | NOT NULL |  | Detection rule. |
| severity | VARCHAR(16) | NOT NULL |  | INFO, LOW, MEDIUM, HIGH, CRITICAL. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Context. |
| actorUserId | UUID | NULL | FK GlobalUser.userId | Actor. |
| evidenceRef | JSONB | NOT NULL |  | References and minimized evidence. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, ACKNOWLEDGED, INVESTIGATING, RESOLVED, FALSE_POSITIVE. |
| assignedToUserId | UUID | NULL | FK GlobalUser.userId | Investigator. |
| resolvedAt | TIMESTAMPTZ | NULL |  | Resolution. |

## Platform operations

### ModuleHealthStatus  [GLOBAL/HYBRID | Platform operations ]

Per-module/per-hospital health and maintenance state.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| moduleHealthStatusId | UUID | NOT NULL | PK | Health row. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Null for province-wide module/system. |
| moduleCode | VARCHAR(60) | NOT NULL |  | Module code. |
| healthState | VARCHAR(24) | NOT NULL |  | HEALTHY, DEGRADED, MAINTENANCE, UNAVAILABLE. |
| maintenanceMessageCode | VARCHAR(60) | NULL |  | Localized user message key. |
| dependencyState | JSONB | NULL |  | Dependency health snapshot. |
| lastCheckedAt | TIMESTAMPTZ | NOT NULL |  | Check timestamp. |
| changedByUserId | UUID | NULL | FK GlobalUser.userId | Administrator if manually set. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | State effective time. |
| effectiveTo | TIMESTAMPTZ | NULL |  | State end time. |

## Hospital onboarding

### HospitalGoLiveCheck  [TENANT | Hospital onboarding ]

Checklist evidence for per-hospital configuration, security, module testing, UAT and go-live approval.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| hospitalGoLiveCheckId | UUID | NOT NULL | PK | Checklist item. |
| phaseCode | VARCHAR(30) | NOT NULL |  | CONFIGURATION, TECHNICAL_TEST, UAT, TRAINING, GO_LIVE, HYPERCARE. |
| checkCode | VARCHAR(60) | NOT NULL |  | Standard checklist requirement. |
| status | VARCHAR(20) | NOT NULL |  | NOT_STARTED, IN_PROGRESS, PASSED, FAILED, WAIVED_WITH_APPROVAL. |
| evidenceRef | VARCHAR(255) | NULL |  | Test/report/evidence reference. |
| testedByUserId | UUID | NULL | FK GlobalUser.userId | Tester. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver. |
| completedAt | TIMESTAMPTZ | NULL |  | Completion time. |

### HospitalConfigurationVersion  [TENANT | Hospital onboarding ]

Versioned snapshot of hospital-specific departments, resources, schedules and approved settings.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| hospitalConfigurationVersionId | UUID | NOT NULL | PK | Configuration version. |
| versionNumber | INT | NOT NULL |  | Monotonic version. |
| configurationPayload | JSONB | NOT NULL |  | Versioned settings using documented schema. |
| changeReason | TEXT | NOT NULL |  | Reason. |
| changedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Actor. |
| approvedByUserId | UUID | NULL | FK GlobalUser.userId | Approver where required. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Effective time. |
| status | VARCHAR(20) | NOT NULL |  | DRAFT, PENDING_APPROVAL, APPROVED, ACTIVE, SUPERSEDED. |

## Other hospital services

### TransportCrewAssignment  [TENANT | Other hospital services ]

Normalized crew assignment to a transport run.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| transportCrewAssignmentId | UUID | NOT NULL | PK | Crew assignment. |
| transportRunId | UUID | NOT NULL | Composite FK TransportRun | Transport run. |
| staffDeploymentId | UUID | NOT NULL | Composite FK StaffDeployment | Crew member. |
| crewRoleCode | VARCHAR(30) | NOT NULL |  | DRIVER, PARAMEDIC, NURSE, OTHER. |
| assignedAt | TIMESTAMPTZ | NOT NULL |  | Assignment time. |
| releasedAt | TIMESTAMPTZ | NULL |  | Release time. |

### DietOrder  [TENANT | Other hospital services ]

Dietary order linked to an admission and relevant clinical diet requirement.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| dietOrderId | UUID | NOT NULL | PK | Diet order. |
| admissionId | UUID | NOT NULL | Composite FK Admission | Admission. |
| dietCode | VARCHAR(40) | NOT NULL |  | Configured diet type. |
| dietaryRestrictions | JSONB | NULL |  | Approved restriction structure. |
| orderedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Ordering clinician. |
| effectiveFrom | TIMESTAMPTZ | NOT NULL |  | Start. |
| effectiveTo | TIMESTAMPTZ | NULL |  | End. |
| status | VARCHAR(20) | NOT NULL |  | ACTIVE, PAUSED, COMPLETED, CANCELLED. |

### TransportRun  [TENANT | Other hospital services ]

Inter-facility or on-site patient transport run.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| transportRunId | UUID | NOT NULL | PK | Run. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| sourceHospitalId | UUID | NULL | FK Hospital.hospitalId | Origin hospital. |
| destinationHospitalId | UUID | NULL | FK Hospital.hospitalId | Destination. |
| vehicleAssetId | UUID | NULL | Composite FK Asset | Vehicle/ambulance. |
| crewDeploymentIds | JSONB | NULL |  | Crew deployment references validated by service. |
| departedAt | TIMESTAMPTZ | NULL |  | Departure. |
| arrivedAt | TIMESTAMPTZ | NULL |  | Arrival. |
| status | VARCHAR(24) | NOT NULL |  | REQUESTED, DISPATCHED, IN_TRANSIT, ARRIVED, CANCELLED. |

### MortuaryCase  [TENANT | Other hospital services ]

Mortuary intake, storage, chain of custody and release checklist.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| mortuaryCaseId | UUID | NOT NULL | PK | Case. |
| patientId | UUID | NULL | FK Patient.patientId | Patient record if identified. |
| encounterId | UUID | NULL | Composite FK Encounter | Associated encounter. |
| caseNumber | VARCHAR(60) | NOT NULL | UNIQUE(hospitalId,caseNumber) | Case number. |
| receivedAt | TIMESTAMPTZ | NOT NULL |  | Intake. |
| storageLocationCode | VARCHAR(40) | NULL |  | Storage slot. |
| legalHold | BOOLEAN | NOT NULL | DEFAULT false | Restricts release. |
| releasedAt | TIMESTAMPTZ | NULL |  | Release. |
| status | VARCHAR(24) | NOT NULL |  | RECEIVED, STORED, RELEASE_AUTHORIZED, RELEASED, UNDER_LEGAL_HOLD. |

### InfectionControlEvent  [TENANT | Other hospital services ]

Surveillance/outbreak/near-miss event linked to patient/ward where appropriate.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| hospitalId | UUID | NOT NULL | FK Hospital.hospitalId; tenant key | Owning hospital. |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| createdByUserId | UUID | NULL | FK GlobalUser.userId | Actor creating the row, when applicable. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| updatedByUserId | UUID | NULL | FK GlobalUser.userId | Actor making last update, when applicable. |
| infectionControlEventId | UUID | NOT NULL | PK | Event. |
| eventTypeCode | VARCHAR(40) | NOT NULL |  | INFECTION, OUTBREAK, NEEDLE_STICK, NEAR_MISS, OTHER. |
| patientId | UUID | NULL | FK Patient.patientId | Patient where applicable. |
| encounterId | UUID | NULL | Composite FK Encounter | Encounter. |
| wardId | UUID | NULL | Composite FK Ward | Ward. |
| reportedByUserId | UUID | NOT NULL | FK GlobalUser.userId | Reporter. |
| occurredAt | TIMESTAMPTZ | NULL |  | Event time. |
| status | VARCHAR(20) | NOT NULL |  | OPEN, INVESTIGATING, CONTROLLED, CLOSED. |

### ImmunizationRecord  [GLOBAL | Other hospital services ]

Longitudinal immunisation event attached to patient history.

| **Canonical field** | **PostgreSQL type** | **Nullability** | **Key / constraint** | **Definition and rule** |
| --- | --- | --- | --- | --- |
| createdAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Creation timestamp in UTC. |
| updatedAt | TIMESTAMPTZ | NOT NULL | DEFAULT now() | Last update timestamp in UTC. |
| immunizationRecordId | UUID | NOT NULL | PK | Record. |
| patientId | UUID | NOT NULL | FK Patient.patientId | Patient. |
| vaccineCode | VARCHAR(60) | NOT NULL |  | Configured vaccine code. |
| doseCode | VARCHAR(30) | NULL |  | Dose number/sequence. |
| administeredAt | TIMESTAMPTZ | NOT NULL |  | Administration time. |
| hospitalId | UUID | NULL | FK Hospital.hospitalId | Administering hospital. |
| administeredByUserId | UUID | NULL | FK GlobalUser.userId | Staff member. |
| source | VARCHAR(24) | NOT NULL |  | HMS, APPROVED_IMPORT, EXTERNAL_VERIFIED. |

# 12. Relationships, Constraints and Index Strategy

The following logical ERD views show the principal relationship paths. They are intentionally split by domain so the same core entities can be reviewed without one unreadable province-wide diagram. Field-level FK and unique rules remain in the data dictionary above. The final Prisma schema must generate the same relationships and tests.

## Global identity, hospitals and scoped access

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## Patient care and hospital encounters

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## OPD, doctor allocation and queue management

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## Laboratory and radiology orders, samples, studies and reports

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## IPD bed assignment, surgery and resource reservations

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## Pharmacy stock and financial ledger

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## HR, maintenance, complaints, audit and integration

Green nodes = global/provincial data. Blue nodes = hospital-scoped data. Arrows show the principal relationship only; complete FK paths are defined in field dictionaries and the relationship catalogue.

## 12.1 Mandatory relationship catalogue

| **Parent** | **Child / relationship** | **Cardinality and rule** |
| --- | --- | --- |
| District | Hospital | One District to many Hospitals; Hospital.districtId → District.districtId. Global registry relationship. |
| Hospital | HospitalDepartment | One Hospital to many active/configured departments; composite tenant ownership. |
| Hospital | StaffDeployment | One Hospital to many dated staff deployments; one GlobalUser may have deployments at multiple hospitals. |
| Patient | PatientIdentity | One Patient to one or more identity rows; active primary identity is controlled and duplicate hashes are prohibited. |
| Patient | Encounter | One Patient to many Encounters; Encounter includes exactly one hospitalId. |
| Encounter | ClinicalNote / Diagnosis / VitalObservation | One Encounter to many clinical records; source encounter is immutable to other hospitals except controlled amendments by authorized owner process. |
| Encounter | Admission | An Encounter may result in zero or one admission for that admission decision; the original encounter type is preserved. |
| Admission | BedAssignment | An Admission has assignment history; exactly one active assignment at a time unless an approved special care model explicitly says otherwise. |
| Bed | BedAssignment | A Bed has assignment history; no more than one active assignment at any instant. |
| Encounter | LaboratoryOrder / ImagingOrder | One Encounter to many diagnostic orders. Orders are created with the appropriate clinical command and routed to department worklists. |
| LaboratoryOrder | Specimen / LabResult | An order may require one or more specimens and one or more result components/versions; exact multiplicity is test-catalogue dependent. |
| ImagingOrder | ImagingStudy | An imaging order can result in one or more studies; PACS stores images; HMS stores identifiers, status and reports. |
| SurgicalRequest | SurgicalWaitingListEntry | One request has one governed waiting-list entry; priority and waiting history remain auditable. |
| OtProcedure | ResourceReservation | A planned operation reserves all required resources within one reservation group and transaction. |
| MedicationOrder | Dispense | A prescription may be dispensed in one or more events/lines; inventory movements post separately to StockLedger. |
| FeeSchedule | FeeScheduleVersion / FeeLine | Versioned approved rates; prior invoices store price and description snapshots so future changes never rewrite history. |
| Invoice | PaymentTransaction / DigitalReceipt | Payments refer to invoices; receipt is created only from a committed/confirmed payment. |
| Asset | MaintenanceTicket | One asset may have many maintenance tickets; maintenanceHold is cleared only after all active holds are resolved and required verification passes. |
| GlobalUser | AuditEvent / UserRoleAssignment | All privileged actions, data reads and role assignments are attributable to an actor or service identity. |
| Business transaction | OutboxEvent | Outbox row is inserted in the same PostgreSQL transaction as the business change that requires external processing. |

## 12.2 Required database constraints

| **ID** | **Constraint / invariant** |
| --- | --- |
| PK-001 | Every entity has exactly one stable UUID primary key with the canonical entity-specific field name. |
| TEN-001 | Every tenant-owned table has hospitalId NOT NULL. |
| TEN-002 | Tenant child FKs include hospitalId in the relationship/constraint where the parent is tenant-owned, preventing Hospital A rows from referencing Hospital B rows. |
| TEN-003 | Global tables do not carry hospitalId unless explicitly classified GLOBAL/HYBRID in this document. |
| PAT-001 | Patient.patientId is the patient primary key; CNIC/B-Form values never serve as a PK or FK. |
| PAT-002 | PatientIdentity.identityLookupHash is unique province-wide; compute as keyed HMAC(identityType + normalizedIdentityNumber). Encrypt identityNumberEncrypted at application/service layer. |
| PAT-003 | A normal registration must have a valid CNIC or B-Form identity row; emergency temporary patient creation is a separate explicitly flagged exception and must be reconciled. |
| BED-001 | Partial unique index: one active BedAssignment per bedId where assignmentStatus=ACTIVE. |
| BED-002 | Partial unique index: one active BedAssignment per admissionId where assignmentStatus=ACTIVE. |
| QUE-001 | Unique (queueId, serviceDate) in QueueCounter; token increments and QueueTicket insert in one serializable/locked transaction. |
| QUE-002 | Unique (hospitalId, queueId, serviceDate, tokenNumber) and unique (hospitalId, idempotencyKey) in QueueTicket. |
| QUE-003 | QueueEvent is append-only; state transition is checked against the canonical QueueTicket state machine. |
| SCH-001 | No overlapping reservations for a reservable resource within an overlapping time range; implement via exclusion constraint or transactionally locked reservation service. |
| SCH-002 | OT reservation group must validate surgeon, theatre, anaesthesia staff, equipment, PACU/recovery and required bed-class capacity before commit. |
| FIN-001 | FeeScheduleVersion periods cannot overlap for the same scope/schedule unless a formally approved priority rule allows it. |
| FIN-002 | Financial values use NUMERIC, never FLOAT. Previous invoice line unitAmount/description snapshots remain unchanged after a rate update. |
| FIN-003 | Refund/adjustment maker and checker are distinct when approval policy requires two-person control. |
| INV-001 | StockLedger is append-only. Corrections use compensating movement rows; stock balance is reconciled to ledger. |
| INT-001 | OutboxEvent is atomically inserted with the business transaction and has a unique idempotencyKey. |
| AUD-001 | AuditEvent is append-only, tamper-evident, restricted to service-level write paths and not deletable by application roles. |
| CFG-001 | Hospital service/department/configuration rows must reflect actual hospital capability and must not expose unconfigured services. |
| ROLE-001 | UserRoleAssignment scope consistency check: PROVINCE has neither districtId nor hospitalId; DISTRICT has districtId only; HOSPITAL has hospitalId only. |
| ROLE-002 | Prevent overlapping duplicate UserRoleAssignment periods for the same user, role and scope; apply role hierarchy/delegation checks before assignment. |
| PAT-004 | Only one PatientIdentity row may be isPrimary=true for a patient at a time; replacing an identity preserves the old row as historical/non-primary. |
| AUTH-001 | Password credentials store Argon2id hashes only. One-time code challenges store a hash, expiry and attempt count; raw OTP values are never persisted. |
| REF-001 | RecordCorrectionRequest and RecordAmendment target Patient or PatientIdentity through typed FKs; avoid free-form target table/id pairs. |
| IMG-001 | Direct-access ImagingOrder is permitted only when its ImagingProcedureCatalog.directAccessAllowed is true and an active approval reference exists. |
| RES-001 | ResourceReservation and HousekeepingTask use typed target FK columns with a CHECK that exactly one target is set. |
| ONB-001 | Hospital.status cannot become ACTIVE until required HospitalGoLiveCheck items pass and authorized go-live approval is recorded. |

## 12.3 Index strategy

Global patient identity lookup: unique index on identityLookupHash; encrypted identity numbers are not indexed directly. Patient name/date-of-birth searches require a reviewed privacy and performance strategy.

Tenant hot queries: composite indexes begin with hospitalId, then queue/status/date/department or other workload-specific columns.

Queue: (hospitalId, queueId, serviceDate, state, priorityCode, issuedAt) and unique token constraint; query plans must be load-tested.

Encounter: (hospitalId, patientId, openedAt DESC), (hospitalId, status, encounterType, openedAt), with access controlled by clinical purpose.

Beds: (hospitalId, wardId, operationalStatus, maintenanceHold); active-assignment partial indexes.

Diagnostics: (hospitalId, status, priorityCode, orderedAt), (hospitalId, modalityCode, status, scheduledAt).

Finance: (hospitalId, business date/postedAt, type/status) plus unique invoice/receipt and idempotency keys.

Audit/outbox: time-partitioning or archival strategy may be applied after workload/retention policy is approved; index by occurredAt, actorUserId, hospitalId, resourceType/resourceId, correlationId and status as required.

Use EXPLAIN/ANALYZE and realistic synthetic data before adding indexes. Do not add indexes blindly; measure read/write impact.

# 13. State Machines and Transaction Invariants

| **Entity/process** | **Canonical states** | **Invariant** |
| --- | --- | --- |
| Patient identity | PENDING, VERIFIED, FAILED, UNAVAILABLE, SIMULATED, UNVERIFIED_EMERGENCY | Normal verified identity is required for routine registration. SIMULATED must never be presented as official NADRA verification. Emergency care must not wait for identity completion. |
| Hospital | DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED | Activation only after onboarding checklist, department and user configuration, technical tests, UAT and approval. |
| Encounter | OPEN, IN_PROGRESS, ADMITTED, REFERRED, DISPOSITIONED, CLOSED | Preserve original encounter type and source. Admission links to the originating encounter; does not overwrite it. |
| Admission | REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED, TRANSFERRED, DISCHARGED, CANCELLED | Admission and active bed assignment commit transactionally. |
| BedAssignment | ACTIVE, RELEASED, CANCELLED | Historical rows retained. One active assignment per bed and one active assignment per admission. |
| QueueTicket | WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED, CLOSED | Each transition generates QueueEvent. Pharmacy dispense status is separate. |
| Laboratory order | ORDERED, IN_PROGRESS, RESULT_ENTERED, VERIFIED, RELEASED, CANCELLED | The specimen has its own state machine and rejection/recollection pathway. |
| Specimen | ORDERED, COLLECTED, RECEIVED, IN_PROCESS, REJECTED, RECOLLECTION_REQUIRED, COMPLETED, CANCELLED | Barcode identifies the specimen; rejection reason and recollection history are preserved. |
| Imaging order/study | ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED, REPORT_PENDING, REPORTED, RELEASED, CANCELLED | PACS failure must not lose the HMS order; study identifier/status reconciliation required. |
| Maintenance | OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS, RESOLVED_PENDING_VERIFICATION, VERIFIED, CLOSED, REOPENED | Resolving a ticket does not automatically return an occupied/cleaning/unsafe asset to service. |
| Outbox event | PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED, DEAD_LETTER, REQUIRES_REVIEW | At-least-once worker delivery; idempotent receiver; durable attempts and manual review of terminal failures. |
| Complaint | OPEN, TRIAGED, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, REOPENED | Assignment and event history are retained. |
| Financial adjustment | REQUESTED, UNDER_REVIEW, APPROVED, POSTED, REJECTED, REVERSED | No silent alteration. Maker-checker and compensating transaction rules. |
| Imaging report | DRAFT, SIGNED, AMENDED, RELEASED | A signed report correction creates a linked amendment; previous version remains available to authorized users. |
| Schedule version | DRAFT, PENDING_APPROVAL, APPROVED, PUBLISHED, SUPERSEDED | Changes carry reason, actor, approver, effective time, impact assessment and notifications. |

## 13.1 Atomic transaction invariants

Create QueueTicket + allocate QueueCounter number + persist idempotency key in one database transaction.

Create Admission + activate BedAssignment + update bed operational state + update Encounter disposition in one transaction.

Create OT procedure + all resource reservations in one transaction after conflict checks; no partial reservation group may remain active after failure.

Post medication dispense + corresponding StockLedger movements + Dispense/DispenseLine in one transaction.

Post payment + billing ledger/payment record + receipt generation eligibility in one transaction; a receipt cannot exist without committed payment.

Create refund/financial adjustment request separate from posting; approval and posting use distinct authorized controls.

Business operation + OutboxEvent insertion occur in one PostgreSQL transaction. External network calls occur after commit in background workers.

Record correction is a request/approval/amendment flow. Do not overwrite finalized clinical, identity, financial or audit history.

Maintenance resolution changes maintenanceHold only after verification; restore operational availability according to current physical/clinical state, not a hard-coded AVAILABLE/ACTIVE value.

# 14. Cross-Module Contracts and Developer Rules

## 14.1 Shared project source of truth

| **Contract artefact** | **Location (proposed canonical repository path)** | **Rule** |
| --- | --- | --- |
| Prisma schema | prisma/schema.prisma | Only authoritative database schema. All module PRs modify it through reviewed migrations. |
| Migrations | prisma/migrations/ | Append-only migration history; never edit a migration already applied to shared environments. |
| Shared enums/catalogues | packages/shared/src/catalogues/ or shared/catalogues/ | One canonical code/value list; modules import, never redefine. |
| Shared TypeScript types | packages/contracts/src/ | One canonical DTO/type per cross-module command, query and event. |
| Domain commands | domain/<domain>/commands/ | One authorized write path for web actions, workers and webhooks. |
| Domain queries | domain/<domain>/queries/ | Read models with purpose/scope enforcement. |
| Event contracts | contracts/events/ | Versioned event names and payload schemas. |
| Permission catalogue | docs/security/permission-matrix.xlsx or equivalent versioned source | Canonical role x action x resource x scope matrix. |
| Data dictionary | docs/data/master-data-dictionary.docx (this document source) + machine-readable manifest | Update same pull request as schema changes. |
| Architecture decisions | docs/architecture/adr/ | Every change to domain ownership, data lifecycle or integration semantics needs ADR review. |

## 14.2 Naming examples (must match exactly)

| **Correct** | **Not permitted as alternate application names** | **Reason** |
| --- | --- | --- |
| patientId | patientID, patient_id, cnic | One canonical patient key. |
| staffDeploymentId | doctorId, doctorID, doctor_id | Doctor is a staff deployment in a hospital; use deployment key where scheduling is hospital-scoped. |
| hospitalId | hospitalID, hospital_id, tenantId | One tenant discriminator. |
| encounterId | visitId, encounterID, encounter_id | One canonical care episode key. |
| queueTicketId | tokenId, queue_ticket_id | Token number is a display sequence; queueTicketId is entity key. |
| imagingOrderId | radiologyRequestId, imaging_order_id | One canonical order entity. |
| medicationOrderId | prescriptionId, medication_order_id | Canonical entity is MedicationOrder; Prescription is a legacy term/alias only. |
| bedAssignmentId | admissionBedId, bed_id | BedAssignment carries occupancy history; Bed remains the resource. |
| paymentTransactionId | paymentId, transaction_id | Use precise domain identifier. |
| createdAt | created_on, createdDateTime | UTC instant, uniform suffix. |

## 14.3 Required cross-module command envelope

Every mutating command must use the same logical envelope. Exact implementation types are finalized in the contracts package, but all modules must carry the same semantics:

| **Property** | **Type** | **Requirement** |
| --- | --- | --- |
| commandId | UUID | Unique request/command ID. |
| actorUserId | UUID or service identity | Authenticated human or service actor. |
| hospitalId | UUID or null for global action | Resolved by trusted server context; never blindly accepted from client. |
| correlationId | UUID | Trace across modules, workers and integration attempts. |
| idempotencyKey | UUID | Required for retryable/duplicate-sensitive operations. |
| reasonCode | string or null | Mandatory for overrides, correction, cancellation, financial adjustment and break-glass as policy requires. |
| payload | versioned typed object | Validated shared contract; no untyped arbitrary object. |
| expectedVersion | integer or timestamp | Required for optimistic concurrency on versioned resources. |

## 14.4 Pull request and AI-agent integration rules

Each module has a named owner and allowed schema/API surface. Two parallel agents must not independently create the same entity or rename shared fields.

Before implementation, the agent receives: architecture v1.5, SRS v0.1, this dictionary, its module specification, permission matrix, relevant ERD, state-machine and API/event contracts.

Before code generation, check that the model, field, enum, function and event name already exists in the shared contract. Propose a contract change instead of inventing an alias.

Every PR includes: migration, updated data dictionary, generated client/type check, unit tests, integration/contract tests, permission/tenant tests, audit behavior and seed fixtures where relevant.

No two branches may edit the same Prisma model without coordination. Schema changes are merged in dependency order; rebase and regenerate Prisma client after schema integration.

CI must run formatting, lint, strict TypeScript, Prisma format/validate/generate, migration-from-empty test, migration-upgrade test, unit tests, cross-module contract tests, tenant isolation tests and relevant end-to-end tests.

No direct SQL bypass, raw Prisma client, duplicate service DTO, or second source of business rules. Reviewed raw SQL must be tenant-qualified and covered by security tests.

Generated code and AI output are proposals only. Human review remains mandatory, especially for clinical, security, tenancy and financial logic.

# 15. Data Security, Privacy, Retention and Recovery

| **Data/control** | **Canonical rule** |
| --- | --- |
| Identity numbers | Store encrypted CNIC/B-Form ciphertext; use HMAC lookup hash for unique search; never log full identity number. |
| Clinical narrative | Encrypt sensitive notes, report text and complaint narratives; access based on care role/need and hospital context. |
| Patient longitudinal view | Projection from source encounters; authorized clinicians may view relevant history across hospitals for care; monitor/DC dashboards never expose identifiable patient records. |
| Hospital encounter write | Only the originating hospital and appropriately authorized users may amend its encounter; cross-hospital clinicians read relevant history but do not modify the original encounter. |
| Admin/monitor boundary | Super Admin manages system/users but has no automatic unrestricted clinical chart access. DC and monitors are read-only aggregate. Hospital Admin manages hospital operations without automatic clinical chart access. |
| Break-glass | Short-lived, reason-coded, audited clinical access; alerts and retrospective review. Exact maximum duration/reviewer SLA TBD. |
| Passwords/secrets | Argon2id password hashing; MFA for privileged roles; secrets in managed vault; no secrets/patient data in Git or AI prompts. |
| Encryption | TLS for all traffic; database volumes and backups encrypted at rest; managed keys and rotation; field-level encryption for highly sensitive values. |
| Audit events | Log sensitive reads, creates, changes, exports, approvals, role changes, failed/denied access, workers and integration activity. Append-only and tamper-evident. |
| Retention | Apply approved provincial records schedule and applicable law. Ten-year audit retention mentioned earlier remains a proposal until formally confirmed. |
| Backups/DR | Primary + synchronous standby, separate geographic DR, independent encrypted/immutable backups; restore and failover drills required. |
| Development data | Synthetic only. Seed records clearly separated from production; no real CNICs, medical records or production credentials. |

# 16. Seed Data and Environment Separation

Seed data must resemble real hospital operations but must be synthetic and clearly marked as development/test data.

Hospitals already named in the architecture (LRH, KTH, MMC and sample DHQ/THQ configurations) may be represented in development fixtures; realistic production claims or staffing must not be implied.

Seed sets cover patients with CNIC/B-Form-shaped synthetic identifiers, temporary emergency patients, doctors and staff deployments, departments, specialties, schedules, queues, beds, medicines, lab tests, imaging modalities, stock batches, fee schedules, complaints and audit events.

Use deterministic seed IDs where repeatable integration tests need stable references; ensure generated identity hashes never collide and cannot correspond to a real person identity.

Provide reset scripts for local/dev/test databases. Never point seed/reset scripts at staging/production. Require explicit environment guard and confirmation.

Keep dev, test, staging and production secrets, data and provider configuration isolated. SIMULATED provider responses must carry environment=SIMULATED and cannot be reported as official NADRA or payer confirmation.

# 17. TBD Register and Sign-off Checklist

These values are intentionally not invented in this logical data model. They must be decided by the named owner before the affected implementation or live workflow is approved.

| **ID** | **Decision still required** | **Decision owner** | **When required** |
| --- | --- | --- | --- |
| DB-TBD-01 | Final terminology/code systems and local coding profile for diagnosis, procedures, medicines, laboratory analytes, units and imaging studies. | Clinical Informatics / Ministry or approved terminology steward | Before clinical schema freeze. |
| DB-TBD-02 | CNIC/B-Form normalization rules, official verification request/response schema, matching/reconciliation authority and correction process. | Government identity counterpart + Privacy/Legal | Before official identity integration. |
| DB-TBD-03 | Exact required fields for patient demographic/legal guardian and mandatory fields under applicable policy. | Patient administration + Legal/Governance | Before registration module acceptance. |
| DB-TBD-04 | Detailed clinical note, diagnosis, vital, allergy and medication data profiles. | Clinical Informatics / specialty SMEs | Before relevant module build. |
| DB-TBD-05 | Approved clinical urgency/triage categories, queue priority policies, reassessment periods and escalation protocols. | Clinical Safety Board | Before ER/OPD production use. |
| DB-TBD-06 | OPD capacity values, consultation duration assumptions, doctor recommendation weights and over-capacity policy. | Hospital Clinical Leadership | During pilot hospital onboarding. |
| DB-TBD-07 | Laboratory test catalogue, analytes, reference ranges, units, collection requirements, critical thresholds and verification roles. | Lab Director / Pathology Governance | Before lab acceptance. |
| DB-TBD-08 | Radiology modality/procedure catalogue, prep protocols, contrast safety checks, critical reporting and PACS/RIS interface fields. | Radiology Lead / Clinical Safety | Before radiology acceptance. |
| DB-TBD-09 | OT priority bands, surgical wait-time targets, procedure duration algorithm, required resource classes and override policy. | OT Governance / Anaesthesia / Surgery | Before OT scheduling acceptance. |
| DB-TBD-10 | Ward classes, bed fallback policy, isolation requirements and admission/transfer authority. | Hospital Clinical Leadership | During pilot onboarding. |
| DB-TBD-11 | Approved medicine formulary, dose/unit representation, controlled medicine policy and inventory UOM. | Pharmacy & Therapeutics Committee | Before pharmacy build/production. |
| DB-TBD-12 | Blood bank compatibility/crossmatch rules, screening and transfusion reaction protocols. | Transfusion Medicine / Clinical Safety | Before blood bank module. |
| DB-TBD-13 | Fee values, exemption schedules, price scope and approval thresholds; no example amounts in this document are official. | Provincial Finance Authority | Before billing production use. |
| DB-TBD-14 | Refund/adjustment approval thresholds and financial maker-checker policy. | Finance Authority / Audit | Before financial production use. |
| DB-TBD-15 | Government record retention schedule, legal hold, medico-legal disclosure and patient access policy. | Legal / Records Authority / Government | Before production data migration. |
| DB-TBD-16 | External provider schemas, auth, credentials, sandbox/production certification and SLAs for NADRA, Sehat Card, SMS, PACS, LIS and RIS. | Government/vendor integration owners | Before enabling official providers. |
| DB-TBD-17 | Exact data residency, hosting topology, DR site, RPO/RTO validation and encryption key management. | Government IT / Infrastructure Authority | Before production hosting approval. |
| DB-TBD-18 | Hospital onboarding checklist by facility tier and test evidence templates. | Programme Owner / Hospital Director / QA | Before each hospital activation. |
| DB-TBD-19 | District list and official hospital codes/facility tiers from authoritative government registry. | Provincial Health Department | Before master data migration. |
| DB-TBD-20 | Whether a patient may maintain multiple active identity documents and process for replacement, correction and disputed identity. | Identity Governance / Legal | Before identity service completion. |
| DB-TBD-21 | Finalize any unavoidable polymorphic event references (audit resource, outbox aggregate, stock movement source) and prove source identity through typed event contracts or dedicated reference tables. | Data Architect / Backend Lead | Before Prisma schema freeze. |

## 17.1 Review/sign-off checklist

| **Checklist item** | **Approver/owner** | **Status** |
| --- | --- | --- |
| Data model reviewed | Database Architect / Technical Lead | Pending |
| Clinical data and state models reviewed | Clinical Informatics Lead | Pending |
| Hospital operations and onboarding model reviewed | Pilot Hospital Operations Lead | Pending |
| Roles and cross-hospital access rules reconciled with permission matrix | Security Lead / Product Owner | Pending |
| Fee/finance fields approved | Finance Authority | Pending |
| Privacy, retention and legal constraints approved | Privacy/Legal Authority | Pending |
| Integration schemas confirmed or formally deferred behind simulated adapters | Integration Lead / Government counterpart | Pending |
| ERD cardinalities and tenant FKs validated | Database Architect / Security Lead | Pending |
| Prisma schema generated and validated from this reviewed baseline | Backend Lead | Not started |
| Migration from empty DB and migration-upgrade test passed | Backend Lead / QA | Not started |
| Representative seed data and contract test fixtures created | QA / Module Leads | Not started |
| All participating module developers/AI agents acknowledge shared naming contract | Technical Lead | Not started |

| **DEVELOPMENT GATE  **Do not start parallel feature implementation until the data architect, technical lead and product owner approve the canonical model, and the initial Prisma schema passes validation and migration tests. Clinical/finance/legal TBDs may remain open only for modules that do not depend on them; the affected module cannot be accepted for live use until its TBDs are resolved. |
| --- |

# Appendix A. Canonical Enum and Code Catalogues

| **Catalogue / enum** | **Canonical values** |
| --- | --- |
| IdentityType | CNIC, B_FORM |
| IdentityVerificationStatus | PENDING, VERIFIED, FAILED, UNAVAILABLE, SIMULATED |
| PatientStatus | ACTIVE, MERGED, INACTIVE |
| AccountStatus | INVITED, ACTIVE, SUSPENDED, LOCKED, DISABLED |
| RoleScopeType | PROVINCE, DISTRICT, HOSPITAL |
| HospitalStatus | DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED |
| EncounterType | ER, OPD, IPD |
| EncounterStatus | OPEN, IN_PROGRESS, ADMITTED, REFERRED, DISPOSITIONED, CLOSED |
| AdmissionStatus | REQUESTED, APPROVED, WAITING_FOR_BED, ADMITTED, TRANSFERRED, DISCHARGED, CANCELLED |
| BedOperationalStatus | AVAILABLE, OCCUPIED, CLEANING, RESERVED, OUT_OF_SERVICE |
| BedAssignmentStatus | ACTIVE, RELEASED, CANCELLED |
| QueueTicketState | WAITING, CALLED, IN_SERVICE, SERVED, NO_SHOW, SUSPENDED, CANCELLED, CLOSED |
| QueueType | ER, OPD, LAB, RADIOLOGY, PHARMACY, BLOOD_BANK, OTHER |
| DiagnosticPriority | STAT, URGENT, INPATIENT, ROUTINE |
| SpecimenState | ORDERED, COLLECTED, RECEIVED, IN_PROCESS, REJECTED, RECOLLECTION_REQUIRED, COMPLETED, CANCELLED |
| ImagingState | ORDERED, SCHEDULED, ARRIVED, IN_PROGRESS, COMPLETED, REPORT_PENDING, REPORTED, RELEASED, CANCELLED |
| MaintenanceStatus | OPEN, ACKNOWLEDGED, IN_PROGRESS, AWAITING_PARTS, RESOLVED_PENDING_VERIFICATION, VERIFIED, CLOSED, REOPENED |
| OutboxStatus | PENDING, PROCESSING, RETRY_WAIT, SUCCEEDED, DEAD_LETTER, REQUIRES_REVIEW |
| FinancialAdjustmentStatus | REQUESTED, UNDER_REVIEW, APPROVED, POSTED, REJECTED, REVERSED |
| ProviderEnvironment | SIMULATED, SANDBOX, OFFICIAL_PRODUCTION |
| ModuleHealthState | HEALTHY, DEGRADED, MAINTENANCE, UNAVAILABLE |

These are canonical starting values. New values require a reviewed change to the shared catalogue, backward-compatibility assessment, migration/contract tests and documentation update. Clinical classification values and legally controlled catalogues are subject to the relevant authority approval.

# Appendix B. Deprecated / Non-Canonical Naming Map

| **Avoid / legacy term or pattern** | **Canonical rule** |
| --- | --- |
| Patient.cnic as PK | Patient.patientId is PK; PatientIdentity stores CNIC/B-Form. |
| Patient.cnic / patientCnic FK | Use patientId on all relationships. Identity is a lookup attribute only. |
| GlobalUser.id | GlobalUser.userId. |
| StaffDeployment.userId | Retained as FK to GlobalUser.userId; staff deployment itself is staffDeploymentId. |
| Hospital.id | Hospital.hospitalId. |
| Hospital tenant model | Hospital is GLOBAL. HospitalDepartment and all hospital operations are TENANT. |
| Prescription | MedicationOrder + MedicationOrderLine are canonical; “prescription” is user-facing terminology only. |
| Vitals | VitalObservation is canonical. |
| SampleCollection / SpecimenBarcode | Collection details and specimenBarcode are fields on Specimen unless a verified laboratory vendor contract requires a separate event entity. |
| PACSStudyReference | pacsStudyUid and PACS status are fields on ImagingStudy; create a separate mapping table only if one HMS study has multiple PACS references. |
| PACU/RecoverySlot | RecoverySlot is canonical. |
| LabWorklist | LabWorklistItem is canonical. |
| Dispensed queue status | QueueTicket state and Dispense status are separate state machines. |
| Bed.admissionId | BedAssignment history links Bed and Admission; Bed does not hold a permanent admission FK. |
| Redis token counter as authority | QueueCounter in PostgreSQL is authoritative; Redis is rebuildable cache/pub/sub. |
| maintenance lock = resource status | maintenanceHold is separate from operationalStatus; verification and current state govern release. |
| enqueue outbox after commit | OutboxEvent must be inserted inside the same transaction as the triggering business operation. |
| Server Actions sole writer literal | All writes use shared domain command services invoked by Server Actions, workers and webhooks; all enforce the same policies. |

# Appendix C. Module Ownership and Dependency Matrix

| **Module owner** | **Primary data entities** | **Dependencies** |
| --- | --- | --- |
| Hospital registry / onboarding | Hospital, District, DepartmentTemplate, HospitalDepartment, HospitalConfigurationVersion, HospitalGoLiveCheck | Patient, users, all tenant modules |
| Identity / access | Patient, PatientIdentity, GlobalUser, Role, Permission, UserRoleAssignment, StaffDeployment | All modules; foundational |
| Patient care / encounters | Encounter, ClinicalNote, Diagnosis, VitalObservation, Referral, DischargeSummary, PatientAllergy | Queues, diagnostics, IPD, pharmacy, finance |
| OPD / queues | DoctorSchedule, DoctorCapacity, OPDAppointment, Queue, QueueCounter, QueueTicket, QueueEvent | Identity, encounter, HR schedule, ER/Lab/Radiology/Pharmacy |
| Laboratory | LaboratoryTest, LaboratoryOrder, Specimen, LabWorklistItem, LabResult, ResultVerification, CriticalResultAlert | Encounter, queue, patient, notifications |
| Radiology | ImagingResource, ImagingOrder, ImagingAppointment, ImagingStudy, RadiologyReport, amendments/alerts | Encounter, queue, PACS/RIS, notifications |
| IPD / beds | Ward, Bed, Admission, BedAssignment, WardTransfer, HousekeepingTask | Encounter, maintenance, OT, finance |
| OT / surgery | SurgicalRequest, SurgicalWaitingListEntry, OtTheatre, OtSession, OtProcedure, ResourceReservation, RecoverySlot | IPD, HR schedules, assets, anesthesia/recovery capacity |
| Pharmacy / stores / CSSD | Medicine, FormularyItem, PharmacyLocation, stock batches/ledger, MedicationOrder, Dispense, StoreIndent, GoodsReceipt, SterilizationLoad, SterilePack | Encounter, finance, supply chain, OT |
| HR / rostering | Roster, ShiftAssignment, AttendanceEvent, LeaveRequest, TrainingRecord, CoverageDemand, FairnessLedger, StaffTransferOrder | Identity, hospital department, OPD/OT and all staffed workflows |
| Maintenance / IT support | Asset, MaintenanceTicket, assignments/logs/verification, ITSupportTicket | Beds, OT, radiology assets, hospital configuration |
| Finance | FeeSchedule/version/line, BillingLedger, Invoice, PaymentTransaction, Receipt, Refund, Adjustments, CashierShift, Reconciliation, PayerClaim | All billable modules, provider adapters |
| Complaints / correction | PatientComplaint, ComplaintAssignment/Event, RecordCorrectionRequest, RecordAmendment | Patient service, medical records, billing and audit |
| Integration / platform | OutboxEvent, WebhookReceipt, IntegrationAttempt, ReconciliationCase, Notification, AuditEvent, SecurityAlert, ModuleHealthStatus | All modules and external provider adapters |

# Appendix D. Development Handoff Record

Database Architect: translate this logical dictionary into executable Prisma models and migrations; validate FK paths, partial unique indexes, exclusion constraints and tenant isolation.

Backend Lead: publish the canonical data access/command layer and TypeScript contracts; generated clients/types must be consumed by all modules.

Frontend Lead: consume only published query/command contracts; do not mirror database field names inconsistently in custom forms or API payloads.

QA Lead: build migration, constraint, concurrency, idempotency, cross-hospital authorization and lifecycle tests directly from this dictionary.

Clinical Informatics Lead: resolve clinical terminology, triage, order catalogue, result and retention-related TBDs.

Finance/Legal/Government counterparts: approve fee schedules, refunds, retention, identity provider and payer contracts before activation.

| **NEXT STEP  **Conduct a structured review of this v0.1 logical ERD with the technical lead and clinical/finance owners. After the model is approved, generate prisma/schema.prisma, migration scripts and machine-readable shared contracts from the same canonical definitions. |
| --- |

Database ERD & Data Dictionary v0.1  •  10 November 2026 | Page