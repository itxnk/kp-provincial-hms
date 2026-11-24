// C-4 (D-77): the pure rules of hospital-assisted recovery. No database.
import { describe, expect, it } from 'vitest';
import {
  ASSISTED_RECOVERY_REASONS,
  DEV_PATIENT_AUTH_POLICY,
  evaluateRecoveryAttempt,
  generateRecoveryCode,
  hashRecoveryCode,
  isAssistedRecoveryReason,
  isRecoveryCodeShape,
  loadPatientAuthPolicy,
} from '../src/modules/identity-access';
import { DEV_PATIENT_PROTECTION_KEYS } from '../src/modules/patient-identity';

const K = DEV_PATIENT_PROTECTION_KEYS;
const P = DEV_PATIENT_AUTH_POLICY;
const NOW = new Date('2026-11-18T10:00:00Z');
const row = (over: Record<string, unknown> = {}) => ({
  codeHash: hashRecoveryCode(K, 'r-1', '12345678'),
  attempts: 0,
  expiresAt: new Date(NOW.getTime() + 60_000),
  usedAt: null,
  invalidatedAt: null,
  ...over,
});

describe('code and hash', () => {
  it('shape is exactly 8 digits', () => {
    for (const v of ['12345678', '00000000']) expect(isRecoveryCodeShape(v)).toBe(true);
    for (const v of ['1234567', '123456789', '1234567a', ' 2345678', 12345678, null, undefined]) expect(isRecoveryCodeShape(v)).toBe(false);
  });
  it('generated codes always have the shape', () => {
    for (let i = 0; i < 200; i++) expect(isRecoveryCodeShape(generateRecoveryCode())).toBe(true);
  });
  it('the hash is 32 bytes and bound to the row and the code', () => {
    const h = hashRecoveryCode(K, 'r-1', '12345678');
    expect(h.length).toBe(32);
    expect(h.equals(hashRecoveryCode(K, 'r-1', '12345678'))).toBe(true);
    expect(h.equals(hashRecoveryCode(K, 'r-2', '12345678'))).toBe(false);
    expect(h.equals(hashRecoveryCode(K, 'r-1', '12345679'))).toBe(false);
  });
  it('the reason list is closed', () => {
    for (const r of ASSISTED_RECOVERY_REASONS) expect(isAssistedRecoveryReason(r)).toBe(true);
    for (const r of ['phone_lost', '', null, 'ANYTHING']) expect(isAssistedRecoveryReason(r)).toBe(false);
  });
});

describe('evaluateRecoveryAttempt', () => {
  const right = hashRecoveryCode(K, 'r-1', '12345678');
  const bad = hashRecoveryCode(K, 'r-1', '87654321');
  it('accepts the right code', () => expect(evaluateRecoveryAttempt(row(), right, NOW, P)).toEqual({ result: 'OK' }));
  it('refuses a used, closed or expired code before looking at the hash', () => {
    expect(evaluateRecoveryAttempt(row({ usedAt: NOW }), right, NOW, P)).toEqual({ result: 'USED' });
    expect(evaluateRecoveryAttempt(row({ invalidatedAt: NOW }), right, NOW, P)).toEqual({ result: 'INVALIDATED' });
    expect(evaluateRecoveryAttempt(row({ expiresAt: NOW }), right, NOW, P)).toEqual({ result: 'EXPIRED' });
    expect(evaluateRecoveryAttempt(row({ expiresAt: new Date(NOW.getTime() - 1) }), right, NOW, P)).toEqual({ result: 'EXPIRED' });
  });
  it('refuses once the attempt budget is spent, even for the right code', () => {
    expect(evaluateRecoveryAttempt(row({ attempts: P.otpMaxAttempts }), right, NOW, P)).toEqual({ result: 'TOO_MANY_ATTEMPTS' });
  });
  it('counts a wrong try and closes the code on the last allowed one', () => {
    expect(evaluateRecoveryAttempt(row(), bad, NOW, P)).toEqual({ result: 'WRONG', attempts: 1, invalidate: false });
    expect(evaluateRecoveryAttempt(row({ attempts: P.otpMaxAttempts - 1 }), bad, NOW, P)).toEqual({ result: 'WRONG', attempts: P.otpMaxAttempts, invalidate: true });
  });
});

describe('policy', () => {
  it('has a validity default and an env override', () => {
    expect(DEV_PATIENT_AUTH_POLICY.assistedRecoveryValidSeconds).toBe(1800);
    expect(loadPatientAuthPolicy({ PATIENT_ASSISTED_RECOVERY_SECONDS: '900' }).assistedRecoveryValidSeconds).toBe(900);
    expect(() => loadPatientAuthPolicy({ PATIENT_ASSISTED_RECOVERY_SECONDS: '0' })).toThrow();
  });
});
