# KP Provincial HMS: instructions for any Claude session

Read this file fully, then `docs/PROGRESS.md`. Do not start coding before you have read both.

## What this project is
A provincial Hospital Management System for Khyber Pakhtunkhwa: **one modular monolith** (Next.js + TypeScript + Prisma 7 + PostgreSQL 16 + Redis),
one codebase, one shared database, many hospitals as **tenants** (`hospitalId`). The 19 modules (M01-M19) are ownership boundaries inside
one deployable app. They are NOT microservices. Hospitals, departments and services are configuration data, not code branches.

## PM direction in force (read first)
The project manager's report `docs/source/pm-patient-auth-report.md` is **binding** and is built **before** any other M01 work: patient registration and login
(called PA here). Roadmap, slices and open questions: `docs/ROADMAP-PATIENT-AUTH.md`; decisions D-47..D-52. Staff-side M01 work is paused, not removed.

The second PM module, the **Patient Dashboard (PD)**, follows PA immediately and is **binding** too: `docs/source/pm-patient-dashboard-v1.2.md` (rules, formats, edge cases) and
`docs/source/pm-patient-dashboard-v1.0-v1.1.md` (routes, flows). Roadmap, slices and the gaps still to answer: `docs/ROADMAP-PATIENT-DASHBOARD.md`; decisions D-62..D-67.

## Read order (open only what the task needs; the source docs are large)
1. `docs/PROGRESS.md`: what is built, what is in progress, **the next task**.
2. `docs/ARCHITECTURE.md`: code layout, module contract, how to add a module, cross-module rules.
3. `docs/modules/Mxx-*.md`: the spec for the module you are working on (one file per module).
4. `scripts/dd.sh ModelName`: the Data Dictionary definition of one model (`scripts/dd.sh --list` lists all 145).
5. `docs/DECISIONS.md`: decisions already made, and deviations from the source documents.
6. `docs/source/README.md`: index of the full document set (architecture, SRS, permissions, API contracts, tests, backlog...). `grep` it, do not read it whole.

## Hard rules
- **Canonical names only.** Model/field names and types come from the Data Dictionary (`scripts/dd.sh`). Never invent a field, role, permission code,
  DTO, event or clinical rule. If something is missing, add it to `docs/DECISIONS.md` as a proposed change and ask the project owner.
- **Clinical, legal, finance and policy values are not yours to decide.** Leave them configurable/TBD. External providers (NADRA/CNIC, Sehat Card, PACS/LIS, SMS)
  are SIMULATED behind adapter interfaces; never invent their real contracts.
- **No real patient data**, no real credentials, anywhere. Synthetic data only.
- **Tenancy:** every hospital-owned row has `hospitalId`; every query for hospital data is scoped by the active hospital server-side. Never trust a client-supplied hospital id.
- **One write path per entity.** Each Prisma model is owned by exactly one module (`ownedModels` in its `module.ts`). Other modules call the owner's public API.
- **Writes** go through a command: validate -> authorize (permission + scope + active deployment) -> transaction -> audit event -> outbox event. Idempotent where retried.
- **Server-side authorization always.** Server Actions are thin wrappers over module commands/queries. Never rely on UI hiding or JWT role claims.
- **Migrations:** schema changes only via `prisma migrate dev`. Never edit a migration that has been merged; add a new one. CHECK constraints/triggers go in a follow-up migration SQL file with a test.
- **Tests:** every new constraint, permission rule and tenant rule gets a test. `npm test` must pass (includes `tests/architecture.test.ts` boundary checks).
- The source documents are **v0.1 drafts, unapproved**. Precedence if they conflict: Architecture v1.5 > SRS > Data Dictionary > Roles Matrix > Module Specs > API Contracts. Record conflicts in `docs/DECISIONS.md`.

## Tracks (M01 is split into two parallel sessions)
M01 has a backend track and a frontend track. The owner tells you which one you are ("You are the M01 BACKEND/FRONTEND session").
Read `docs/M01-TRACKS.md` (ownership, contract table, rules) and only your own file in `docs/progress/`. Edit only the paths your track owns.
At the end of a session update your track file, not the other track's file. The owner merges the two into `docs/PROGRESS.md`.

## Session protocol
- **Start:** read `docs/PROGRESS.md`; confirm the "Next task"; run `npm test` to confirm a green baseline.
- **During:** one module slice at a time. Keep changes inside that module + `prisma/` + `tests/` + docs.
- **End (mandatory):** update `docs/PROGRESS.md` (move the task to Done with a one-line summary, set the new Next task, note blockers/unverified items) and add any
  decision to `docs/DECISIONS.md`. A task is not done until the tests pass and the docs are updated. State plainly what was NOT verified.

## Commands
```
npm run db:up        # Postgres + Redis via Docker
npx prisma validate && npx prisma generate
npx prisma migrate dev --name <module>_<change>
npm run typecheck
npm test             # constraint tests rebuild the test DB from empty; architecture tests check module boundaries
node scripts/new-module.mjs M02 hospital-registry "Hospital Registry, Configuration and Onboarding"   # scaffold + register a module
```
See `README.md` for first-run setup.
