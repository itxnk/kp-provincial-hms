// Mutation check for the PA-4, PA-5, PA-6 (HTTP layer) and PA-8 (cleanup) protections: breaks each one in turn, runs the PA tests, and reports whether a test caught it.
// Usage (needs Postgres and `npm install`, like `npm test`):  node scripts/pa-mutation-check.mjs [id ...]
// Every file is restored afterwards, even on a crash or Ctrl+C. A mutation that survives (no test failed) is a hole in the tests.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Run vitest with the Node binary that is running this script and the project's own vitest file: no `npx`, no PATH lookup, no shell
// (a PATH entry or a shell cannot swap in another program, and no argument is ever read by a shell).
const vitestEntry = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
const runVitest = (files) => spawnSync(process.execPath, [vitestEntry, 'run', ...files, '--reporter=dot'], { encoding: 'utf8' });

const base = 'src/modules/identity-access/';
const api = 'src/lib/patient-api/';
const m03 = 'src/modules/patient-identity/';
const MUTATIONS = [
  {
    id: 'lock-threshold',
    file: base + 'domain/patient-password-rules.ts',
    from: 'if (count >= policy.maxFailedAttempts)',
    to: 'if (count >= policy.maxFailedAttempts + 1000)',
  },
  {
    id: 'locked-check',
    file: base + 'commands/login-patient-with-password.ts',
    from: 'if (isLocked({ failedAttemptCount: credential.failedAttemptCount',
    to: 'if (false && isLocked({ failedAttemptCount: credential.failedAttemptCount',
  },
  {
    id: 'status-check-login',
    file: base + 'commands/login-patient-with-password.ts',
    from: 'if (!canAuthenticate(patient.portalStatus, !!cred)) {',
    to: 'if (false) {',
  },
  {
    id: 'decoy-verify',
    file: base + 'commands/login-patient-with-password.ts',
    from: '      await decoyVerify(deps.hasher, password);\n      return deny("UNKNOWN_IDENTIFIER", null);',
    to: '      return deny("UNKNOWN_IDENTIFIER", null);',
  },
  {
    id: 'credential-row-lock',
    file: base + 'repository/patient-auth-repository.ts',
    from: 'FROM "PatientCredential" WHERE "patientId" = $1::uuid FOR UPDATE`',
    to: 'FROM "PatientCredential" WHERE "patientId" = $1::uuid`',
  },
  {
    id: 'success-clears-counter',
    file: base + 'repository/patient-auth-repository.ts',
    from: '"failedAttemptCount" = 0, "lockedUntil" = NULL, "lastLoginAt"',
    to: '"lastLoginAt"',
  },
  {
    id: 'reuse-detection',
    file: base + 'domain/patient-session-rules.ts',
    from: 'if (v.token.rotatedAt) return "REUSED";',
    to: '',
  },
  {
    // The line that ends the presented token's own session is redundant (the loop over every unrevoked session already ended it), so removing
    // it changes nothing and can never be caught. The protection that matters is the loop: reuse ends ALL of the patient's sessions.
    id: 'reuse-revokes-all-sessions',
    file: base + 'commands/refresh-patient-session.ts',
    from: 'for (const sessionId of await unrevokedSessionIds(tx, row.patientId)) await endPatientSession(tx, ctx, { sessionId, patientId: row.patientId, reason: "REFRESH_REUSE", now });',
    to: '',
  },
  {
    id: 'refresh-row-lock',
    file: base + 'repository/patient-auth-repository.ts',
    from: 'WHERE t."tokenHash" = $1::bytea FOR UPDATE OF t, s`',
    to: 'WHERE t."tokenHash" = $1::bytea`',
  },
  {
    id: 'session-max-cap',
    file: base + 'domain/patient-session-rules.ts',
    from: 'Math.min(policy.refreshTokenValidSeconds, left)',
    to: 'policy.refreshTokenValidSeconds',
  },
  {
    id: 'session-revoked-check',
    file: base + 'commands/get-current-patient.ts',
    from: 'if (!session || !sessionIsLive(session, now)) return FAILED;',
    to: 'if (!session) return FAILED;',
  },
  {
    id: 'patient-active-check',
    file: base + 'commands/get-current-patient.ts',
    from: 'if (!patient || !canAuthenticate(',
    to: 'if (false && !canAuthenticate(',
  },
  {
    id: 'logout-revokes',
    file: base + 'commands/logout-patient.ts',
    from: 'const ended = await endPatientSession(tx, ctx, { sessionId, patientId, reason: "LOGOUT", now });',
    to: 'const ended = true;',
  },
  {
    id: 'otp-invalidate',
    file: base + 'commands/verify-patient-login-otp.ts',
    from: 'await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);',
    to: '',
  },
  {
    id: 'otp-purpose-hash',
    file: base + 'domain/patient-otp-rules.ts',
    from: 'patient-otp:v1:${otpId}:${purpose}:${code}',
    to: 'patient-otp:v1:${otpId}:${code}',
  },
  {
    id: 'otp-login-purpose',
    file: base + 'commands/verify-patient-login-otp.ts',
    from: 'lockNewestOtp(tx, patient.patientId, "LOGIN")',
    to: 'lockNewestOtp(tx, patient.patientId, "FORGOT_PASSWORD")',
  },
  {
    id: 'forgot-phone-match',
    file: base + 'commands/forgot-patient-password.ts',
    from: 'if (!sameHash(patient.phoneLookupHash, patientPhoneLookupHash(deps.keys, phone))) return deny("PHONE_MISMATCH", patient.patientId);',
    to: '',
  },
  // Not mutated: `forgot-send-to-file` (sending to the typed phone instead of the phone on file) is an EQUIVALENT mutant. The code is only reached after the typed
  // phone's keyed hash equals the stored one, so both normalise to the same +923... number and no test can tell them apart. The code keeps the stored number on purpose.
  {
    id: 'forgot-eligibility',
    file: base + 'commands/forgot-patient-password.ts',
    from: 'if (!canAuthenticate(patient.portalStatus, await patientHasCredential(tx, patient.patientId))) return deny(',
    to: 'if (false) return deny(',
  },
  {
    id: 'forgot-verify-purpose',
    file: base + 'commands/verify-forgot-password-otp.ts',
    from: 'lockNewestOtp(tx, patient.patientId, "FORGOT_PASSWORD")',
    to: 'lockNewestOtp(tx, patient.patientId, "LOGIN")',
  },
  {
    id: 'forgot-verify-invalidate',
    file: base + 'commands/verify-forgot-password-otp.ts',
    from: 'await recordWrongOtp(tx, otp.otpId, outcome.attempts, outcome.invalidate);',
    to: '',
  },
  {
    id: 'reset-token-purpose',
    file: base + 'commands/reset-patient-password.ts',
    from: 'checkAuthToken(row, "RESET_PASSWORD", now)',
    to: 'checkAuthToken(row, "SETUP_PASSWORD", now)',
  },
  {
    // Spending the token is done twice (markAuthTokenUsed, then supersedeAuthTokens, which also spends it), so removing one line alone changes
    // nothing. Removing both leaves the token reusable: that is the protection to test.
    id: 'reset-token-single-use',
    file: base + 'commands/reset-patient-password.ts',
    from: 'await markAuthTokenUsed(tx, row.tokenId, now);\n    await supersedeAuthTokens(tx, patient.patientId, "RESET_PASSWORD", now);',
    to: '',
  },
  {
    id: 'reset-token-row-lock',
    file: base + 'repository/patient-auth-repository.ts',
    from: 'FROM "PatientAuthToken" WHERE "tokenHash" = $1::bytea FOR UPDATE`',
    to: 'FROM "PatientAuthToken" WHERE "tokenHash" = $1::bytea`',
  },
  {
    id: 'reset-revokes-sessions',
    file: base + 'commands/reset-patient-password.ts',
    from: 'if (await endPatientSession(tx, ctx, { sessionId, patientId: patient.patientId, reason: PASSWORD_RESET_REASON, now })) endedSessions++;',
    to: '',
  },
  {
    id: 'reset-clears-lock',
    file: base + 'repository/patient-auth-repository.ts',
    from: '"failedAttemptCount" = 0, "lockedUntil" = NULL, "updatedAt" = now()\n      WHERE "patientCredentialId" = $1::uuid`,\n    c.credentialId, c.passwordHash',
    to: '"updatedAt" = now()\n      WHERE "patientCredentialId" = $1::uuid`,\n    c.credentialId, c.passwordHash',
  },
  {
    id: 'reset-eligibility',
    file: base + 'commands/reset-patient-password.ts',
    from: '!canAuthenticate(patient.portalStatus, true)',
    to: 'false',
  },
  {
    id: 'reset-writes-hash',
    file: base + 'repository/patient-auth-repository.ts',
    from: 'SET "passwordHash" = $2, "hashAlgorithm" = $3, "passwordChangedAt"',
    to: 'SET "hashAlgorithm" = $3, "passwordChangedAt"',
  },
  {
    id: 'throttle-before-counter',
    file: base + 'commands/login-patient-with-password.ts',
    from: '[`pa:login:cnic:${hashHex}`, l.loginPerCnic, l.windowSeconds],',
    to: '',
  },
  // ---- PA-6 HTTP layer (tests/pa-api.test.ts without a database, tests/pa-e2e.test.ts through the real commands)
  {
    id: 'api-refresh-from-body',
    file: api + 'handlers.ts',
    from: "const token = readCookie(c.req, refreshCookieName(deps.secureCookies));\n      const r = await cmd.refreshPatientSession(",
    to: "const token = readCookie(c.req, refreshCookieName(deps.secureCookies)) ?? (c.body.refreshToken as string | undefined);\n      const r = await cmd.refreshPatientSession(",
    tests: ['tests/pa-api.test.ts', 'tests/pa-e2e.test.ts'],
  },
  {
    id: 'api-cookie-not-httponly',
    file: api + 'http.ts',
    from: '`Path=${REFRESH_COOKIE_PATH}`, "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`',
    to: '`Path=${REFRESH_COOKIE_PATH}`, "SameSite=Strict", `Max-Age=${maxAge}`',
    tests: ['tests/pa-api.test.ts', 'tests/pa-e2e.test.ts'],
  },
  {
    id: 'api-origin-check',
    file: api + 'handlers.ts',
    from: "if (origin.kind === 'denied') {\n        log({ correlationId, route: name, event: 'origin_denied' });",
    to: "if (false) {\n        log({ correlationId, route: name, event: 'origin_denied' });",
    tests: ['tests/pa-api.test.ts', 'tests/pa-e2e.test.ts'],
  },
  {
    id: 'api-debug-log-of-error',
    file: api + 'handlers.ts',
    from: "      } catch (e) {\n        log({",
    to: "      } catch (e) {\n        console.error('DBG', e);\n        log({",
    tests: ['tests/pa-e2e.test.ts'],
  },
  {
    id: 'api-dead-refresh-keeps-cookie',
    file: api + 'handlers.ts',
    from: "if (r.code !== 'RATE_LIMITED')",
    to: 'if (false)',
    tests: ['tests/pa-api.test.ts'],
  },
  // ---- PA-8 abandoned-registration cleanup (tests/pa-cleanup.test.ts)
  {
    id: 'cleanup-any-portal-status',
    file: m03 + 'repository/patient-repository.ts',
    from: `WHERE "portalStatus" = 'PENDING' AND "recordStatus" = 'ACTIVE' AND "createdAt" < $1::timestamptz`,
    to: `WHERE "recordStatus" = 'ACTIVE' AND "createdAt" < $1::timestamptz`,
    tests: ['tests/pa-cleanup.test.ts'],
  },
  {
    id: 'cleanup-delete-guard',
    file: m03 + 'repository/patient-repository.ts',
    from: `DELETE FROM "Patient" WHERE "patientId" = ANY($1::uuid[]) AND "portalStatus" = 'PENDING'`,
    to: `DELETE FROM "Patient" WHERE "patientId" = ANY($1::uuid[])`,
    tests: ['tests/pa-cleanup.test.ts'],
  },
  {
    id: 'cleanup-credential-guard',
    file: base + 'commands/remove-abandoned-registrations.ts',
    from: 'const safe = await patientsWithoutCredentialOrSession(tx, locked);',
    to: 'const safe = locked;',
    tests: ['tests/pa-cleanup.test.ts'],
  },
  {
    id: 'cleanup-retention-floor',
    file: base + 'commands/remove-abandoned-registrations.ts',
    from: 'seconds < MIN_PENDING_RETENTION_SECONDS) return',
    to: 'seconds < 0) return',
    tests: ['tests/pa-cleanup.test.ts'],
  },
  {
    id: 'cleanup-cutoff-direction',
    file: base + 'commands/remove-abandoned-registrations.ts',
    from: 'now.getTime() - seconds * 1000',
    to: 'now.getTime() + seconds * 1000',
    tests: ['tests/pa-cleanup.test.ts'],
  },
  {
    id: 'cleanup-audit-counts-only',
    file: base + 'commands/remove-abandoned-registrations.ts',
    from: 'changeSummary: { removed, retentionSeconds: seconds }',
    to: 'changeSummary: { removed, retentionSeconds: seconds, patientIds: locked }',
    tests: ['tests/pa-cleanup.test.ts'],
  },
];
const only = process.argv.slice(2);
const todo = only.length
  ? MUTATIONS.filter((m) => only.includes(m.id))
  : MUTATIONS;
const TESTS = [
  'tests/pa-login.test.ts',
  'tests/pa-recovery.test.ts',
  'tests/pa-session-rules.test.ts',
  'tests/pa-tokens-passwords.test.ts',
  'tests/pa-otp-rules.test.ts',
];
// A mutation may name the tests that should catch it (faster); the default is every PA suite above.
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
    continue;
  }
  const src = readFileSync(m.file, 'utf8');
  if (!src.includes(m.from)) {
    results.push([m.id, 'PATTERN NOT FOUND (update the script)']);
    continue;
  }
  originals.set(m.file, src);
  writeFileSync(m.file, src.replace(m.from, m.to));
  const r = runVitest(m.tests ?? TESTS);
  restore();
  results.push([
    m.id,
    r.status === 0 ? 'SURVIVED  <-- no test failed, add one' : 'caught',
  ]);
  console.log(`${m.id.padEnd(26)} ${results[results.length - 1][1]}`);
}
const bad = results.filter(([, s]) => s !== 'caught');
console.log(
  `\n${results.length - bad.length}/${results.length} mutations caught`,
);
process.exit(bad.length ? 1 : 0);
