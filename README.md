# KP Provincial HMS

> New Claude session? Read `CLAUDE.md`, then `docs/PROGRESS.md`. Code layout and how to add a module: `docs/ARCHITECTURE.md`.

Modular monolith (Next.js + Prisma + PostgreSQL). Built module by module; the schema grows with each module.
Names and types come from the Master Database ERD & Data Dictionary v0.1. Do not invent field names.

## First run
```bash
cp .env.example .env
npm install
npm run db:up            # Postgres 16 + Redis (Docker)
# create the test database once:
docker compose exec postgres psql -U kp -d kp_hms -c "CREATE DATABASE kp_hms_test;"
npx prisma validate
npx prisma generate
npx prisma migrate dev   # applies prisma/migrations. It must report the database in sync. If it offers to create a new migration (drift), stop and report it; do not accept it blindly
npm run typecheck
npm test
npm run db:seed             # roles and permissions
npm run db:seed:hospitals   # 3 synthetic dev hospitals
npx tsx scripts/seed-dev-staff.ts   # dev staff login (needs SESSION_SECRET, 32+ chars, in .env)
npm run dev
```

## Rules for schema changes
1. Edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <module>_<change>`.
2. Things Prisma cannot express (CHECK constraints, triggers) go in a follow-up migration SQL file.
3. Every new constraint gets a test in `tests/`. Tests rebuild the test DB from empty on each run.
4. Never edit a migration that has been merged; add a new one.

## Status
See `docs/PROGRESS.md` (module status, done log, next task).
