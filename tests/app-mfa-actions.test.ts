// C-8: the two server actions of the second sign-in step. Thin wrappers: the rules live in the M01 commands, which are faked here.
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const verifyStaffMfa = vi.fn();
const confirmStaffMfaEnrolment = vi.fn();
vi.mock("@/modules/identity-access", () => ({
  verifyStaffMfa: (...a: unknown[]) => verifyStaffMfa(...a),
  confirmStaffMfaEnrolment: (...a: unknown[]) => confirmStaffMfaEnrolment(...a),
}));

const readMfaChallenge = vi.fn();
const clearMfaChallenge = vi.fn(async () => {});
vi.mock("@/lib/mfa-challenge", () => ({ readMfaChallenge: () => readMfaChallenge(), clearMfaChallenge: () => clearMfaChallenge() }));

const startSession = vi.fn(async (..._a: unknown[]) => {});
vi.mock("@/lib/session", () => ({ startSession: (...a: unknown[]) => startSession(...a) }));

const DEPS = { deps: true };
vi.mock("@/lib/staff-auth", () => ({ getClientKey: async () => "client-1", getStaffMfaDeps: () => DEPS }));

import { confirmEnrolAction, verifyMfaAction } from "../src/app/login/mfa/actions";

const form = (code?: string) => {
  const fd = new FormData();
  if (code !== undefined) fd.set("code", code);
  return fd;
};
const ENDED = "NEXT_REDIRECT:/login?reason=ended";

beforeEach(() => {
  for (const m of [redirect, verifyStaffMfa, confirmStaffMfaEnrolment, readMfaChallenge, clearMfaChallenge, startSession]) m.mockClear();
  readMfaChallenge.mockResolvedValue("challenge-token");
});

describe("verifyMfaAction (every later sign-in)", () => {
  it("sends a person with no challenge cookie back to sign in, and checks nothing", async () => {
    readMfaChallenge.mockResolvedValue(undefined);
    await expect(verifyMfaAction({ error: null }, form("123456"))).rejects.toThrow(ENDED);
    expect(verifyStaffMfa).not.toHaveBeenCalled();
  });

  it("passes the token, the typed code and the client key to the command", async () => {
    verifyStaffMfa.mockResolvedValue({ ok: false, code: "INVALID_CODE" });
    await verifyMfaAction({ error: null }, form("123456"));
    expect(verifyStaffMfa).toHaveBeenCalledWith(DEPS, expect.objectContaining({ challengeToken: "challenge-token", code: "123456", clientKey: "client-1", correlationId: expect.any(String) }));
  });

  it("treats a missing code field as an empty code", async () => {
    verifyStaffMfa.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    await verifyMfaAction({ error: null }, form());
    expect(verifyStaffMfa).toHaveBeenCalledWith(DEPS, expect.objectContaining({ code: "" }));
  });

  it("on success starts the session, clears the challenge and goes home", async () => {
    verifyStaffMfa.mockResolvedValue({ ok: true, userId: "u-1", sessionVersion: 4 });
    await expect(verifyMfaAction({ error: null }, form("123456"))).rejects.toThrow("NEXT_REDIRECT:/");
    expect(startSession).toHaveBeenCalledWith("u-1", 4);
    expect(clearMfaChallenge).toHaveBeenCalledTimes(1);
  });

  it("an expired or unknown challenge clears the cookie and ends the sign-in", async () => {
    verifyStaffMfa.mockResolvedValue({ ok: false, code: "CHALLENGE_INVALID" });
    await expect(verifyMfaAction({ error: null }, form("123456"))).rejects.toThrow(ENDED);
    expect(clearMfaChallenge).toHaveBeenCalledTimes(1);
    expect(startSession).not.toHaveBeenCalled();
  });

  it("badly formed input gets the format hint", async () => {
    verifyStaffMfa.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    const r = await verifyMfaAction({ error: null }, form("12"));
    expect(r.error).toContain("6-digit code");
    expect(startSession).not.toHaveBeenCalled();
  });

  it("every other refusal gets the SAME message, so it never says why", async () => {
    const messages = new Set<string | null>();
    for (const code of ["INVALID_CODE", "CODE_REUSED", "RATE_LIMITED", "ACCOUNT_BLOCKED"]) {
      verifyStaffMfa.mockResolvedValue({ ok: false, code });
      messages.add((await verifyMfaAction({ error: null }, form("123456"))).error);
    }
    expect(messages.size).toBe(1);
    expect([...messages][0]).toContain("contact your administrator");
    expect(startSession).not.toHaveBeenCalled();
    expect(clearMfaChallenge).not.toHaveBeenCalled();
  });
});

describe("confirmEnrolAction (first sign-in)", () => {
  const EMPTY = { error: null, backupCodes: null };

  it("sends a person with no challenge cookie back to sign in", async () => {
    readMfaChallenge.mockResolvedValue(undefined);
    await expect(confirmEnrolAction(EMPTY, form("123456"))).rejects.toThrow(ENDED);
    expect(confirmStaffMfaEnrolment).not.toHaveBeenCalled();
  });

  it("on success signs in and returns the backup codes once, without redirecting", async () => {
    confirmStaffMfaEnrolment.mockResolvedValue({ ok: true, userId: "u-2", sessionVersion: 1, backupCodes: ["AAAA-1111", "BBBB-2222"] });
    const r = await confirmEnrolAction(EMPTY, form("123456"));
    expect(r).toEqual({ error: null, backupCodes: ["AAAA-1111", "BBBB-2222"] });
    expect(confirmStaffMfaEnrolment).toHaveBeenCalledWith(DEPS, expect.objectContaining({ challengeToken: "challenge-token", code: "123456", clientKey: "client-1" }));
    expect(startSession).toHaveBeenCalledWith("u-2", 1);
    expect(clearMfaChallenge).toHaveBeenCalledTimes(1);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("an expired challenge clears the cookie and ends the sign-in", async () => {
    confirmStaffMfaEnrolment.mockResolvedValue({ ok: false, code: "CHALLENGE_INVALID" });
    await expect(confirmEnrolAction(EMPTY, form("123456"))).rejects.toThrow(ENDED);
    expect(clearMfaChallenge).toHaveBeenCalledTimes(1);
  });

  it("badly formed input gets the format hint and no backup codes", async () => {
    confirmStaffMfaEnrolment.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    const r = await confirmEnrolAction(EMPTY, form());
    expect(r.backupCodes).toBeNull();
    expect(r.error).toContain("6-digit code");
    expect(confirmStaffMfaEnrolment).toHaveBeenCalledWith(DEPS, expect.objectContaining({ code: "" }));
  });

  it("any other refusal gets the generic message and no session", async () => {
    confirmStaffMfaEnrolment.mockResolvedValue({ ok: false, code: "INVALID_CODE" });
    const r = await confirmEnrolAction(EMPTY, form("000000"));
    expect(r.backupCodes).toBeNull();
    expect(r.error).toContain("contact your administrator");
    expect(startSession).not.toHaveBeenCalled();
  });
});
