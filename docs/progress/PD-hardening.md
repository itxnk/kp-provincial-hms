# PD-9: hardening and QA (Patient Dashboard)

**Status: WRITTEN and run on a local Postgres: `tests/pd-e2e.test.ts` 39/39, `scripts/pd-mutation-check.mjs` 28/28 caught, full suite 61 files / 1,134 tests, typecheck clean.**

## What it is
`tests/pd-e2e.test.ts` drives the REAL route files (`src/app/api/**/route.ts`), handlers, commands, Argon2 hasher and Postgres. Patients are made through the real register, OTP (read from the dev echo line), set-password and login routes. It is the V1.1 section 11 checklist as tests:

| Group | What it proves |
|---|---|
| API completeness | the 16 operations exist with exactly the documented method; no other method is exported; every route is `force-dynamic` and has a preflight |
| JWT and isolation | no token / forged / malformed header is one identical 401 on all 14 protected routes; patient id from the token only; a foreign id, a missing id and a malformed id are the SAME 404 (appointment, cancel, record, prescription, notification); lists hold only the caller's rows; the CNIC is never sent whole |
| Validation | bad list queries (page, limit, sort, filters, dates, UUIDs, unknown or repeated parameters) are 400 with the field named; 415 / 400 for bad bodies; the database is untouched |
| Throttling | profile 5/min, book 10/min, cancel 10/min, notifications 30/min (one shared counter), global 100/min per address; 429 carries Retry-After; limits are per patient, not per address |
| Cancellation | own + booked + 24h or more: cancelled, slot released, audit entry (patient id, action, resource id, IP; no free text); repeat, inside 24h, started, completed: 409; foreign: 404 and unchanged; idempotent booking replay; taken slot 409 |
| Pagination, filter, sort | default 10, max 50, no repeated or skipped rows across pages, empty page past the end, whitelisted sorts both ways, is_read, from/to, appointment status and doctor filters |
| Medical files | only released records and prescriptions are visible (a draft, an unreleased and a future-released prescription are not); no storage key in any answer; signed link is bound to the record, expires in at most 15 minutes, new on every call |
| Session | refresh from the cookie only, rotates, old cookie dead; logout revokes access and refresh and clears the cookie; the database holds no token or password |
| Audit | profile edit writes one entry with field names and no new value; a refused request writes none; booking writes audit + outbox only on success |
| Failure and log leaks | a database failure is the generic 500 with no table, column or SQL in the answer or the log; after the whole run nothing printed contains a password, token, CNIC, phone or request free text |

`scripts/pd-mutation-check.mjs` breaks 28 protections one at a time (scope clauses, release gates, signed-link TTL and nonce, 24h rule, audit codes, every limit, list rules, cookie flags) and reports any that no test catches. Run: `node scripts/pd-mutation-check.mjs [id ...]`. Source files are restored after every mutation.

## Findings while writing it (all fixed in the tests, no product code changed)
- The first run of the mutation check found that nothing tested a hidden prescription; a test was added and the mutation is now caught.
- The database forbids a prescription that is released but not signed (`ck_medication_order_release`), so that case cannot exist; the test uses a real draft instead.

## Owner-machine run
Needs Postgres and Redis up and `TEST_DATABASE_URL` set, like every database suite: `npm run typecheck && npm test`, then `node scripts/pd-mutation-check.mjs` (about 2 minutes; expect 28/28 caught).

## Open (not covered here)
- `next build` and a real browser pass (layout, mobile, keyboard) are still not done.
- The 10-per-minute refresh limit (`auth.refresh`) is defined but this suite does not drive it.
- Staff-side creation and release of records and prescriptions does not exist yet, so real patients see empty lists.
