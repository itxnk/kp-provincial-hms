// C-5 (D-78, closes G-10): requestPatientPhoneChange and verifyPatientPhoneChange, run against a small IN-MEMORY stand-in for the database (no Postgres needed).
// The stand-in answers exactly the SQL these commands send, so the real command code, the real OTP rules and the real M03 write all execute; a transaction
// that throws is rolled back to a snapshot. The same rules against real Postgres (row locks, CHECKs, parallel use) are in c5-phone-change.test.ts.
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEV_PATIENT_AUTH_POLICY, createSimulatedPatientNoticeSender, createSimulatedPatientOtpSender, hashOtp, requestPatientPhoneChange, verifyPatientPhoneChange,
  type PatientNoticeSender, type PatientOtpSender,
} from "../src/modules/identity-access";
import { DEV_PATIENT_PROTECTION_KEYS, decryptPatientField, patientPhoneLookupHash, protectPatientPhone } from "../src/modules/patient-identity";
import type { SqlDb, TxRunner } from "../src/shared/sql";

const KEYS = DEV_PATIENT_PROTECTION_KEYS;
const POLICY = { ...DEV_PATIENT_AUTH_POLICY };
const P1 = "11111111-1111-4111-8111-111111111111";
const OLD = "+923001234567";
const NEW = "+923451112223";
const CNIC_ENC = protectPatientPhone(KEYS, "+923000000000").phoneEncrypted; // any decryptable blob: the commands never read the CNIC here

interface Otp { otpId: string; patientId: string; phoneEncrypted: Buffer; phoneLookupHash: Buffer; otpHash: Buffer; purpose: string; attempts: number; expiresAt: Date; isUsed: boolean; createdAt: Date; verifiedAt: Date | null }
interface State {
  patient: { portalStatus: string; phoneEncrypted: Buffer; phoneLookupHash: Buffer; address: string };
  otps: Otp[];
  sessions: Array<{ id: string; revoked: string | null }>;
  audits: Array<{ actionCode: string; outcome: string; reasonCode: string | null; resourceId: string | null; changeSummary: string | null; actorPatientId: string | null; ip: string | null; ua: string | null }>;
  outbox: Array<{ eventType: string; payload: string }>;
}
let st: State;
let clock: Date;

const freshState = (): State => ({
  patient: { portalStatus: "ACTIVE", ...protectPatientPhone(KEYS, OLD), address: "House 1" },
  otps: [],
  sessions: [{ id: "s-current", revoked: null }, { id: "s-other-1", revoked: null }, { id: "s-other-2", revoked: null }],
  audits: [],
  outbox: [],
});
const clone = (s: State): State => ({ patient: { ...s.patient }, otps: s.otps.map((o) => ({ ...o })), sessions: s.sessions.map((x) => ({ ...x })), audits: s.audits.map((a) => ({ ...a })), outbox: s.outbox.map((o) => ({ ...o })) });

const sql: SqlDb = {
  $executeRawUnsafe: async (q: string, ...v: unknown[]) => {
    if (q.includes('INSERT INTO "PatientOtpVerification"')) {
      st.otps.push({ otpId: v[0] as string, patientId: v[1] as string, phoneEncrypted: v[2] as Buffer, phoneLookupHash: v[3] as Buffer, otpHash: v[4] as Buffer, purpose: v[5] as string, attempts: 0, expiresAt: new Date(v[6] as string), isUsed: false, createdAt: new Date(v[7] as string), verifiedAt: null });
      return 1;
    }
    if (q.includes('UPDATE "PatientOtpVerification" SET "isUsed" = true WHERE "patientId"')) {
      let n = 0;
      for (const o of st.otps) if (o.patientId === v[0] && o.purpose === v[1] && !o.isUsed) { o.isUsed = true; n++; }
      return n;
    }
    if (q.includes('SET "attempts" = $2')) {
      const o = st.otps.find((x) => x.otpId === v[0])!;
      o.attempts = v[1] as number; o.isUsed = o.isUsed || (v[2] as boolean);
      return 1;
    }
    if (q.includes('"verifiedAt" = $2')) {
      const o = st.otps.find((x) => x.otpId === v[0])!;
      o.isUsed = true; o.verifiedAt = new Date(v[1] as string);
      return 1;
    }
    if (q.includes('UPDATE "Patient" SET "phoneEncrypted" = COALESCE')) {
      if (v[1]) st.patient.phoneEncrypted = v[1] as Buffer;
      if (v[2]) st.patient.phoneLookupHash = v[2] as Buffer;
      return 1;
    }
    if (q.includes('UPDATE "PatientSession" SET "revokedAt"')) {
      const s = st.sessions.find((x) => x.id === v[0])!;
      if (s.revoked) return 0;
      s.revoked = v[2] as string;
      return 1;
    }
    if (q.includes('INSERT INTO "AuditEvent"')) {
      st.audits.push({ actionCode: v[6] as string, outcome: v[9] as string, reasonCode: (v[10] as string | null) ?? null, resourceId: (v[8] as string | null) ?? null, changeSummary: (v[12] as string | null) ?? null, actorPatientId: (v[14] as string | null) ?? null, ip: (v[15] as string | null) ?? null, ua: (v[16] as string | null) ?? null });
      return 1;
    }
    if (q.includes('INSERT INTO "OutboxEvent"')) {
      st.outbox.push({ eventType: v[5] as string, payload: v[7] as string });
      return 1;
    }
    throw new Error(`unexpected write: ${q.slice(0, 80)}`);
  },
  $queryRawUnsafe: (async (q: string, ...v: unknown[]) => {
    if (q.includes('FROM "Patient" p JOIN "PatientIdentity" i') && q.includes('"fullName"')) {
      return [{ patientId: P1, fullName: "Synthetic", dateOfBirth: null, genderCode: null, phoneEncrypted: st.patient.phoneEncrypted, addressEncrypted: null, identityNumberEncrypted: CNIC_ENC }];
    }
    if (q.includes('FROM "Patient" p JOIN "PatientIdentity" i')) {
      return [{ patientId: P1, portalStatus: st.patient.portalStatus, phoneEncrypted: st.patient.phoneEncrypted, phoneLookupHash: st.patient.phoneLookupHash, identityNumberEncrypted: CNIC_ENC, createdAt: new Date() }];
    }
    if (q.includes('SELECT 1 AS locked FROM "Patient"')) return [{ locked: 1 }];
    if (q.includes('SELECT "createdAt" FROM "PatientOtpVerification" WHERE "phoneLookupHash"')) {
      return st.otps.filter((o) => (o.phoneLookupHash as Buffer).equals(v[0] as Buffer) && o.createdAt > new Date(v[1] as string)).map((o) => ({ createdAt: o.createdAt }));
    }
    if (q.includes('ORDER BY "createdAt" DESC')) {
      const o = st.otps.filter((x) => x.patientId === v[0] && x.purpose === v[1]).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      return o ? [{ otpId: o.otpId, purpose: o.purpose, otpHash: o.otpHash, attempts: o.attempts, expiresAt: o.expiresAt, isUsed: o.isUsed }] : [];
    }
    if (q.includes('SELECT "phoneEncrypted" FROM "PatientOtpVerification"')) {
      const o = st.otps.find((x) => x.otpId === v[0]);
      return o ? [{ phoneEncrypted: o.phoneEncrypted }] : [];
    }
    if (q.includes('FROM "PatientSession" WHERE "patientId"')) return st.sessions.filter((s) => !s.revoked).map((s) => ({ sessionId: s.id }));
    throw new Error(`unexpected read: ${q.slice(0, 80)}`);
  }) as SqlDb["$queryRawUnsafe"],
};
const db: TxRunner = {
  async transaction(fn) {
    const snapshot = clone(st);
    try {
      return await fn(sql);
    } catch (e) {
      st = snapshot;
      throw e;
    }
  },
};

const otpSender = createSimulatedPatientOtpSender(() => {});
const noticeSender = createSimulatedPatientNoticeSender(() => {});
const notified: Array<{ patientId: string; templateCode: string; payload: unknown; idempotencyKey: string }> = [];
const base = () => ({ db, keys: KEYS, policy: POLICY, now: () => clock });
const reqDeps = (sender: PatientOtpSender = otpSender) => ({ ...base(), sender });
const verDeps = (over: { noticeSender?: PatientNoticeSender; notify?: never } = {}) => ({ ...base(), noticeSender: over.noticeSender ?? noticeSender, notify: over.notify ?? (async (_tx: SqlDb, _ctx: unknown, n: { patientId: string; templateCode: string; payload: Record<string, never>; idempotencyKey: string }) => { notified.push(n); }) });
const request = (phone: unknown = "03451112223", d = reqDeps()) => requestPatientPhoneChange(d, { patientId: P1, phone, correlationId: "c0000000-0000-4000-8000-000000000001", ipAddress: "203.0.113.9", userAgent: "UA/1" });
const verify = (code: unknown, d = verDeps()) => verifyPatientPhoneChange(d as never, { patientId: P1, patientSessionId: "s-current", code, correlationId: "c0000000-0000-4000-8000-000000000002", ipAddress: "203.0.113.9", userAgent: "UA/1" });
const lastCode = () => otpSender.messages[otpSender.messages.length - 1]!.code;
const phoneOnFile = () => decryptPatientField(KEYS, st.patient.phoneEncrypted);
const advance = (s: number) => { clock = new Date(clock.getTime() + s * 1000); };

beforeEach(() => {
  st = freshState();
  clock = new Date("2026-11-19T10:00:00Z");
  otpSender.messages.length = 0;
  noticeSender.notices.length = 0;
  notified.length = 0;
});

describe("requestPatientPhoneChange", () => {
  it("sends the code ONLY to the new number, keeps the old number, and answers with the server's two timers", async () => {
    const r = await request();
    expect(r).toEqual({ ok: true, validSeconds: POLICY.otpValidSeconds, cooldownSeconds: POLICY.otpResendCooldownSeconds });
    expect(otpSender.messages).toHaveLength(1);
    expect(otpSender.messages[0]).toMatchObject({ phone: NEW, purpose: "PHONE_CHANGE" });
    expect(phoneOnFile()).toBe(OLD);
    // the pending number is held server-side, on the code row
    expect(st.otps).toHaveLength(1);
    expect(decryptPatientField(KEYS, st.otps[0]!.phoneEncrypted)).toBe(NEW);
    expect(st.otps[0]!.phoneLookupHash.equals(patientPhoneLookupHash(KEYS, NEW))).toBe(true);
  });
  it("accepts the usual typed forms of a Pakistani mobile and refuses anything else with INVALID_PHONE (nothing sent)", async () => {
    for (const bad of ["", "abc", "0300123", "+9230012345678", null, 3451112223, "02101234567"]) expect(await request(bad)).toEqual({ ok: false, code: "INVALID_PHONE" });
    expect(otpSender.messages).toHaveLength(0);
    expect(st.otps).toHaveLength(0);
    expect((await request("0345 111 2223")).ok).toBe(true); // spaces and dashes are tolerated by the shared phone rule
    expect(otpSender.messages[0]!.phone).toBe(NEW);
  });
  it("refuses the number already on the account (any typed form), sends nothing, audits DENIED SAME_PHONE", async () => {
    for (const same of ["03001234567", "+923001234567", "0300-1234567", "923001234567"]) expect(await request(same)).toEqual({ ok: false, code: "SAME_PHONE" });
    expect(otpSender.messages).toHaveLength(0);
    expect(st.audits.filter((a) => a.reasonCode === "SAME_PHONE")).toHaveLength(4);
  });
  it("the 60 s cooldown: an immediate second request is RATE_LIMITED with the wait; after it, a resend works and the older code can no longer be used", async () => {
    expect((await request()).ok).toBe(true);
    const first = lastCode();
    const wait = await request();
    expect(wait).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect((wait as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
    expect(otpSender.messages).toHaveLength(1);
    advance(POLICY.otpResendCooldownSeconds + 1);
    expect((await request()).ok).toBe(true);
    expect(otpSender.messages).toHaveLength(2);
    expect(st.otps.filter((o) => !o.isUsed)).toHaveLength(1); // the replaced one is spent
    if (first !== lastCode()) expect(await verify(first)).toEqual({ ok: false, code: "INVALID_CODE" });
    expect(phoneOnFile()).toBe(OLD);
  });
  it("at most otpMaxSendsPerHour codes to one number in an hour, then RATE_LIMITED", async () => {
    for (let i = 0; i < POLICY.otpMaxSendsPerHour; i++) { expect((await request()).ok).toBe(true); advance(POLICY.otpResendCooldownSeconds + 1); }
    expect(await request()).toMatchObject({ ok: false, code: "RATE_LIMITED" });
  });
  it("a patient who is not ACTIVE gets NOT_AVAILABLE and no code", async () => {
    st.patient.portalStatus = "DISABLED";
    expect(await request()).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect(otpSender.messages).toHaveLength(0);
  });
  it("a failed send is OTP_SEND_FAILED, is audited as a failure, and the account number does not change", async () => {
    const r = await request("03451112223", reqDeps({ send: async () => { throw new Error("gateway down for +923451112223"); } }));
    expect(r).toEqual({ ok: false, code: "OTP_SEND_FAILED" });
    expect(st.audits.some((a) => a.actionCode === "patient.otp.delivery" && a.outcome === "FAILURE")).toBe(true);
    expect(phoneOnFile()).toBe(OLD);
  });
  it("audit: patient id, IP and user agent recorded; no number and no code anywhere in audit or outbox", async () => {
    await request();
    const a = st.audits.find((x) => x.actionCode === "patient.phone.change.request")!;
    expect(a).toMatchObject({ outcome: "SUCCESS", resourceId: P1, actorPatientId: P1, ip: "203.0.113.9", ua: "UA/1" });
    const dump = JSON.stringify([st.audits, st.outbox]);
    expect(dump).not.toMatch(/3451112223|3001234567|\b\d{6}\b/);
    expect(dump).not.toContain(lastCode());
  });
});

describe("verifyPatientPhoneChange", () => {
  it("the right code changes the number, spends the code, ends every OTHER session, keeps this one, writes the notice and the audit", async () => {
    await request();
    const r = await verify(lastCode());
    expect(r).toEqual({ ok: true, otherSessionsEnded: 2 });
    expect(phoneOnFile()).toBe(NEW);
    expect(st.patient.phoneLookupHash.equals(patientPhoneLookupHash(KEYS, NEW))).toBe(true); // login and recovery now go to the new number
    expect(st.otps[0]).toMatchObject({ isUsed: true });
    expect(st.otps[0]!.verifiedAt).toEqual(clock);
    expect(st.sessions.map((s) => [s.id, s.revoked])).toEqual([["s-current", null], ["s-other-1", "PHONE_CHANGED"], ["s-other-2", "PHONE_CHANGED"]]);
    expect(notified).toEqual([expect.objectContaining({ patientId: P1, templateCode: "PHONE_NUMBER_CHANGED", payload: {} })]);
    expect(st.audits.map((a) => a.actionCode)).toEqual(expect.arrayContaining(["patient.phone.change.request", "patient.phone.change", "patient.phone.change.verify", "patient.session.revoke"]));
    expect(st.audits.find((a) => a.actionCode === "patient.phone.change")).toMatchObject({ outcome: "SUCCESS", actorPatientId: P1, ip: "203.0.113.9", ua: "UA/1", changeSummary: JSON.stringify({ changedFields: ["phone"] }) });
    expect(st.outbox.filter((o) => o.eventType === "patient.contact.updated")).toEqual([{ eventType: "patient.contact.updated", payload: JSON.stringify({ patientId: P1, changedFields: ["phone"] }) }]);
  });
  it("a notice goes to the OLD number (new one masked), after the change; the new number is not the destination", async () => {
    await request();
    await verify(lastCode());
    expect(noticeSender.notices).toHaveLength(1);
    expect(noticeSender.notices[0]).toMatchObject({ kind: "PHONE_CHANGED", phone: OLD, newPhoneMasked: "+9234*****23" });
    expect(JSON.stringify(noticeSender.notices[0])).not.toContain(NEW);
  });
  it("no phone number (old or new), code or session id appears in any audit or outbox row", async () => {
    await request();
    const code = lastCode();
    await verify(code);
    const dump = JSON.stringify([st.audits, st.outbox]);
    expect(dump).not.toMatch(/3451112223|3001234567/);
    expect(dump).not.toContain(code);
  });
  it("a wrong code is INVALID_CODE and counted; the third wrong try spends the code; the right code then no longer works", async () => {
    await request();
    const good = lastCode();
    const wrong = good === "000000" ? "111111" : "000000";
    expect(await verify(wrong)).toEqual({ ok: false, code: "INVALID_CODE" });
    expect(st.otps[0]!.attempts).toBe(1);
    expect(await verify(wrong)).toEqual({ ok: false, code: "INVALID_CODE" });
    expect(await verify(wrong)).toEqual({ ok: false, code: "INVALID_CODE" });
    expect(st.otps[0]).toMatchObject({ attempts: POLICY.otpMaxAttempts, isUsed: true });
    expect(await verify(good)).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
    expect(phoneOnFile()).toBe(OLD);
    expect(st.sessions.every((s) => s.revoked === null)).toBe(true);
    expect(st.audits.filter((a) => a.reasonCode === "OTP_INVALIDATED")).toHaveLength(1);
  });
  it("an expired code is CODE_UNAVAILABLE and nothing changes", async () => {
    await request();
    advance(POLICY.otpValidSeconds);
    expect(await verify(lastCode())).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
    expect(phoneOnFile()).toBe(OLD);
  });
  it("a used code cannot be replayed; nothing pending, or only a code of another purpose, is CODE_UNAVAILABLE", async () => {
    expect(await verify("123456")).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
    st.otps.push({ ...{ otpId: "9".repeat(8) + "-0000-4000-8000-000000000000", patientId: P1, phoneEncrypted: protectPatientPhone(KEYS, NEW).phoneEncrypted, phoneLookupHash: patientPhoneLookupHash(KEYS, NEW), purpose: "LOGIN", attempts: 0, expiresAt: new Date(clock.getTime() + 60_000), isUsed: false, createdAt: clock, verifiedAt: null }, otpHash: hashOtp(KEYS, "9".repeat(8) + "-0000-4000-8000-000000000000", "LOGIN", "123456") });
    expect(await verify("123456")).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
    expect(phoneOnFile()).toBe(OLD);
    st.otps.length = 0;
    advance(120);
    await request();
    const code = lastCode();
    expect((await verify(code)).ok).toBe(true);
    expect(await verify(code)).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
  });
  it("a code that is not six digits is INVALID_CODE and does not touch the stored attempts", async () => {
    await request();
    for (const bad of ["12345", "1234567", "12345a", "", null, 123456, undefined]) expect(await verify(bad)).toEqual({ ok: false, code: "INVALID_CODE" });
    expect(st.otps[0]!.attempts).toBe(0);
  });
  it("the change applies the number held on the server (what request stored), whatever a later request typed: only the newest code counts", async () => {
    await request("03451112223");
    advance(POLICY.otpResendCooldownSeconds + 1);
    await request("03009998887"); // a different number replaces the pending one
    const code = lastCode();
    expect((await verify(code)).ok).toBe(true);
    expect(phoneOnFile()).toBe("+923009998887");
  });
  it("a notice that cannot be written rolls the WHOLE change back: number, code and sessions are untouched", async () => {
    await request();
    const code = lastCode();
    await expect(verify(code, verDeps({ notify: (async () => { throw new Error("notice refused"); }) as never }))).rejects.toThrow("notice refused");
    expect(phoneOnFile()).toBe(OLD);
    expect(st.otps[0]).toMatchObject({ isUsed: false, attempts: 0 });
    expect(st.sessions.every((s) => s.revoked === null)).toBe(true);
    expect((await verify(code)).ok).toBe(true); // the patient can simply try again
  });
  it("a failed notice SMS never undoes the change; it is logged and audited as a failure", async () => {
    await request();
    const r = await verify(lastCode(), verDeps({ noticeSender: { send: async () => { throw new Error("sms down"); } } }));
    expect(r.ok).toBe(true);
    expect(phoneOnFile()).toBe(NEW);
    expect(st.audits.some((a) => a.actionCode === "patient.notice.delivery" && a.outcome === "FAILURE" && a.reasonCode === "DELIVERY_FAILED")).toBe(true);
  });
  it("a patient who is not ACTIVE any more gets NOT_AVAILABLE and the number stays", async () => {
    await request();
    st.patient.portalStatus = "DISABLED";
    expect(await verify(lastCode())).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect(phoneOnFile()).toBe(OLD);
  });
});
