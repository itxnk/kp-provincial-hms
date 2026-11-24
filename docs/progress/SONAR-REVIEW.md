# SonarQube review (testing team, 21 Nov 2026): what each finding was and what was done

A SonarQube finding is a warning, not a proof of a bug. Each one was checked against the code. Result: FIXED (a real defect or a safe cleanup), TEST (the test lacked an assertion), DOCUMENTED (the code is right; the reason is now written next to it).

| # | Finding | Verdict | What was done |
|---|---|---|---|
| 001 | SHA-1 in UUID v5 (`seed-access-catalogue.ts`) | DOCUMENTED | UUID v5 requires SHA-1 and the value is a seed row id, not a secret. Reason written beside the code, `NOSONAR`. Ids must never change, so the algorithm was not touched. Same note on HMAC-SHA1 in `totp.ts` (RFC 6238). |
| 002, 003 | Default `.sort()` in `pickNavPermissions` and the allowed-permission list | FIXED | `compareCodeUnits` (`src/shared/compare.ts`): the same order as before, now explicit. |
| 004 | `canonicalJson` key sort | FIXED, SAFE | Same comparator. A test compares it with the old code so stored audit hashes cannot change. |
| 005 | Migration folder sort, helper not covered | FIXED, TEST | `listMigrationFolders` in `tests/helpers.ts` (explicit order) and `tests/migration-helper.test.ts`. |
| 006 | "Hard-coded password" `PASSWORD_HASH_ALGORITHM` | DOCUMENTED | False positive: the label of the hashing algorithm. `NOSONAR` with the reason. |
| 007 | Regex in the markdown parser | FIXED | `scripts/gen-access-catalogue.mjs`: table rows are split with string code. The generated catalogue is byte-identical. |
| 008 | Promise without a rejection handler, patient shell | FIXED | Failure of the session check sends the person to sign in; later parts (name, unread count) stay empty. |
| 009 | Same, `use-remote` hook | FIXED | A rejecting loader now becomes an `error` result, so the error box and Retry show. |
| 010 | Same, doctor loading and `submit()` | FIXED | Doctor loading uses the hook (009). `submit()` catches a thrown call, clears "Booking…" and keeps the Idempotency-Key for a safe retry. |
| 011 | Regex in cron Bearer secret | FIXED | String steps, same accepted headers (tests). |
| 012, 013 | E-mail regex (general and staff) | FIXED | `src/shared/email-format.ts`, used by both. A test proves it accepts and refuses the same values as the old pattern and stays fast on hostile input. |
| 014 | Trailing-slash regex in the file URL signer | FIXED | Loop, as suggested. Tests for none, one, many slashes. The dev key was already refused in production by `loadDevFileUrlSigner`. |
| 015, 016 | PATH / shell in the mutation scripts | FIXED | `node` (the running binary) + the project's own `vitest.mjs`, no `npx`, no shell. 016 is the same line in the other script, so it is one fix in two files. |
| 017, 021, 022, 023 | `authz.require` without an assertion | TEST | `.resolves.toBeUndefined()` (the method returns `Promise<void>`). Negative cases already existed in the same files. |
| 018 | M01 migration: valid scoped assignments | TEST | Row counts and the stored rows are checked. |
| 019, 020 | StaffDeployment valid insert, canonical status | TEST | The stored row is read back (hospital, user, department, specialty, status, dates). Unknown hospital and user were already tested. |
| 024 | OPDAppointment null doctor, idempotency key | TEST | Stored null doctor checked; refused duplicate leaves exactly one row. |
| 025, 026, 027 | Notification recipient, read-in-app, status/template | TEST | Stored recipients, `readAt`, statuses, template codes and payloads are read back. |
| 028 | PatientRecordFile | TEST | Stored rows with and without an encounter are read back. |
| (overall) | Coverage 0%, duplication 12.7%, Security D, Reliability D | PARTLY | `npm run test:coverage` writes `coverage/lcov.info`; `sonar-project.properties` points the scanner at it and excludes the generated Prisma client. Duplication was not refactored (no finding names a location). Re-run the scan to see the new ratings. |
