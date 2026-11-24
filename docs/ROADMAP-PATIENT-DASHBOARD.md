# Roadmap: Patient Dashboard (PD), the second PM module

**Binding direction (D-62):** `docs/source/pm-patient-dashboard-v1.2.md` (Implementation Decision Log V1.2, PDM-ARCH-001-V1.2, 16 Nov 2026: business rules, response formats, edge cases)
and `docs/source/pm-patient-dashboard-v1.0-v1.1.md` (the 16 routes, flows and the 8-table inventory). V1.2 wins where they differ. Follow them strictly; any change needs the Architecture / Tech Lead first.
The PM calls it "Patient Dashboard"; in this repo it is called **PD** (as the first PM module is called PA). PD starts as soon as PA's slices are closed, and PD-0..PD-3 do not need to wait for PA's open items (T1-T18, owner-machine runs).
Everything staff-side (M01 B-5, F-5 ...) stays paused until PA and PD are done.

## 1. Scope (V1.0/V1.1 section 2, V1.2)
In: 16 operations in 7 areas: dashboard summary, profile (view, update phone/address), appointments (list, view, book, cancel), medical records (list, view, signed file links),
prescriptions (list, view), notifications (list, mark one, mark all read), session (refresh, logout). Rate limits, pagination/filter/sort whitelists, ownership (404), audit.
Out: new routes, tables or rules not in the documents; doctor-side or staff views; payments; reschedule; NADRA; a slot-search or doctor-search screen **unless the PM adds it** (see gap G-1).

## 2. Where it lives (D-62)
The repo has 19 fixed modules and "one write path per entity". PD is NOT a new module and does not own tables of its own: each part goes to the module that owns the data (same rule as PA, D-47), and the HTTP layer is thin.
| Dashboard area | Owner module (Data Dictionary names) | What PD adds |
|---|---|---|
| Profile | M03 `patient-identity` (`Patient`, `PatientIdentity`) | `getPatientProfile`, `updatePatientContact` (phone, address only; CNIC never) |
| Appointments | M06 `opd-scheduling` (`OPDAppointment`, `DoctorSchedule`) with M02 `HospitalDepartment` and M01 `StaffDeployment` | patient-own `listOwnAppointments`, `getOwnAppointment`, `bookOwnAppointment`, `cancelOwnAppointment` |
| Medical records | M04 `patient-care` (source records) | `listOwnRecords`, `getOwnRecord` (released subset only), signed file URL |
| Prescriptions | M12 `pharmacy-stores` (`MedicationOrder`, `MedicationOrderLine`) | `listOwnPrescriptions`, `getOwnPrescription` |
| Notifications | M18 `integrations-outbox` (`Notification`) | `listOwnNotifications`, `markNotificationRead`, `markAllNotificationsRead` |
| Session | M01 `identity-access` (`PatientSession`, `PatientRefreshToken`, already built in PA-4) | V1.2 amendments (section 5), aliases |
| Summary | none (composition) | `src/lib/patient-portal/summary.ts` calls the owners' public queries |
| HTTP | `src/app/api/patient/**` route files, 3 lines each, over `src/lib/patient-portal/` (same shape as `src/lib/patient-api/`) | V1.2 envelope, limits, guard |
Only `identity-access` and `patient-identity` exist today among these. M02 departments, M04, M06, M12 and M18 tables do not exist yet: PD builds the **minimum** each part needs inside the owning module (the schema grows module by module, as decided on 2026-11-13) and records it in that module's spec and `docs/PROGRESS.md`.

## 3. Map from the 16 operations to the repo
All paths are under the prefix `/api/patient` (V1.0). Limits are V1.2 section 2: IP first (global 100/min), then Patient ID; 429 with `Retry-After`.
| ID | Method + path | Handler (new) | Owner module call | Limit (patient id) | Audit (V1.2 s.9) | Slice |
|---|---|---|---|---|---|---|
| API-01 | GET `/dashboard/summary` | DashboardController | composition (s.2) | global only | none required | PD-7 |
| API-02 | GET `/profile` | ProfileController | M03 `getPatientProfile` | global | none | PD-2 |
| API-03 | PATCH `/profile` | ProfileController | M03 `updatePatientContact` | 5/min | `profile` update | PD-2 |
| API-04 | GET `/appointments` | AppointmentsController | M06 `listOwnAppointments` | global | none | PD-4 |
| API-05 | GET `/appointments/:id` | AppointmentsController | M06 `getOwnAppointment` | global | none | PD-4 |
| API-06 | POST `/appointments` | AppointmentsController | M06 `bookOwnAppointment` | 10/min | `appointment` book | PD-5 |
| API-07 | PATCH `/appointments/:id/cancel` | AppointmentsController | M06 `cancelOwnAppointment` | 10/min | `appointment` cancel | PD-5 |
| API-08 | GET `/records` | MedicalRecordsController | M04 `listOwnRecords` | global | none | PD-6 |
| API-09 | GET `/records/:id` | MedicalRecordsController | M04 `getOwnRecord` + signer | global | none | PD-6 |
| API-10 | GET `/prescriptions` | PrescriptionsController | M12 `listOwnPrescriptions` | global | none | PD-6 |
| API-11 | GET `/prescriptions/:id` | PrescriptionsController | M12 `getOwnPrescription` | global | none | PD-6 |
| API-12 | GET `/notifications` | NotificationsController | M18 `listOwnNotifications` | global | none | PD-3 |
| API-13 | PATCH `/notifications/:id/read` | NotificationsController | M18 `markNotificationRead` | 30/min | none | PD-3 |
| API-14 | PATCH `/notifications/read-all` | NotificationsController | M18 `markAllNotificationsRead` (idempotent, 200 even if none) | 30/min | none | PD-3 |
| API-15 | POST `/auth/refresh` | AuthController | M01 `refreshPatientSession` (exists) | 10/min | `auth` refresh | PD-1 |
| API-16 | POST `/auth/logout` | AuthController | M01 `logoutPatient` (exists) | global | `auth` logout | PD-1 |
Also required by V1.2 s.9 but not an operation of its own: audit `auth` for a successful login (the existing PA-4 login command; PD-1 adds the fields).
V1.2 s.10 asks for these seven controllers as separate files; each is a group of route handlers here.

## 4. Map from the 8 tables to the schema (the PM's names are descriptive; canonical names win, as in D-48)
| PM table | Canonical model | State | Needed change |
|---|---|---|---|
| PATIENTS | `Patient`, `PatientIdentity` | exists (PA) | none; profile update is a new M03 command |
| DOCTORS | no table: `GlobalUser` + `StaffDeployment` (+ `Specialty`, `StaffSpecialtyQualification`) | `StaffDeployment` exists; `Specialty`, qualification do not | read projection `id, full_name, specialty` (G-2) |
| APPOINTMENTS | `OPDAppointment` (M06) | missing | create it; add `reason`, `cancelReason`, `cancelledAt` (not in the Data Dictionary: additive, PROPOSED, D-64); index `(patientId, scheduledStartAt)`; **partial** unique `(staffDeploymentId, scheduledStartAt)` while status is active, so a cancelled slot is free again (V1.2 s.3 + s.4 need both) |
| MEDICAL_RECORDS | none in the Data Dictionary for "type + file" (G-3) | missing | decision needed before any table |
| PRESCRIPTIONS | `MedicationOrder` + `MedicationOrderLine` (M12); "medicines JSONB" is assembled from the lines | missing | patient read model over released orders (G-4) |
| NOTIFICATIONS | `Notification` (M18, channel IN_APP) | WRITTEN in PD-3 (D-70) | create it; add `readAt` for `is_read`; title/body come from the approved template + minimal payload (G-5) |
| REFRESH_TOKENS | `PatientRefreshToken` | exists (PA-4) | none |
| AUDIT_LOGS | `AuditEvent` | exists | add `actorPatientId` (FK `Patient`), `ipAddress`, `userAgent` (V1.2 s.9 requires patient_id, ip, user_agent; today the patient id sits in `resourceId` and there is no ip column). New migration, append-only trigger kept |

## 5. Changes to what PA already built (V1.2 section 6 and 9 override D-56 where they differ; Tech Lead to confirm)
1. Reuse of a rotated refresh token must revoke **all** of that patient's sessions and force logout (D-56 revokes only that session).
2. Refresh limit is 10/min per Patient ID after the IP limit (PA uses a per-client limit). The refresh route is also served at `/api/patient/auth/refresh` and `/api/patient/auth/logout` (thin aliases of the `/api/v1/auth/*` handlers; same command, same cookie rules, D-59).
3. Audit for successful login, logout and refresh carries `actorPatientId`, `ipAddress`, `userAgent` (after the AuditEvent migration).
4. D-56 "no grace window for parallel refresh": V1.2 is silent; keep D-56 (strict) unless the PM says otherwise.

## 6. Slices (in order; a slice is done only when its tests pass and the docs are updated)
| Slice | Content | Needs | Status |
|---|---|---|---|
| **PD-0** | Docs: this roadmap, source copies, decisions D-62..D-67, pointers in CLAUDE.md, PROGRESS.md, source README | none | DONE (this change) |
| **PD-1** | Foundation: (a) V1.2 envelope `{success,message,data,meta}` / `{success:false,message,errors[{field,message}],statusCode}`, `meta` only on lists, fixed messages (reuse the D-59 rule: never text from the request); (b) `requirePatient(req)` guard over `getCurrentPatient`, patient id only from the session, 401; (c) ownership helper (missing and foreign both 404, same body); (d) list-query parser: page=1, limit=10, max 50, `sort=field:asc|desc` against a per-resource whitelist, typed filters, 400 with field errors; (e) limiter v2: IP then patient id, `Retry-After`, Redis adapter (Redis is already in docker-compose, unused so far); (f) AuditEvent migration (+ CHECK test) and audit helper fields; (g) section 5 amendments to PA-4 and the two `/api/patient/auth/*` aliases | none | WRITTEN 2026-11-16 (not run against Postgres; see PROGRESS) |
| **PD-2** | Profile: `GET`/`PATCH /profile`; only `phone` and `address` accepted, any other field (including CNIC) is a 400 field error; phone normalised (+923XXXXXXXXX), encrypted, lookup hash updated through M03 (owner of `Patient`); 5/min per patient; audit `profile` | PD-1 | WRITTEN 2026-11-16 (database suite not run; see PROGRESS) |
| **PD-3** | Notifications: `Notification` table (M18 minimal) + migration + checks; list (filters `is_read, from, to`; sort `created_at, is_read`), mark one (404 if not own), `read-all` idempotent with the updated count; 30/min; an internal `createInAppNotification` for other modules to call | PD-1, G-5 | WRITTEN 2026-11-16 (database suites not run; G-5 wording still open; see PROGRESS and D-70) |
| **PD-4** | Appointments read: minimal `HospitalDepartment` (M02) and `OPDAppointment` (M06) with the section 4 additions; list (filters `status, doctor_id, from, to`; sort `scheduled_at, created_at, status`), get one (404 rule); patient-scope reads across hospitals (G-2) | PD-1, G-1, G-2 | WRITTEN 2026-11-16 on the proposed defaults for G-2 (D-71): list and get, tables and migrations, tests. Database suites passed in the Claude sandbox; `prisma migrate dev` NOT run (see PROGRESS). Booking input and slot discovery (G-1) are still open and block PD-5 |
| **PD-5** | Book and cancel (V1.2 s.3 and s.4, exactly): booking in one transaction, only one of two parallel requests wins, loser gets 409 "This slot is no longer available"; cancel: own (else 404), status booked (else 409), `scheduled_at - now >= 24 h` in UTC server time, past or started refused (409), success sets CANCELLED, `cancelledAt`, reason (optional), frees the slot, audit; second cancel 409; 10/min each; outbox events `opd.appointment.booked` / `cancelled` and an IN_APP notification for each | PD-3, PD-4, G-1, G-6 | WRITTEN 2026-11-17 on the proposed defaults for G-1 and G-6 (D-72), no migration. Not final until the PM answers G-1. Database suite not run yet (see PROGRESS) |
| **PD-6** | Records and prescriptions (read only): list/get with filters and sorts of V1.2 s.7; signed file URL: `FileUrlSigner` port (HMAC, path- and patient-bound, **15 minutes**, a new URL on every request, dev adapter only; real storage provider is an open infrastructure decision); only the patient's released subset (G-7) | PD-1, G-3, G-4 (M04 and M12 data) | WRITTEN 2026-11-17 on the proposed defaults for G-3, G-4, G-7 (D-73): M04 and M12 modules, tables and migrations, signer port with a DEV adapter, list and get for records and prescriptions, tests. Not final until the PM answers G-3, G-4, G-7. No file-serving route and no real storage provider (open infrastructure decision) |
| **PD-7** | Dashboard summary (API-01): stats, next visit, alerts, composed from the owners' public queries (no meta) | PD-3, PD-4, PD-6, G-8 | WRITTEN 2026-11-17 on the proposed defaults for G-8 (D-74): composition handler over the four owners' public queries, route, wiring, stubbed-module tests. No table, no migration. Not final until the PM answers G-8 |
| **PD-8** | Frontend (separate track, like M01): dashboard home, profile, appointments (list, detail, book, cancel), records, prescriptions, notifications, session controls under `/patient/*`, reusing the PA-7 layout (`src/app/patient/_ui.tsx`); 401 goes to `/patient/login`; 429 shows the `Retry-After` wait; no token or record data in browser storage; disabled submit while sending. Track file `docs/progress/PD-frontend.md`; backend track `docs/progress/PD-backend.md` | each backend slice |  WRITTEN 2026-11-17: shared frame (sidebar, top bar, sign out), home, appointments (list, detail, book, cancel), records (list, signed link), prescriptions, notifications, profile. Typecheck and no-database tests pass; NOT seen in a browser, `next build` not run (see docs/progress/PD-frontend.md) |
| **PD-9** | Hardening and QA: the V1.1 section 11 checklist as tests (16 operations present, JWT/ownership isolation, validation 400, throttle 429 + `Retry-After`, cancellation matrix, pagination and whitelists, signed links, session, audit), a mutation-check script like `scripts/pa-mutation-check.mjs`, log-leak test, end-to-end through the real route handlers | all | |
Order rationale: PD-1..PD-3 need no data from modules that do not exist yet, so they start now; appointments and records wait for the tables they read.

## 7. Required tests (from V1.2 and V1.1 section 11; each is a test file, database where it touches data)
- **Envelope and errors:** success shape, `meta` only on lists, error shape with `errors[]`, 400/401/404/409/429 mapping.
- **Rate limits:** every row of V1.2 s.2; IP checked before patient id; `Retry-After` present.
- **Ownership:** for every `:id` route a foreign patient's id and a nonexistent id give byte-identical 404; lists never include another patient's rows; a client-supplied `patient_id` is ignored.
- **Booking:** two simultaneous bookings of one slot give one 201 and one 409 with the exact message; a cancelled slot can be booked again.
- **Cancel:** not own 404; not booked 409; exactly 24:00:00 before start is allowed, 23:59:59 is 409; started and past 409; repeat 409; row kept; `cancelledAt` and reason saved; audit written.
- **Lists:** default page 1 / limit 10, limit 51 is refused or capped (confirm, G-9), unknown sort field and unknown filter are 400, sort direction `asc|desc` only.
- **Notifications:** `read-all` twice returns 200 both times; mark one of another patient is 404.
- **Profile:** only phone/address change; CNIC in the body is a 400; after a phone change the lookup hash matches the new phone; audit written; 5/min.
- **Records:** signed URL expires after 15 minutes (injected clock), is bound to the record and patient, a fresh one is issued per request.
- **Session:** refresh rotates; reuse revokes all sessions (V1.2); logout revokes the refresh token; only hashes stored.
- **Audit:** all six actions of V1.2 s.9 write `actorPatientId`, action, `resourceId`, `ipAddress`, `createdAt` (and `userAgent` when sent); no CNIC, phone, token or password in any record.
- **Architecture tests** stay green (module boundaries, one owner per model).

## 8. Gaps the documents do not close (V1.2 says "no open decisions"; these still block code or need a one-line answer; nothing below is guessed in code)
| # | Gap | Why it matters | Proposed default (until answered) |
|---|---|---|---|
| G-1 | **Booking input and slot discovery.** `POST /appointments` has no request fields in V1.2, and none of the 16 operations lists doctors or free slots, yet V1.0 says "patient selects a slot" | cannot build or test booking | Body: `doctorId`, `scheduledAt`, optional `reason`; hospital and department are derived server-side from the doctor's deployment. Ask the PM whether two read routes (doctors, free slots) are added |
| G-2 | **Doctor identity and hospital scope.** The tables have no hospital, but `OPDAppointment` is tenant data and the repo rule is "every hospital query is scoped by the active hospital"; a patient's dashboard spans hospitals | tenancy rule vs patient-wide reads | Patient-scope queries filter by the session's patient id and return the hospital name; writes derive `hospitalId` from the chosen `StaffDeployment`, never from the client. `doctor_id` = `GlobalUser.userId`. Needs Tech Lead sign-off (D-65) |
| G-3 | **Medical record source.** "type, file_url, record_date" has no Data Dictionary model; file storage provider is undecided | no table without a decision | PROPOSED new M04 model `PatientRecordFile`, or a projection over existing records (lab, radiology, discharge). Ask |
| G-4 | **Prescription source** (JSONB `medicines`) vs relational `MedicationOrder` lines | duplicate truth | Read model over released `MedicationOrder` + lines; JSON built at read time |
| G-5 | **Notification title/body/is_read** vs `Notification` (`templateCode`, `payload`, no read flag) | wording and templates are "approved templates" | add `readAt`; title/body from template + minimal payload; template catalogue TBD **PD-3 built it with the wording left null (D-70): still open for the PM.** |
| G-6 | **Cancel statuses and idempotency.** Only status `booked` may be cancelled (what about CONFIRMED?). `OPDAppointment.idempotencyKey` is NOT NULL | edge behaviour | BOOKED only; accept an `Idempotency-Key` header, generate one when absent |
| G-7 | **What a patient may see.** `patient.record.read_own` applies "only to the released patient-portal subset"; the release rule is clinical policy | not ours to decide | nothing is shown until a record is marked released; rule left configurable/TBD |
| G-8 | **Summary fields.** V1.0 says "stats, next visit, alerts" with no fields | DTO | counts of upcoming appointments, unread notifications, records, prescriptions; `nextVisit` = earliest BOOKED future appointment; `alerts` = latest unread notifications. Ask |
| G-9 | **limit above 50:** reject (400) or cap at 50 | contract | reject with a field error |
| G-10 | **Phone change is an account-takeover path.** Login OTP and password recovery send codes to the phone on file; V1.2 lets `PATCH /profile` change it with only the session. Anyone holding a stolen session could redirect the codes | security | Build exactly as V1.2 says, and raise a **change request** to the Tech Lead: require an OTP to the NEW phone before it takes effect, and notify the old one (D-66). **Built as C-5 (D-78, 2026-11-19), awaiting the Tech Lead's approval; `PATCH /profile` no longer takes `phone`** |
| G-11 | **Envelope for PA routes.** PA's 14 routes use the D-59 shape, PD routes use V1.2's | two shapes on one API | keep PA unchanged; ask if PA should migrate later |
| G-12 | **"JWT" wording.** The repo uses a signed access token **plus** a live `PatientSession` check on every call (D-52), which is stricter than a bare JWT and gives the same `patient_id`-from-token rule | none, confirm | keep |
| G-13 | **Native (React Native) clients:** refresh token is cookie-only (D-59); V1.0 lists React Native | native apps | unchanged until the PM answers D-59 |
| G-14 | **Default sort and the V1.2 s.7 status list.** V1.2 s.7 gives the allowed sort fields but not the order used when `sort` is absent; its filter table lists `status` without naming the values | list order and the status filter | Default `scheduled_at:desc` for appointments (newest first), `created_at:desc` for notifications; `status` accepts `booked`, `cancelled`, `completed` (the only statuses V1.2 names). Other statuses (confirmed, arrived ...) are shown but cannot be filtered. Ask |
| G-15 | **Doctor specialty.** The V1.0 DOCTORS projection is `id, full_name, specialty`, but `Specialty` is not in the schema (`StaffDeployment.specialtyId` is a plain column) | doctor DTO | PD-4 returns `id` and `fullName` only; add `specialty` when M01/M06 own the table. Ask |

## 9. Rules that apply to every PD slice (from CLAUDE.md and V1.2)
- Canonical names only; add a field or table only through a PROPOSED decision and a migration with CHECK tests; never edit a merged migration.
- Patient id comes from the verified session only. A resource that is missing or belongs to another patient is always the same 404.
- Writes go validate -> transaction -> audit -> outbox; booking and cancellation are one transaction each.
- Clinical, legal and policy values (record release, template wording, retention) stay configurable/TBD; external providers (SMS, file storage) are SIMULATED behind ports; synthetic data only.
- Stop and ask on the gaps above instead of inventing. Record every answer in `docs/DECISIONS.md` with its approver.

## 10. Start of the first PD session (what to do first)
1. Read CLAUDE.md, `docs/PROGRESS.md`, this file, `docs/source/pm-patient-dashboard-v1.2.md`, D-62..D-67. Run `npm run typecheck && npm test` and record the count.
2. Build PD-1 (section 6). Do not start PD-4 or later before G-1, G-2 and G-3 are answered.
