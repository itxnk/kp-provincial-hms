# Roadmap: Patient Registration and Login (PA)

**Binding direction:** `docs/source/pm-patient-auth-report.md` (project manager's review report). Follow it strictly. It is built **before** the other M01 work
(staff MFA, staff lists, deployments). The report calls itself "Module 01"; in this repo that name is taken by Identity (M01), so this work is called **PA**.
Decision record: D-47 to D-52 in `docs/DECISIONS.md`.

## 1. Scope (from the report, section 2)
In: CNIC registration and lookup, patient data, phone OTP, password setup, login by CNIC + password, login by OTP, forgot/reset password,
session create/validate/refresh/logout, rate limiting and lockout, audit.
Out: NADRA, Patient Dashboard, staff/admin authentication, clinical workflows. The account-claiming flow (existing hospital-created patient) is **designed
for but not built** until its rules are agreed (report 3.1).

## 2. Where it lives (D-47)
- **M03 `patient-identity`** (new scaffold) owns `Patient` and `PatientIdentity` and the protection of CNIC and phone (encrypt, keyed hash, format).
- **M01 `identity-access`** owns the patient login side: `PatientCredential`, `PatientOtpVerification`, `PatientAuthToken`, `PatientSession`,
  `PatientRefreshToken`. M01 calls M03's public API (`dependsOn: ["M03"]`; M03 never calls M01).
- HTTP surface: Next.js route handlers under `src/app/api/v1/**` (the report lists REST endpoints and mentions React Native). Handlers stay thin wrappers over M01/M03 commands.
- Audit goes to the existing `AuditEvent` (D-10), not a second audit table.

## 3. Report to repo name map (D-48)
| Report | Repo (follows the Data Dictionary naming style) |
|---|---|
| PATIENTS | `Patient` (DD) + `PatientIdentity` (DD). CNIC: `identityNumberEncrypted` + `identityLookupHash` UNIQUE. Phone: `phoneEncrypted` + `phoneLookupHash` (index, **not unique**). Address: `addressEncrypted`. `status` PENDING/ACTIVE/DISABLED: new `Patient.portalStatus` |
| USER_CREDENTIALS | `PatientCredential` (staff `UserCredential` stays separate): `patientId` UNIQUE, `passwordHash`, `failedAttemptCount`, `lockedUntil`, `lastLoginAt` |
| OTP_VERIFICATIONS | `PatientOtpVerification`: `otpHash`, `purpose` REGISTRATION/LOGIN/FORGOT_PASSWORD, `attempts`, `expiresAt`, `isUsed`, `verifiedAt`, destination as `phoneEncrypted` + `phoneLookupHash` |
| setup / reset tokens | `PatientAuthToken` (purpose SETUP_PASSWORD / RESET_PASSWORD, hash only, single use) |
| session / refresh | `PatientSession` + `PatientRefreshToken` (hash only, rotation, reuse detection, revoke) |
| AUDIT_LOGS | `AuditEvent` with a new `actorType` value PATIENT |

## 4. Slices (in order; a slice is done only when its tests pass and docs are updated)
| Slice | Content | Report refs | Status |
|---|---|---|---|
| **PA-0** | Docs: this roadmap, decisions D-47..D-52, PROGRESS, source copy of the report | all | DONE (2026-11-15) |
| **PA-1** | Schema and migrations (+ CHECKs and constraint tests): M03 scaffold, `Patient`, `PatientIdentity`, the five M01 patient tables, `AuditEvent` actor PATIENT | 3.1, 3.3, 3.4, 3.6, 4 | WRITTEN, not run (needs Postgres) |
| **PA-2** | Pure domain rules and tests: CNIC (13 digits), phone `+923XXXXXXXXX`, OTP (6 digits, 5 min, 3 attempts, 60 s cooldown, 3 per hour, purpose-bound hash), tokens, password policy, lockout, policies from env | 3.1 to 3.8, 7 | DONE, pure tests run through a shim |
| **PA-3** | Registration: `lookupPatient`, `registerPatient` (pending patient, transaction, concurrent-safe), `sendOtp`/`resendOtp`, `verifyOtp` -> setup token, `setPassword` (Argon2id, ACTIVE, no session) | 3.1, 3.4, 3.5 | DONE in code (2026-11-15): 38 database tests + 7 pure tests pass; see D-53..D-55 |
| **PA-4** | Login: `loginPatientWithPassword` (lockout, decoy hash, throttles before the counter), `requestPatientLoginOtp` / `verifyPatientLoginOtp`, sessions (access token + refresh rotation with reuse detection), `refreshPatientSession`, `logoutPatient`, `getCurrentPatient` | 3.7, 4D | DONE (owner machine 2026-11-15): `pa-login` 50 tests pass; 17/17 mutations caught |
| **PA-5** | Recovery: `forgotPatientPassword`, `verifyForgotPasswordOtp`, `resetPatientPassword` (purpose-scoped token, revoke all sessions, clear lockout) | 3.8 | WRITTEN 2026-11-15 (D-58). Owner run 2026-11-15: 28/29 `pa-recovery` tests passed; the failing one found a real bug (the session-ending loop in `resetPatientPassword` was empty) and is FIXED in the repo, NOT re-run yet. 12 new mutations NOT run |
| **PA-6** | API route handlers `/api/v1/**` (12 endpoints), rate limits per account and IP, restricted CORS, generic errors, no secrets in logs | 5, 7 | WRITTEN 2026-11-15 (D-59): 14 routes, `src/lib/patient-api/`, `tests/pa-api.test.ts` (45 tests, no database; typecheck clean in the sandbox). Not run on the owner machine: `next build`, the routes against a real server |
| **PA-7** | Frontend: 6 screens (register, OTP, set password, login with both options, forgot, reset), secure cookies, countdowns, no local storage of secrets | 6 WRITTEN 2026-11-15 (D-60): `/patient/register`, `/patient/login`, `/patient/forgot-password`, `/patient/home`; run only the pure rules and the API caller (`tests/app-patient-form.test.ts`); NOT run in a browser, `next build` or against the live routes |
| **PA-8** | Hardening: pending-registration cleanup (24 h), log-leak tests, plaintext-OTP DB test, concurrency test, protected-route test, the 18 existing tests T1-T18 | 8, 9 | WRITTEN 2026-11-15 (D-61), PARTLY: cleanup command + script, `tests/pa-cleanup.test.ts`, `tests/pa-e2e.test.ts` (real routes + real commands + Postgres), 11 new mutations, a leftover debug log removed from the route handler. **T1-T18 NOT built: the 18 original test cases were never supplied (section 6 item 1).** Not run on the owner machine |
| **PA-9** | Account claiming for hospital-created patients (OTP only to the phone on file) | 3.1 | WRITTEN, NOT RUN: see `docs/ROADMAP-M01-COMPLETION.md` C-1 (rules chosen there: CNIC + date of birth). Hospital-assisted recovery is C-4. |
Priority 1/2/3 of the report's section 9 maps to PA-3..PA-5 (P1), PA-6/PA-8 (P2); NADRA, guardian registration (P3) are out.

## 5. What this report changes in existing work
- Staff work (B-4 to D-46) stays as built and tested; nothing is deleted. It is paused, not removed. Staff and patient credentials are separate tables.
- D-24 (patient CNIC + OTP login) is replaced by the report: password login **and** OTP login, 6-digit OTP, purposes REGISTRATION/LOGIN/FORGOT_PASSWORD.
- IAM-003 ("identity number alone cannot authenticate") still holds: CNIC always comes with a password or a one-time code.

## 6. Questions for the project owner / PM (nothing below is guessed in code)
1. **T1-T18:** "the existing 18 test cases" are not in the repo or the source docs. Please supply them.
2. **Hospital-created patients** (D-49): `Patient.portalStatus` is NULL for them (no portal account). OK, or should it be another value?
3. **Existing CNIC at registration:** the report says "do not unnecessarily disclose whether a CNIC exists" but lookup must stop duplicates. Proposal (D-50): lookup always answers "continue", and `register` answers the same for a taken CNIC while sending nothing; a real claim flow comes in PA-9. Confirm.
4. **Token lifetimes:** access token, refresh token, setup token, reset token: values not in the report. Dev placeholders only, required env in production.
5. **Rate limits** for lookup/register/login by IP and by account (report gives only OTP and lockout numbers).
6. **Phone ownership and the OTP provider:** an SMS sender is SIMULATED (prints in development, never in production).
7. **Gender values** ("approved values") and which address fields are required.
8. **Password rule** (minimum length, character classes) for patients.
9. `verificationSource` value for a self-entered CNIC (D-49 proposes `SELF_DECLARED`; not in the Data Dictionary list).
10. Lockout vs. attacker lock-outs (report 3.7): D-51 proposes per-IP and per-account throttling before the counter and a time-limited lock that OTP login can still clear. Confirm.

## 7. Verification honesty
The sandbox has no Postgres, no Prisma engine and no network. Pure tests can be run through a shim; database tests are written and must be run on the owner machine.
