# KP Provincial HMS — E2 Technical Validation Report v0.1

**Date:** 12 November 2026  
**Deliverable:** E2 — Authoritative Prisma Schema  
**Result:** **Static reconciliation passed with review findings; executable validation blocked by unavailable tooling/database.**

## 1. Executive result

The candidate schema and supplemental SQL were checked offline against their internal structure. The static checks confirm that the generated inventory and FK mapping are internally consistent. They do **not** prove that Prisma accepts the schema or that PostgreSQL can apply the migration.

| Check | Result |
|---|---:|
| Prisma models | 145 |
| Scalar fields | 1,809 |
| Prisma relation object fields | 1,298 |
| Prisma relation pairs | 649 |
| SQL foreign keys | 649 |
| Unique FK constraint names | 649 |
| Tenant-qualified composite FKs | 152 |
| Prisma `map` attributes | 941; no duplicates |
| FK child/parent columns present | Pass |
| FK target columns declared unique | Pass |
| Prisma relation fields/references exist | Pass |
| Supplemental CHECK constraints | 6 |
| Supplemental exclusion constraints | 9 |
| Supplemental triggers | 10 |
| Supplemental partial unique indexes | 3 |

The 152 composite FKs are present in the SQL and their referenced target column sets are backed by declared unique keys. All 649 SQL FKs point to existing candidate model/field names. The 649 Prisma relation pairs also have matching local and referenced fields.

## 2. Findings requiring correction or owner decision

### E2-F01 — Scope discriminator checks are missing (P1)

The source data dictionary gives explicit `scopeType`/`hospitalId` rules for several models, but the current SQL only enforces the corresponding rule on `UserRoleAssignment`.

Missing database checks identified:

- `ScheduleVersion`: `PROVINCE` must have `hospitalId IS NULL`; `HOSPITAL` must have `hospitalId IS NOT NULL`.
- `FeeSchedule`: same province-versus-hospital scope rule.
- `OutboxEvent`: `hospitalId` is required for hospital scope and absent for province scope.
- `AuditEvent`: the permitted scope values must be enforced, and `HOSPITAL` scope must have a `hospitalId`.

A proposed follow-up SQL patch is included at `review_patches/e2_scope_integrity_followup_v0.1.sql`. It is deliberately separate from the original migration and must be reviewed before merge.

### E2-F02 — OT session schedule-version ownership is not enforced (P1)

The source data dictionary labels `OtSession.scheduleVersionId` as a **Composite FK to ScheduleVersion**. The current Prisma line comment also claims the physical FK is composite and tenant-qualified, but the SQL actually creates:

`OtSession.scheduleVersionId -> ScheduleVersion.scheduleVersionId`

as a single-column FK.

`ScheduleVersion` is a global model that may represent either a province-wide version (`scopeType=PROVINCE`, `hospitalId=NULL`) or a hospital-specific version (`scopeType=HOSPITAL`, `hospitalId` required). The current single-column FK proves only that the version ID exists; it does not prevent an OT session for Hospital A from referencing a hospital-specific version for Hospital B.

The proposed follow-up patch uses a conditional trigger: province-wide versions may be reused across hospitals; hospital-specific versions must match the OT session hospital. It also prevents changing the scope/owner after a session references the version. The Architecture Board / Data Architect must confirm that this is the intended interpretation of the source's “Composite FK” notation before it is adopted.

### E2-F03 — No base migration exists yet (P1 for executable validation)

The package currently contains the supplemental constraints migration only. It is designed to run **after** Prisma generates and the team reviews an initial base migration that creates the 145 tables, primary keys, unique targets and supporting indexes. The package README describes this sequence; the base migration has not yet been generated.

### E2-F04 — E10 fixture verification remains blocked (P1 for seed/CI acceptance)

The E10 source archive/manifest was not present in the accessible Library files or mounted E2 source set for this validation run. The E2 candidate therefore cannot be declared seed-compatible. Obtain the E10 pack, pin its manifest/checksums and verify that its fixture schema version matches the final E2 schema before using it in CI or staging.

### E2-F05 — Audit district scope needs a data-owner decision (P2)

`AuditEvent.scopeType` includes `DISTRICT`, but the model has no `districtId` field. The proposed patch only requires `hospitalId` for HOSPITAL events and preserves any hospital context on other scope types. The Data Architect/Security Lead should decide whether district-level audit events require an explicit `districtId` field or whether the target district is always resolved from another immutable reference.

## 3. Execution checks not run

The active environment has Node.js v22.16.0 and npm v10.9.2, but no installed Prisma CLI, PostgreSQL client/server binaries or Docker executable. An `npx prisma@7` fetch attempt timed out, and the npm cache contains no Prisma packages.

Consequently, these checks are **NOT RUN**, not passed:

- `prisma format`
- `prisma validate`
- `prisma generate`
- TypeScript strict build against the generated client
- Migration creation from an empty PostgreSQL database
- Apply the supplemental migration and proposed scope patch in PostgreSQL
- Migration upgrade/rollback rehearsal
- Cross-hospital FK/tenant-negative integration tests
- Exclusion constraint, partial unique, CHECK, trigger and concurrency tests
- E10 deterministic seed/reset compatibility

No database connection was available. No migration was applied to any database.

## 4. Required next execution sequence

1. In the real development repository, pin the selected Prisma ORM v7 toolchain and driver adapter; commit the package manifest and lockfile.
2. Copy the candidate schema and Prisma config into the repository and set a disposable development `DATABASE_URL`.
3. Run `prisma format`, `prisma validate` and `prisma generate` with the pinned CLI; compile the generated client in the real TypeScript project.
4. Generate and review the initial migration from an empty disposable PostgreSQL database.
5. Apply the E2 supplemental migration, then the separately reviewed scope-integrity patch.
6. Run clean migration, upgrade, restore/rollback, target uniqueness, tenant-negative, scope discriminator, OT schedule scope, exclusion and concurrency tests.
7. Verify E10 fixture archive/manifest/checksums and seed only local/dev/test environments.
8. Obtain Data Architect, Technical Lead, Security Lead and Product Owner sign-off; attach clinical/finance/legal approvals for affected fields and workflows.

## 5. References

This report was reconciled with the current E2 package, the Master Database ERD & Data Dictionary v0.1, API & Module Contracts v0.1, Roles & Permissions Matrix v0.1, SRS v0.1, Master Module Specifications v0.1, E7, E8, E9 and E11 where present in the project Library.

Official Prisma v7 references consulted for the commands and runtime assumptions:

- [Prisma CLI v7](https://www.prisma.io/docs/cli/v7)
- [Prisma v7 schema validation](https://docs.prisma.io/docs/cli/v7/validate)
- [Prisma v7 relation modes](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/relation-mode)
- [Prisma Client v7 setup](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/introduction)

## 6. Reproducibility

`validation/validate_e2_static.py` reruns the offline structural checks. Its machine-readable output is in `validation/static_validation_results.json`. These checks are intentionally described as static; they do not substitute for Prisma or PostgreSQL execution.
