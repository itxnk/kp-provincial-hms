# M01 split: backend track and frontend track

> **2026-11-15: both tracks are paused for the PM's patient registration and login work (PA, D-47). Use `docs/ROADMAP-PATIENT-AUTH.md`. Backend PA slices PA-3..PA-6/PA-8 go to the backend track; PA-7 (screens) to the frontend track; the tables above stay as they are.**

Two Claude sessions work on M01 (Identity, Authentication, Authorization and Tenancy) at the same time, one per track.
Each session starts by reading `CLAUDE.md`, this file, and **only its own** track file in `docs/progress/`.

| Track | Session prompt | Track file |
|---|---|---|
| Backend | "You are the M01 BACKEND session." | `docs/progress/M01-backend.md` |
| Frontend | "You are the M01 FRONTEND session." | `docs/progress/M01-frontend.md` |

## 1. Who owns what (a session edits only its own paths)

| Path | Backend | Frontend |
|---|---|---|
| `src/modules/**` (domain, commands, queries, repository, seed, `index.ts`, `module.ts`) | OWNS | read only (via `@/modules/<slug>` public API) |
| `src/shared/**` | OWNS | read only |
| `prisma/**`, `scripts/**` | OWNS | no |
| `tests/m01-*.test.ts`, `tests/shared-*.test.ts`, `tests/architecture.test.ts` | OWNS | no |
| `src/app/**`, `src/lib/**` | no | OWNS |
| `tests/app-*.test.ts` (UI/nav/shell tests) | no | OWNS |
| `docs/progress/M01-backend.md` | OWNS | no |
| `docs/progress/M01-frontend.md` | no | OWNS |
| `docs/DECISIONS.md` | append a new row only | append a new row only |
| `docs/PROGRESS.md`, `docs/M01-TRACKS.md` (the contract table) | edit only your own line/row | edit only your own line/row |
| `CLAUDE.md`, `docs/ARCHITECTURE.md` | project owner decides | project owner decides |

If you need a change in a path you do not own, do not make it. Add a request row in section 4 and tell the owner.

## 2. The contract (what the frontend may call)

The frontend only imports from `@/modules/identity-access` and `@/modules/hospital-registry` (the architecture test enforces this).
It calls a function only when its status below is **READY**. Until then it builds the screen with static props and no data calls.
The backend flips a row to READY in the same change that exports the function from `index.ts` and adds its tests.

Commands and queries **return plain data and throw** the shared errors in `src/shared/errors.ts` (`UnauthenticatedError`, `ForbiddenError`,
`ValidationError`, `NotFoundError`, `ConflictError`, `TenantViolationError`). They never return an `ActionResult` and never put a permission
code, target existence or lock reason in a message. The frontend turns thrown errors into the `ActionResult<T>` of API contracts 4.3 in one
place (`src/lib/action-result.ts`, frontend-owned). Field names come from the Data Dictionary (`scripts/dd.sh`); exact TypeScript types are published by the backend in `index.ts` and win over anything written here.

| ID | Function (public API of M01) | Frontend need (FRONTEND-NEEDS #) | Permission | Status |
|---|---|---|---|---|
| C-00 | `getCurrentPrincipal`, `authenticateStaff`, `logoutStaff`, `getActiveAssignments`, `resolveWorkspaceAccess`, `canOpenHospital`, `roleNamesForHospital`, `commandRoleNames`, session token helpers | shell, login, workspaces | none | READY (export fix in session 10) |
| C-01 | `getGrantedPermissions(deps, userId, scope: ScopeRef) -> ReadonlySet<string>` (same decision code as `createAuthorizer`: current assignments, DENY wins, deployment rule) | 1 menus by role | none (own permissions only) | READY (2026-11-14) |
| C-02 | Thrown error contract only (no function). Frontend maps `AppError.code` to `/access-denied`, generic messages and field errors | 2 access denied | n/a | frontend only |
| C-03 | `listRoles(deps, ctx)` -> Role (`roleCode`, `name`, `description`, `isReadOnly`, `isActive`) with its permission codes | 3 roles catalogue (read-only) | OPEN: which code gates reading | BLOCKED: owner decision |
| C-04 | `listStaffAccounts(deps, ctx, scope)`, `getStaffAccount(deps, ctx, userId)` -> `fullName`, `email`, `accountStatus`, `lastLoginAt`, `mfaRequired` | 4 staff accounts | `user.account.manage` or an agreed read permission | TODO backend |
| C-05 | `assignRole(deps, ctx, { userId, roleCode, scope, validFrom?, validTo?, reasonCode? }) -> { assignmentId, created }`, `revokeRoleAssignment(deps, ctx, { assignmentId, reasonCode? }) -> { assignmentId, revoked }`, `listAssignmentsForUser(deps, ctx, userId, scope: ScopeRef) -> AssignmentView[]` (audit + outbox, bump `sessionVersion`, event `role.assignment.changed`; D-37) | 5 role assignments | `role.assignment.manage` (privileged roles also need it at PROVINCE) | READY (2026-11-14). `deps` = `{ db, authorizer }`. DISTRICT scope is refused until D-14. Pass the scope of the current workspace to the list. Types are exported from `index.ts` |
| C-06 | `revokeSessions(deps, ctx, { userId, scope, reasonCode? }) -> { userId }`, `listSecurityEvents(deps, ctx, userId, scope, { limit? }) -> SecurityEventView[]` (scope = `{ type: "PROVINCE" }` or `{ type: "HOSPITAL", hospitalId }`; D-38) | 6 sessions and security | `session.revoke` | READY (2026-11-14). Only Provincial Super Admin holds `session.revoke` in the candidate grants. DISTRICT scope refused until D-14. Per-device revoke still needs D-30 |
| C-07 | `deployStaff`, `transferStaff`, `listDeployments` | 7 staff deployments | `staff.deployment.manage` | BLOCKED: D-34 decisions and M02 `HospitalDepartment` |
| C-08 | MFA step and recovery commands | 8 MFA | privileged roles | BLOCKED: D-27 |
| C-09 | `createStaffAccount(deps, ctx, { fullName, email, cnic, scope, reasonCode? }) -> { userId, temporaryPassword, temporaryPasswordExpiresAt }` (deps = `{ db, authorizer, hasher, identityKeys, policy? }`; scope = PROVINCE or HOSPITAL; D-44) and `activateStaffAccount(deps, { email, temporaryPassword, newPassword, correlationId }) -> { ok: true, userId } \| { ok: false, code: "INVALID_INPUT" \| "ACTIVATION_FAILED" }` (deps = `{ db, hasher, loginPolicy, invitePolicy?, passwordPolicy? }`). `authenticateStaff` also answers `{ ok: false, code: "PASSWORD_CHANGE_REQUIRED" }` for the correct temporary password of a new account (pass `invitePolicy` in its deps; without it a first sign-in fails closed). Also exported: `loadStaffIdentityKeys`, `DEV_STAFF_IDENTITY_KEYS`, `normalizeCnic`, `loadInvitePolicy`, `loadPasswordPolicy` | 4 staff accounts (create) | create: `user.account.manage` at the scope. **activate: no permission, no session** (the new person calls it from the login page, like login) | CODE AND TESTS WRITTEN 2026-11-14 (D-44, replaces the invite-code version of D-41). Pure tests pass (CNIC, account rules, form rules); the database tests were NOT run (no Postgres in the sandbox). Do not rely on it until the owner has run `npm test`. `temporaryPassword` is returned once and must be shown once, never stored or logged. Errors thrown by create: Validation (incl. `cnic`), Forbidden, TenantViolation, Conflict (duplicate email or CNIC), NotFound |

## 3. Rules for working in parallel

1. **Contract first.** For each C-xx the backend first exports the types and the function with tests, then flips the status. The frontend never guesses a type.
2. **No shared edits.** Never edit a file the other track owns. Both tracks only append to `docs/DECISIONS.md` (new row, next free D-number; the last one at the time of writing is D-35).
3. **Separate branches.** Backend: `m01-backend`. Frontend: `m01-frontend`. Merge to main in small pieces; the backend merges contract changes first. Run `npm run typecheck && npm test` before every merge.
4. **Authorization is always server-side.** The frontend hides menu items for looks only. Every page and Server Action calls `requireUser()` / the workspace guards, and every command checks `authorizer.require` itself.
5. **Tenant.** The active hospital comes from the route slug resolved on the server. Neither track accepts a hospital id from the client.
6. **Session end:** each session updates only its track file (move the task to Done, set its Next task, list what was NOT verified). The project owner updates `docs/PROGRESS.md` from the two track files.
7. **Blocked by an owner decision?** Stop that item, write it in the track file under "Needs the project owner", and take the next item. Do not invent values.

## 4. Requests between tracks (add a row, do not edit the other track's files)

| # | From | To | Request | Status |
|---|---|---|---|---|
| R-01 | frontend | backend | C-01 `getGrantedPermissions` so the nav can be filtered | DONE 2026-11-14 (READY; call it with the scope of the current workspace: HOSPITAL for `/app/[hospitalSlug]`, PROVINCE for `/command`) |
| R-02 | frontend | backend | A read query for the assign form's role picker: the roles the caller may assign at a scope (`roleCode`, `name`, `isActive`, and whether it is privileged), so the form can show a select instead of a typed code. Related to C-03 (blocked on which permission gates reading the catalogue). | OPEN |
| R-03 | frontend | backend (M02) | A hospital list for the hospital picker (`listHospitals`: `slug`, `name`, `status`) for a caller with province authority, so the form can show a select instead of a typed slug. Needs an owner decision on which permission gates it. | OPEN |
| R-04 | frontend | backend | With a Postgres whose timezone is Asia/Karachi, `tests/m01-authenticate-staff.test.ts` fails 2 tests (an expired lock still locks: "allows sign-in again once the lock has expired" and "restarts the count after an expired lock"). With the test database set to UTC all 354 tests pass, in both node timezones. Please find out how the raw `timestamptz` read (`lockedUntil`, and any other raw timestamp read) behaves under a non-UTC database timezone and make it timezone-proof (for example read it as text with an explicit offset, or set the connection timezone to UTC in `db.ts`). A production database in Pakistan time could hit the same problem. | OPEN |
| R-05 | backend | frontend | Owner asked the backend session to make minimal edits in `src/app/login`, `src/app/forgot-password`, `src/app/reset-password`, `src/lib/staff-auth.ts`, `src/lib/staff-forms.ts` for CNIC sign-in and recovery (D-45, D-46). Frontend session: review and restyle; contract is the command signatures in `index.ts`. |
