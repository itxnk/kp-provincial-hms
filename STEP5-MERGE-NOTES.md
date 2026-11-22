# Step 5 merge notes (do these by hand; do NOT overwrite these 4 files, they changed since step 5 was written)

## 1. package.json: add one line under "db:seed:demo"
    "db:seed:records": "tsx scripts/seed-dev-record-file.ts",

## 2. .gitignore: add a line
    .dev-files

## 3. .env.example: append
    # Step 5 (D-86): demo file download (development only; the route answers 404 in production)
    # DEV_FILE_STORE_DIR=<folder holding the demo files; default .dev-files in the project folder>

## 4. docs/DECISIONS.md: add after the last row (D-85 is already taken by C-8 MFA, so this is D-86)
| D-86 | 2026-11-21 | **PROPOSED (roadmap step 5: file download route, DEMO version with a local store).** The signed link of API-09 (`/dev-files/<recordId>?e=&n=&s=`) leads to a file in development: `GET /dev-files/:id` calls M04 `downloadRecordFile`: it finds the RELEASED record by id, checks the link against that row's own patient id, record id and storage key, then the 15-minute expiry, then reads the file from a local folder (`DEV_FILE_STORE_DIR`, default `.dev-files`; port `FileStore`). The link is the credential (no session). Missing, malformed, unreleased, forged and file-missing all give the same 404; only a genuine link past 15 minutes gives 410. Storage keys are never used as a path without checks. **Production:** the route is 404 and the dev signer and local store refuse to start (step 9 replaces them). `findReleasedRecordFile` is unscoped by patient ON PURPOSE and used only here. No schema change, no migration, no dependency. Tech Lead to confirm: link-as-credential with no session; 410 for an expired link. |

## 5. docs/PROGRESS.md: add at the top of "Next task"
**FILE DOWNLOAD ROUTE, DEMO (roadmap step 5, D-86, PROPOSED):** `GET /dev-files/:id?e=&n=&s=` serves the file behind the signed link of `GET /api/patient/records/:id` in development. Files: `src/app/dev-files/[id]/route.ts`, `src/lib/dev-files/{handler,server}.ts`, M04 `queries/download-record-file.ts`, `domain/dev-file-store.ts`, repository `findReleasedRecordFile`. Demo data: `npm run db:seed:records` (after `db:seed:hospitals` and `db:seed:dev`). Setting: `DEV_FILE_STORE_DIR`. Test: `tests/step5-file-download.test.ts` (24). RUN: that file, `architecture`, `pd-file-url-signer`, `pd-record-api`, `tsc --noEmit`. NOT run: database suites, the route on `next dev`, `next build`, the seed script on Postgres. Next: step 6; step 9 needs a storage provider.
