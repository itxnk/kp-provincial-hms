// Mutation check for the PD-9 protections of the Patient Dashboard API: breaks each one in turn, runs the end-to-end suite (tests/pd-e2e.test.ts),
// and reports whether a test caught it. A mutation that survives (no test failed) is a hole in the tests.
// Usage (needs Postgres and `npm install`, like `npm test`):  node scripts/pd-mutation-check.mjs [id ...]
// Every file is restored afterwards, even on a crash or Ctrl+C.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Run vitest with the Node binary that is running this script and the project's own vitest file: no `npx`, no PATH lookup, no shell
// (a PATH entry or a shell cannot swap in another program, and no argument is ever read by a shell).
const vitestEntry = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
const runVitest = (files) => spawnSync(process.execPath, [vitestEntry, 'run', ...files, '--reporter=dot'], { encoding: 'utf8' });

const opd = 'src/modules/opd-scheduling/';
const care = 'src/modules/patient-care/';
const rx = 'src/modules/pharmacy-stores/';
const notif = 'src/modules/integrations-outbox/';
const portal = 'src/lib/patient-portal/';
const api = 'src/lib/patient-api/';

const MUTATIONS = [
  // ---- isolation: every read and write is scoped to the patient from the token
  { id: 'appt-read-scope', file: opd + 'repository/appointment-repository.ts', from: '`SELECT ${COLUMNS} FROM "OPDAppointment" WHERE "opdAppointmentId" = $1::uuid AND "patientId" = $2::uuid`,', to: '`SELECT ${COLUMNS} FROM "OPDAppointment" WHERE "opdAppointmentId" = $1::uuid AND $2::uuid IS NOT NULL`,' },
  { id: 'appt-cancel-lock-scope', file: opd + 'repository/appointment-repository.ts', from: '"opdAppointmentId" = $1::uuid AND "patientId" = $2::uuid FOR UPDATE', to: '"opdAppointmentId" = $1::uuid AND $2::uuid IS NOT NULL FOR UPDATE' },
  { id: 'record-list-scope', file: care + 'repository/record-repository.ts', from: 'let sql = `"patientId" = $1::uuid AND ${RELEASED}`;', to: 'let sql = `$1::uuid IS NOT NULL AND ${RELEASED}`;' },
  { id: 'record-get-scope', file: care + 'repository/record-repository.ts', from: '"patientRecordFileId" = $1::uuid AND "patientId" = $2::uuid AND ${RELEASED}', to: '"patientRecordFileId" = $1::uuid AND $2::uuid IS NOT NULL AND ${RELEASED}' },
  { id: 'prescription-list-scope', file: rx + 'repository/prescription-repository.ts', from: 'let sql = `"patientId" = $1::uuid AND ${RELEASED}`;', to: 'let sql = `$1::uuid IS NOT NULL AND ${RELEASED}`;' },
  { id: 'notification-read-scope', file: notif + 'repository/notification-repository.ts', from: 'WHERE "notificationId" = $1::uuid AND "patientId" = $2::uuid AND "channelCode" = \'IN_APP\'\n      RETURNING', to: 'WHERE "notificationId" = $1::uuid AND $2::uuid IS NOT NULL AND "channelCode" = \'IN_APP\'\n      RETURNING' },
  // ---- release gates: an unreleased record or prescription is invisible
  { id: 'record-release-gate', file: care + 'repository/record-repository.ts', from: 'const RELEASED = `"releasedToPatientAt" IS NOT NULL AND "releasedToPatientAt" <= now()`;', to: 'const RELEASED = `true`;' },
  { id: 'prescription-release-gate', file: rx + 'repository/prescription-repository.ts', from: 'const RELEASED = `"signedAt" IS NOT NULL AND "releasedToPatientAt" IS NOT NULL AND "releasedToPatientAt" <= now()`;', to: 'const RELEASED = `true`;' },
  // ---- signed file link
  { id: 'file-link-ttl', file: care + 'domain/file-url-signer.ts', from: 'FILE_URL_TTL_SECONDS = 15 * 60', to: 'FILE_URL_TTL_SECONDS = 60 * 60' },
  { id: 'file-link-fresh-nonce', file: care + 'domain/file-url-signer.ts', from: 'opts.nonce ?? (() => randomBytes(8).toString("hex"))', to: 'opts.nonce ?? (() => "0000000000000000")' },
  // ---- cancellation rules
  { id: 'cancel-24h-window', file: opd + 'domain/booking-rules.ts', from: 'scheduledStartAt.getTime() - now.getTime() >= CANCEL_MIN_LEAD_MS', to: 'scheduledStartAt.getTime() - now.getTime() >= -1e15' },
  { id: 'cancel-audit-entry', file: opd + 'commands/cancel-own-appointment.ts', from: 'actionCode: "opd.appointment.cancel",', to: 'actionCode: "opd.appointment.cancelled",' },
  { id: 'profile-audit-entry', file: 'src/modules/patient-identity/commands/update-patient-contact.ts', from: 'actionCode: "patient.profile.update"', to: 'actionCode: "patient.profile.updated"' },
  // ---- notifications
  { id: 'notification-keeps-first-read', file: notif + 'repository/notification-repository.ts', from: 'SET "readAt" = COALESCE("readAt", $3::timestamptz),', to: 'SET "readAt" = $3::timestamptz,' },
  // ---- throttling (V1.2 s.2)
  { id: 'limit-global', file: portal + 'limiter.ts', from: 'global: { max: 100, windowSeconds: 60 },', to: 'global: { max: 100000, windowSeconds: 60 },' },
  { id: 'limit-profile', file: portal + 'limiter.ts', from: '"profile.update": { max: 5, windowSeconds: 60 },', to: '"profile.update": { max: 5000, windowSeconds: 60 },' },
  { id: 'limit-book', file: portal + 'limiter.ts', from: '"appointments.book": { max: 10, windowSeconds: 60 },', to: '"appointments.book": { max: 10000, windowSeconds: 60 },' },
  { id: 'limit-cancel', file: portal + 'limiter.ts', from: '"appointments.cancel": { max: 10, windowSeconds: 60 },', to: '"appointments.cancel": { max: 10000, windowSeconds: 60 },' },
  { id: 'limit-notifications', file: portal + 'limiter.ts', from: '"notifications.write": { max: 30, windowSeconds: 60 },', to: '"notifications.write": { max: 30000, windowSeconds: 60 },' },
  { id: 'guard-ip-limit', file: portal + 'guard.ts', from: 'if (!ipOnly.allowed) return', to: 'if (false) return' },
  { id: 'guard-patient-limit', file: portal + 'guard.ts', from: 'if (!p.allowed) return', to: 'if (false) return' },
  // ---- list queries
  { id: 'list-max-limit', file: portal + 'list-query.ts', from: 'export const MAX_LIMIT = 50;', to: 'export const MAX_LIMIT = 5000;' },
  { id: 'list-sort-whitelist', file: portal + 'list-query.ts', from: '!spec.sorts.includes(m[1]!)', to: 'false' },
  { id: 'list-unknown-params', file: portal + 'list-query.ts', from: 'if (!allowed.has(key))', to: 'if (false)' },
  { id: 'list-offset', file: portal + 'list-query.ts', from: 'offset: (page - 1) * limit', to: 'offset: page * limit' },
  { id: 'list-page-count', file: portal + 'envelope.ts', from: 'Math.ceil(total / limit)', to: 'Math.floor(total / limit)' },
  // ---- session and cookie
  { id: 'cookie-http-only', file: api + 'http.ts', from: '"HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`', to: '"SameSite=Strict", `Max-Age=${maxAge}`' },
  { id: 'cookie-cleared-on-logout', file: api + 'http.ts', from: '"HttpOnly", "SameSite=Strict", "Max-Age=0"', to: '"HttpOnly", "SameSite=Strict", "Max-Age=3600"' },
];

const only = process.argv.slice(2);
const todo = only.length ? MUTATIONS.filter((m) => only.includes(m.id)) : MUTATIONS;
const TESTS = ['tests/pd-e2e.test.ts'];
const originals = new Map();
const restore = () => {
  for (const [f, t] of originals) writeFileSync(f, t);
  originals.clear();
};
process.on('SIGINT', () => {
  restore();
  process.exit(130);
});
process.on('exit', restore);

const results = [];
for (const m of todo) {
  if (!existsSync(m.file)) {
    results.push([m.id, 'MISSING FILE']);
    console.log(`${m.id.padEnd(30)} MISSING FILE`);
    continue;
  }
  const src = readFileSync(m.file, 'utf8');
  const parts = src.split(m.from).length - 1;
  if (parts !== 1) {
    results.push([m.id, parts === 0 ? 'PATTERN NOT FOUND (update the script)' : 'PATTERN NOT UNIQUE']);
    console.log(`${m.id.padEnd(30)} ${results[results.length - 1][1]}`);
    continue;
  }
  originals.set(m.file, src);
  writeFileSync(m.file, src.replace(m.from, () => m.to));
  const r = runVitest(m.tests ?? TESTS);
  restore();
  results.push([m.id, r.status === 0 ? 'SURVIVED  <-- no test failed, add one' : 'caught']);
  console.log(`${m.id.padEnd(30)} ${results[results.length - 1][1]}`);
}
const bad = results.filter(([, s]) => s !== 'caught');
console.log(`\n${results.length - bad.length}/${results.length} mutations caught`);
process.exit(bad.length ? 1 : 0);
