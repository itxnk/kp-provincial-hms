# Roadmap: completing Module 01 (Patient Registration and Login)

Compared with the "KP HealthConnect - Module 01 (Corrected Architecture)" design sheet. Each step is finished only when its code, tests and this table are updated.
Status legend: DONE = written; RUN = typecheck and the full test suite (1202 tests, real PostgreSQL 16 and Redis) passed in the Claude sandbox on 2026-11-18; NOT BROWSED = no screen was opened in a browser (the sandbox has no route to the Google font that `next build` downloads, so `next build` also has not been run). `next dev` was started and the cleanup route was called with curl.

| Step | Feature | Design sheet reference | Status |
|---|---|---|---|
| **C-0** | Fixes found in review: one CNIC = one account (also for unfinished registrations), clear error messages, OTP always printed or the reason shown, eye button on every password box | 3 (Key improvements) | DONE, RUN (tests), NOT BROWSED |
| **C-0b** | Signed-in "change password" for patients (profile) and staff (`/account`) | 5 (set password) | DONE, RUN (tests), NOT BROWSED |
| **C-1** | **Claim an existing hospital patient** (`POST /patients/claim/request`, `/claim/verify`, screen `/patient/claim`) | 4.2 Existing patient flow, 6 | DONE, RUN (tests), NOT BROWSED |
| **C-2** | Scheduled cleanup of abandoned registrations (call `removeAbandonedRegistrations` from a protected cron endpoint) | 10 Phase 4 | **DONE, RUN** (this change: D-75; HTTP checked with curl against `next dev`) |
| **C-3** | Redis-backed rate limiter (`getRateLimiter` and the portal store) | 4 (rate limits), 1 | **DONE, RUN** against a real Redis (see below) |
| **C-4** | Hospital-assisted recovery: a staff member with the right permission verifies a patient in person and issues a one-time reset (audited) | 4.2 "if phone is unavailable" | TODO |
| **C-5** | OTP on phone change (code to the new number, notice to the old one) | open item G-10 | TODO |
| **C-6** | Doctor and free-slot read routes so the booking form needs no pasted doctor ID | open item G-1 | TODO |
| **C-7** | Provider adapters for SMS and email behind the existing sender interfaces (real delivery needs provider credentials) | 1, 4 | TODO, needs credentials |
| **C-8** | Staff MFA (TOTP) so privileged roles can finish login | D-27 | TODO |

Out of scope on this stack: React Native app, NestJS backend, NADRA verification, guardian registration, real file storage for records.

## C-1: the rules chosen (change them here if the PM decides differently)
These were not in the design sheet beyond "OTP only to the phone on file", so they are stated explicitly:
1. **Who can claim:** a record the hospital created (CNIC source is not `SELF_DECLARED`) that has no portal account, or a claim that was started and never finished. Self-registered and already active records cannot be claimed.
2. **What the person must give:** CNIC **and** date of birth. The CNIC alone is not enough, because a CNIC is not secret. The date of birth must match the hospital record exactly.
3. **Where the code goes:** only to the mobile number already on the hospital record, never to a number typed on the screen. A record with no phone or no date of birth cannot be claimed online: the patient goes to the registration desk.
4. **No hints:** the first step gives the same answer whether or not a record matched, so it cannot be used to find out who is a patient. In development the terminal shows the reason a code was not sent (`claim code NOT sent: ...`).
5. **Finishing:** after the code, the claim uses the registration code check (`otp/verify`, same limits and attempts) and `auth/set-password`. The patient becomes ACTIVE on the **same** record, so existing appointments, records and prescriptions stay linked.
6. **Safety:** a claim moves the record to PENDING. The 24-hour cleanup now deletes only self-registered records, so a hospital patient mid-claim is never removed.
7. **Registering with a hospital CNIC:** lookup and register now answer "The hospital already has a record with this CNIC. Use Claim your account", instead of creating a duplicate.

Files: `commands/claim-patient-account.ts`, `patient-identity` repository and lookup additions, handler `claimRequest`, routes `api/v1/patients/claim/{request,verify}`, screen `app/patient/claim`, tests `tests/pa-claim.test.ts` (database) and an updated `tests/pa-api.test.ts`, `tests/pa-registration.test.ts`.

## C-2: scheduled cleanup (D-75)
Removes registrations that were started and never finished (PENDING, no password, older than `PATIENT_PENDING_RETENTION_SECONDS`, 24 hours by default; report 3.6). Self-registered records only: a hospital patient in the middle of a claim is never removed.

**Two ways to run it (same code, `runAbandonedRegistrationCleanup`):**
1. `npm run pa:cleanup` (a script on the server or in a Kubernetes CronJob that has `DATABASE_URL`).
2. `POST /api/internal/cron/pa-cleanup` with the header `x-cron-secret: <CRON_SECRET>` or `Authorization: Bearer <CRON_SECRET>`. Use it when the scheduler can only make an HTTP call.

**The endpoint's rules:** `CRON_SECRET` must be set, at least 32 characters (else 503 `CRON_NOT_CONFIGURED` and nothing runs: fail closed, also in development). Wrong or missing secret: 401, nothing runs, nothing is written to the database or audit. The secret is compared by digest in constant time and is never accepted in the URL. Only POST (other methods: 405 with `Allow: POST`). No CORS headers and no session, so a browser page cannot use it. Success: `200 {"data":{"removed":N,"rounds":R,"more":false}}`, counts only. Each call does at most 10 batches of 200; if `more` is true the next scheduled run continues. A failure is a generic 500; the cause (a setting name, never a value) goes to the server log with the correlation id. The command writes one SYSTEM audit event with counts only when something was removed.

**Schedule it hourly.** Examples (replace the host; keep the secret in the scheduler's secret store, not in the command line history):
- crontab: `0 * * * * curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" https://<host>/api/internal/cron/pa-cleanup >/dev/null`
- Kubernetes CronJob: a `curlimages/curl` container with the same `curl` command and `CRON_SECRET` from a Secret, `schedule: "0 * * * *"`.
Checking it works: call it once by hand and read `removed`; a 401 means the secret differs from the app's, a 503 means the app has no `CRON_SECRET`.

**Not decided (owner):** the real schedule and which scheduler the hosting will provide; whether failed runs should alert someone (needs M18 / monitoring, not built); the 24 hour retention itself ("subject to the approved retention policy", report 3.6).

Files: `src/lib/cron/cleanup-handler.ts`, `src/lib/cron/server.ts`, `src/app/api/internal/cron/pa-cleanup/route.ts`, `runAbandonedRegistrationCleanup` in `commands/remove-abandoned-registrations.ts`, `scripts/cleanup-pending-patients.ts` (now uses the shared loop), tests `tests/cron-cleanup.test.ts` (new, 15) and four loop tests added to `tests/pa-cleanup.test.ts`.

## C-3: Redis rate limiter
One atomic Lua step per hit (INCR, set or repair the expiry, read the remaining time) in `src/shared/redis-window.ts`, so a crash cannot leave a counter without an expiry. Used by `createRedisRateLimiter` (`src/shared/rate-limit.ts`, staff and patient auth, via `getRateLimiter`) and `createAtomicRedisPortalStore` (`src/lib/patient-portal/limiter.ts`, patient dashboard). Client: `src/shared/redis-client.ts` (ioredis, one connection per process, 1 s command timeout, no offline queue).
- `REDIS_URL` set: Redis is used. Redis down: **fails closed** (the shared limiter returns "refused", the portal limiter answers 429), never a free pass.
- `REDIS_URL` unset: development and test use the in-memory limiter; **production throws** on the first limited request.
- The old non-atomic `createRedisPortalStore` is kept (its tests still pass) but is no longer wired.
- Test: `tests/redis-rate-limit.test.ts` (13, real Redis): atomic counts under 60 parallel hits, expiry repair, window reset, two instances share a counter, fail closed, config rules.
- Not decided (owner): Redis availability and persistence in production (a restart that loses the counters resets all windows).
