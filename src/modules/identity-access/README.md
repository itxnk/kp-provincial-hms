# M01 Identity, Authentication, Authorization and Tenancy

Spec: `docs/modules/M01-identity-access.md` (source of truth: `docs/source/module-specs.md`).
Status and next task: `docs/PROGRESS.md`.

Layout (create folders only when used):
- `domain/`        pure rules, no database or framework imports
- `commands/`      write operations (validate -> authorize -> transaction -> audit -> outbox)
- `queries/`       read operations
- `repository/`    the ONLY place that talks to Prisma for this module's models
- `events.ts`      published event types
- `permissions.ts` permission codes this module declares
- `module.ts`      manifest (id, dependsOn, ownedModels, permissions, events)
- `index.ts`       public API; nothing else is importable from outside
