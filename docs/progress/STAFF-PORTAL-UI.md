# Staff portal redesign and missing screens (2026-11-19)

**Look:** `src/app/(portal)/shell/shell.css` now follows the patient portal (navy gradient sidebar, frosted top bar, banner, stat tiles, rounded cards, pill badges). Shared pieces: `src/app/(portal)/_ui/` (`kit.tsx`, `action-form.tsx`, `sessions-view.tsx`).

**New screens (all thin wrappers; every rule and permission check is in the module command/query):**
- `/command/users` staff directory (M01 `listStaffAccounts`, `user.account.manage`)
- `/command/roles` read-only catalogue (M01 `listRoleCatalogue`, `role.catalogue.manage`)
- `/command/hospitals`, `/new`, `/[slug]` registry list, create, edit profile, status moves (M02 `listHospitals`, `listDistricts` + existing commands)
- `/command/sessions` and `/app/[slug]/sessions` activity timeline and sign-out everywhere (existing `listSecurityEvents`, `revokeSessions`)
- `/app/[slug]/deployments` list, post, change status (NEW M01 commands `deployStaff`, `changeDeploymentStatus`, queries `listStaffDeployments`, `listHospitalStaff`; audit `iam.deployment.created/status`)
- Home, Command centre and hospital overview now show banner, stats and quick-action tiles taken from the menu and the person's permissions.

**Not done / not verified:** no new automated tests for the new queries and the deployment commands (CLAUDE.md asks for them); they were exercised by hand in a browser against local Postgres. The role catalogue screen is read-only because no catalogue-editing command exists. `tests/pd-e2e.test.ts` fails when Redis is on in this sandbox (RATE_LIMITED) and passes with `REDIS_URL=`; unrelated to this change.
