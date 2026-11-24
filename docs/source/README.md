# Source document set (v0.1 drafts, KP Provincial HMS)

Text conversions of the originals. They are large: use `grep -n` or open the specific section. Precedence if they conflict: Architecture v1.5 > SRS > Data Dictionary > Roles Matrix > Module Specs > API Contracts.

| File | What it is | Read it when |
|---|---|---|
| `architecture-v1.5.md` | Controlling architecture baseline (scope, modules, workflows, gates, appendices) | Designing anything cross-cutting; checking intent |
| `srs.md` | 252 numbered requirements (IAM-001.., ORG-001.., BR-.., NFR-..), business rules, TBD list | Tracing a story to requirement IDs |
| `data-dictionary.md` | Canonical models, fields, types, constraints, state machines (145 models) | Adding tables. Use `scripts/dd.sh <Model>` |
| `roles-permissions.md` | Roles, permission codes, scope rules | Writing authorization / seeding roles |
| `module-specs.md` | 19 module specs + build order (section 27). Split copies in `docs/modules/` | Starting a module |
| `api-contracts.md` | Proposed command/query/event/DTO shapes, provider ports, webhooks | Defining a module's public API |
| `config-catalogue.md` | What is configurable, owners, validation | Anything "configurable" |
| `infrastructure.md` | Hosting, deployment, backup/DR, observability design | DevOps / deployment work |
| `testing-plan.md` | Test strategy, SRS -> test mapping, gates | Writing tests, acceptance |
| `pilot-site.md` | Pilot-hospital survey form and open site decisions | Site config, capacity |
| `backlog.md` | 64 stories, epics, Definition of Ready/Done, gates, sprint plan | Planning, DoD |
| `pm-patient-auth-report.md` | **Binding PM report**: patient registration, OTP, password, login, recovery (text conversion of the PDF) | Always, for PA work. Wins over other source docs (D-47) |
| `prisma-schema-doc.md` | Description of the (never-published) 145-model schema candidate | Reference only |
| `e2-validation-report.md` | Findings on that candidate (P1 schema defects) | When adding the affected models |
| `e2-reference-sql/` | Candidate constraint/FK SQL (unvalidated, not applied anywhere) | Mining constraint ideas; do not apply blindly |

Note: the executable `schema.prisma` and the E10 synthetic data pack were **not** in the original package.
| `pm-patient-dashboard-v1.2.md` | **Binding PM decision log** for the Patient Dashboard: response formats, rate limits, booking/cancel rules, signed URLs, session rules, whitelists, audit | Always, for PD work (D-62). Wins over the V1.0/V1.1 text for rules and formats |
| `pm-patient-dashboard-v1.0-v1.1.md` | **Binding PM documentation** of the dashboard architecture: 16 routes, flows, 8-table inventory, issue register ISS-01..12 | PD routes and flows (D-62) |
