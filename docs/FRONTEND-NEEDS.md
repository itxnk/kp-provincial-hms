# What the frontend needs from the backend

Written by the frontend Claude for the backend Claude. The frontend only calls module public APIs from `src/app` and `src/lib`, never `src/modules/*` internals, and never trusts a client-supplied hospital id. Field names below come from the Data Dictionary; nothing here is a new DTO. If a name is wrong, change the doc or `docs/DECISIONS.md`, not the schema.

## Already used by the frontend (please keep the signatures stable or tell us)
- M01: `getCurrentPrincipal`, `getActiveAssignments`, `resolveWorkspaceAccess`, `canOpenHospital`, `roleNamesForHospital`, `commandRoleNames`, `authenticateStaff`, `logoutStaff`, session token helpers.
- M02: `getHospitalBySlug`, `listHospitalsByIds`.
- Shell navigation expects a set of granted permission codes (`ReadonlySet<string>`) for the signed-in person. See `src/app/(portal)/shell/nav.ts`, `visibleNav(NAV, granted)`. Today it receives `null`.

## Needed, in the order the screens will be built
| # | Screen | Needs from the backend | Notes |
|---|---|---|---|
| 1 | Menus by role | A query returning the person's granted permission codes (union over current assignments, per scope). Ideally the same code path `requirePermission` uses. | Hiding menus is cosmetic; every route still calls `requirePermission`. |
| 2 | Access denied | `requirePermission` throwing a typed error the app can map to `/access-denied`. | The screen never names the missing permission. |
| 3 | Roles and permissions catalogue (read-only) | Query listing `Role` (roleCode, name, description, isReadOnly, isActive) with its `Permission` codes. | Open question: which permission gates reading? `role.catalogue.manage` is create/change in the Roles Matrix. |
| 4 | Staff accounts list and detail | List/get query over `GlobalUser` (fullName, email, accountStatus, lastLoginAt, mfaRequired) scoped by who is asking: Super Admin province-wide, Hospital Admin own hospital only. | Needs `user.account.manage` or an agreed read permission. |
| 5 | Role assignments | `getActiveAssignments`-style list for another user, `assignRole`, `revokeRoleAssignment`. | Privileged changes audited and session-revoking. |
| 6 | Sessions and security | `revokeSessions` (bumps `sessionVersion`), recent security events query. | Per-device revoke needs the session-table decision (D-30). |
| 7 | Staff deployments | `StaffDeployment` table, `deployStaff`, `transferStaff`, list query. | Needs M02 `HospitalDepartment` for the department picker. |
| 8 | MFA step and recovery | Decisions D-27 and the recovery policy, then the commands. | UI waits. |

## Error shape the UI will map
Typed results as in API contracts (`ActionResult<T>`). The UI shows a generic message for UNAUTHENTICATED and FORBIDDEN, and field messages for validation errors. Please never put the missing permission, target existence, or lock reason in a message that reaches a screen.

## Files the frontend owns (please avoid editing)
`src/app/**`, `src/lib/session.ts`, `src/lib/workspaces.ts`. Shared docs (`PROGRESS.md`, `DECISIONS.md`) are edited by both: add entries, do not rewrite existing ones.
