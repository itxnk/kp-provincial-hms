# Code architecture: modular monolith

Controlling design: `docs/source/architecture-v1.5.md`. This file explains how the **code** is organised so modules can be added without touching existing ones.

## Layout
```
src/
  app/                    Next.js routes/pages. Calls module PUBLIC APIs only. No business logic.
  shared/                 Cross-cutting code with no module knowledge: module contract, db client, request context, errors, audit/outbox helpers.
  modules/
    registry.ts           list of every module manifest (auto-edited by scripts/new-module.mjs)
    <slug>/               one folder per module (e.g. identity-access = M01)
      module.ts           manifest: id, dependsOn, ownedModels, permissions, publishedEvents
      index.ts            PUBLIC API (the only importable file from outside)
      domain/             pure rules, no DB/framework imports
      commands/           writes
      queries/            reads
      repository/         the only code that touches Prisma for this module's models
      events.ts           published event types
      permissions.ts      permission codes this module declares
      README.md
prisma/                   one schema.prisma, grown module by module; migrations in order
tests/                    constraint tests, architecture tests, per-module tests
docs/                     PROGRESS, ARCHITECTURE, DECISIONS, modules/ (specs), source/ (full document set)
```

## Rules (enforced by `tests/architecture.test.ts`)
1. A module may import another module **only** via `@/modules/<slug>` (its `index.ts`), never a deeper path.
2. It may do so only if that module's spec ID is listed in its own `dependsOn`. No dependency cycles.
3. `src/shared` and `src/app` never import module internals; `shared` never imports modules at all.
4. A module's relative imports must stay inside its own folder.
5. Every `ownedModels` entry exists in `prisma/schema.prisma`, and no model has two owners.
6. Reading another module's tables directly through Prisma is forbidden; call its query, or consume its events.

## How modules talk
- **Synchronous:** call the other module's exported command/query (declared in `dependsOn`).
- **Asynchronous / decoupled:** publish a domain event through the outbox (M18 owns delivery); consumers subscribe. Prefer events when the caller should not fail if the consumer is down.
- Build order follows the dependency waves in `docs/source/module-specs.md` section 27 (summarised in `docs/PROGRESS.md`). Upstream not ready? Use a contract fixture/mock generated from the schema, never an invented DTO.

## Adding a module (about 10 minutes)
1. `node scripts/new-module.mjs M03 patient-identity "Patient Identity, Registration and Guardian Access"`. This creates the folder and registers it.
2. Read `docs/modules/M03-*.md`. Fill `module.ts`: `dependsOn`, `ownedModels`, `permissions` (codes from `docs/source/roles-permissions.md`), `publishedEvents`.
3. Add the models: copy definitions with `scripts/dd.sh <Model>` into `prisma/schema.prisma`, then `npx prisma migrate dev --name m03_<change>`; CHECK constraints in a follow-up migration with tests.
4. Build `domain/`, `repository/`, `commands/`, `queries/`; export only the public surface from `index.ts`.
5. Add routes under `src/app` that call the public API.
6. Update `docs/PROGRESS.md`. `npm test` must pass (architecture tests will catch boundary mistakes).

## Tenancy
Global tables (District, Hospital, GlobalUser, Role, Permission, ...) vs tenant tables (carry `hospitalId`) are marked `[GLOBAL]`/`[TENANT]` in the Data Dictionary headings.
Tenant queries must always filter by the active hospital resolved server-side from the session and route slug (M01 provides this).
