// Staff sign-in family of server actions: login, first-sign-in password, forgot/reset password, logout, change own password.
// Thin wrappers: the rules live in the M01 commands, which are faked here. The form parsers and error mapping are the real ones.
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const m = {
  authenticateStaff: vi.fn(),
  activateStaffAccount: vi.fn(),
  resetPassword: vi.fn(),
  requestPasswordReset: vi.fn(),
  logoutStaff: vi.fn(),
  changeStaffPassword: vi.fn(),
  loadInvitePolicy: vi.fn(() => ({ invite: true })),
  loadLoginPolicy: vi.fn(() => ({ login: true })),
  loadPasswordPolicy: vi.fn(() => ({ minLength: 12 })),
};
vi.mock("@/modules/identity-access", () => ({
  authenticateStaff: (...a: unknown[]) => m.authenticateStaff(...a),
  activateStaffAccount: (...a: unknown[]) => m.activateStaffAccount(...a),
  resetPassword: (...a: unknown[]) => m.resetPassword(...a),
  requestPasswordReset: (...a: unknown[]) => m.requestPasswordReset(...a),
  logoutStaff: (...a: unknown[]) => m.logoutStaff(...a),
  changeStaffPassword: (...a: unknown[]) => m.changeStaffPassword(...a),
  createArgon2Hasher: () => ({ hasher: true }),
  loadInvitePolicy: () => m.loadInvitePolicy(),
  loadLoginPolicy: () => m.loadLoginPolicy(),
  loadPasswordPolicy: () => m.loadPasswordPolicy(),
}));

const s = {
  startSession: vi.fn(async (..._a: unknown[]) => {}),
  clearSessionCookie: vi.fn(async () => {}),
  readSessionToken: vi.fn(async () => "tok"),
  requireUser: vi.fn(async () => ({ userId: "u-1" })),
  setMfaChallenge: vi.fn(async (..._a: unknown[]) => {}),
};
vi.mock("@/lib/session", () => ({
  sessionSecret: () => "secret",
  startSession: (...a: unknown[]) => s.startSession(...a),
  clearSessionCookie: () => s.clearSessionCookie(),
  readSessionToken: () => s.readSessionToken(),
  requireUser: () => s.requireUser(),
}));
vi.mock("@/lib/mfa-challenge", () => ({ setMfaChallenge: (...a: unknown[]) => s.setMfaChallenge(...a) }));
vi.mock("@/lib/staff-auth", () => ({
  getClientKey: async () => "client-1",
  getIdentityKeys: () => ({ keys: true }),
  getRateLimiter: () => ({ limiter: true }),
  getResetPolicy: () => ({ reset: true }),
  getResetCodeSender: () => ({ sender: true }),
}));
vi.mock("@/shared/db", () => ({ getTxRunner: () => ({ tx: true }) }));

import { changePasswordAction, loginAction } from "../src/app/login/actions";
import { forgotPasswordAction } from "../src/app/forgot-password/actions";
import { resetPasswordAction } from "../src/app/reset-password/actions";
import { logoutAction } from "../src/app/logout/actions";
import { changeMyPasswordAction } from "../src/app/(portal)/account/actions";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const CNIC = "1234512345671";
const go = (to: string) => `NEXT_REDIRECT:${to}`;

beforeEach(() => {
  vi.clearAllMocks();
  m.loadInvitePolicy.mockImplementation(() => ({ invite: true }));
  m.loadPasswordPolicy.mockImplementation(() => ({ minLength: 12 }));
  s.readSessionToken.mockResolvedValue("tok");
  s.requireUser.mockResolvedValue({ userId: "u-1" });
});

describe("loginAction", () => {
  const prev = { step: "signin" as const, error: null, cnic: "" };

  it("trims the CNIC, passes the typed password and the client key to the command", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "INVALID_CREDENTIALS" });
    await loginAction(prev, form({ cnic: ` ${CNIC} `, password: "pw" }));
    expect(m.authenticateStaff).toHaveBeenCalledWith(
      expect.objectContaining({ invitePolicy: { invite: true }, policy: { login: true } }),
      expect.objectContaining({ identifier: CNIC, password: "pw", clientKey: "client-1", correlationId: expect.any(String) }),
    );
  });

  it("starts the session and goes home on success", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: true, userId: "u-1", sessionVersion: 3 });
    await expect(loginAction(prev, form({ cnic: CNIC, password: "pw" }))).rejects.toThrow(go("/"));
    expect(s.startSession).toHaveBeenCalledWith("u-1", 3);
  });

  it("asks for a new password when the temporary one was right", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "PASSWORD_CHANGE_REQUIRED" });
    expect(await loginAction(prev, form({ cnic: CNIC, password: "tmp" }))).toEqual({ step: "change", error: null, cnic: CNIC });
    expect(s.startSession).not.toHaveBeenCalled();
  });

  it("sends the person to enrol or to verify, and keeps the proof in the challenge cookie", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "MFA_REQUIRED", mode: "enrol", challengeToken: "c-1" });
    await expect(loginAction(prev, form({ cnic: CNIC, password: "pw" }))).rejects.toThrow(go("/login/mfa/setup"));
    expect(s.setMfaChallenge).toHaveBeenCalledWith("c-1");
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "MFA_REQUIRED", mode: "verify", challengeToken: "c-2" });
    await expect(loginAction(prev, form({ cnic: CNIC, password: "pw" }))).rejects.toThrow(go("/login/mfa"));
    expect(s.setMfaChallenge).toHaveBeenLastCalledWith("c-2");
  });

  it("gives one generic message for every other refusal, and a specific one for bad input", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    expect((await loginAction(prev, form({ cnic: "x", password: "" }))).error).toMatch(/13 digits/);
    const refusals = [];
    for (const code of ["INVALID_CREDENTIALS", "LOCKED", "RATE_LIMITED"]) {
      m.authenticateStaff.mockResolvedValue({ ok: false, code });
      refusals.push((await loginAction(prev, form({ cnic: CNIC, password: "pw" }))).error);
    }
    expect(new Set(refusals).size).toBe(1);
    expect(refusals[0]).toMatch(/not correct, or this account cannot sign in/);
  });

  it("refuses a first sign-in (no invite policy) instead of failing when the setting is missing", async () => {
    m.loadInvitePolicy.mockImplementation(() => {
      throw new Error("missing setting");
    });
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "INVALID_CREDENTIALS" });
    await loginAction(prev, form({ cnic: CNIC, password: "pw" }));
    expect(m.authenticateStaff.mock.calls[0]![0].invitePolicy).toBeUndefined();
  });

  it("treats missing fields as empty text", async () => {
    m.authenticateStaff.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    await loginAction(prev, new FormData());
    expect(m.authenticateStaff.mock.calls[0]![1]).toMatchObject({ identifier: "", password: "" });
  });
});

describe("changePasswordAction (first sign-in, step two)", () => {
  const prev = { error: null, fieldErrors: {} };
  const good = { cnic: CNIC, temporaryPassword: "temp-password-1", newPassword: "a-brand-new-password", confirmPassword: "a-brand-new-password" };

  it("returns field errors for a bad form and does not call the command", async () => {
    const r = await changePasswordAction(prev, form({ ...good, confirmPassword: "different" }));
    expect(r.fieldErrors.confirmPassword).toBeDefined();
    expect(m.activateStaffAccount).not.toHaveBeenCalled();
  });

  it("shows the form-level message when the hidden fields are missing", async () => {
    const r = await changePasswordAction(prev, form({ newPassword: "a-brand-new-password", confirmPassword: "a-brand-new-password" }));
    expect(r.error).toBe("Go back and sign in again.");
  });

  it("goes to the sign-in page with the activated notice on success", async () => {
    m.activateStaffAccount.mockResolvedValue({ ok: true });
    await expect(changePasswordAction(prev, form(good))).rejects.toThrow(go("/login?reason=activated"));
    expect(m.activateStaffAccount).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cnic: CNIC, temporaryPassword: "temp-password-1", newPassword: "a-brand-new-password" }));
  });

  it("turns a refusal into the fixed message, with no reason", async () => {
    m.activateStaffAccount.mockResolvedValue({ ok: false, code: "ACTIVATION_FAILED" });
    const r = await changePasswordAction(prev, form(good));
    expect(r.error).toMatch(/couldn't set your password/);
    expect(r.fieldErrors).toEqual({});
  });

  it("hides an unexpected error behind a reference code", async () => {
    m.activateStaffAccount.mockRejectedValue(new Error("db password=hunter2"));
    const r = await changePasswordAction(prev, form(good));
    expect(r.error).not.toContain("hunter2");
    expect(r.reference).toHaveLength(8);
  });

  it("does not enforce a length when the policy setting is missing", async () => {
    m.loadPasswordPolicy.mockImplementationOnce(() => {
      throw new Error("missing"); // only the length lookup fails; the page still works
    });
    m.activateStaffAccount.mockResolvedValue({ ok: true });
    await expect(changePasswordAction(prev, form({ ...good, newPassword: "short", confirmPassword: "short" }))).rejects.toThrow(go("/login?reason=activated"));
  });
});

describe("forgotPasswordAction", () => {
  const prev = { error: null, notice: null, fieldErrors: {} };

  it("asks for a CNIC in the right shape without calling the command", async () => {
    expect((await forgotPasswordAction(prev, form({ cnic: "" }))).fieldErrors.cnic).toEqual(["Enter your CNIC."]);
    expect((await forgotPasswordAction(prev, form({ cnic: "12" }))).fieldErrors.cnic).toEqual(["Enter 13 digits, with or without dashes."]);
    expect(m.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("moves on to the reset screen on success", async () => {
    m.requestPasswordReset.mockResolvedValue({ ok: true });
    await expect(forgotPasswordAction(prev, form({ cnic: CNIC }))).rejects.toThrow(go("/reset-password?sent=1"));
    expect(m.requestPasswordReset).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cnic: CNIC, clientKey: "client-1" }));
  });

  it("tells the person when they asked too often, and flags bad input from the command", async () => {
    m.requestPasswordReset.mockResolvedValue({ ok: false, code: "RATE_LIMITED" });
    expect((await forgotPasswordAction(prev, form({ cnic: CNIC }))).error).toMatch(/Too many requests/);
    m.requestPasswordReset.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    expect((await forgotPasswordAction(prev, form({ cnic: CNIC }))).fieldErrors.cnic).toBeDefined();
  });

  it("hides an unexpected error behind a reference code", async () => {
    m.requestPasswordReset.mockRejectedValue(new Error("smtp down"));
    const r = await forgotPasswordAction(prev, form({ cnic: CNIC }));
    expect(r.error).not.toContain("smtp");
    expect(r.reference).toHaveLength(8);
  });
});

describe("resetPasswordAction", () => {
  const prev = { error: null, fieldErrors: {} };
  const good = { cnic: CNIC, code: "1234 5678", newPassword: "a-brand-new-password", confirmPassword: "a-brand-new-password" };

  it("returns field errors for a bad form and does not call the command", async () => {
    const r = await resetPasswordAction(prev, form({ ...good, code: "12" }));
    expect(r.fieldErrors.code).toEqual(["The code is 8 digits."]);
    expect(m.resetPassword).not.toHaveBeenCalled();
  });

  it("strips spaces from the code and goes to sign-in on success", async () => {
    m.resetPassword.mockResolvedValue({ ok: true });
    await expect(resetPasswordAction(prev, form(good))).rejects.toThrow(go("/login?reason=reset"));
    expect(m.resetPassword).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ code: "12345678", clientKey: "client-1" }));
  });

  it("uses one message for every refusal, and a different one for bad input", async () => {
    m.resetPassword.mockResolvedValue({ ok: false, code: "INVALID_INPUT" });
    expect((await resetPasswordAction(prev, form(good))).error).toMatch(/Check the details/);
    const msgs = new Set<string | null>();
    for (const code of ["INVALID_CODE", "EXPIRED", "RATE_LIMITED"]) {
      m.resetPassword.mockResolvedValue({ ok: false, code });
      msgs.add((await resetPasswordAction(prev, form(good))).error);
    }
    expect(msgs.size).toBe(1);
  });

  it("hides an unexpected error behind a reference code", async () => {
    m.resetPassword.mockRejectedValue(new Error("boom"));
    const r = await resetPasswordAction(prev, form(good));
    expect(r.error).not.toContain("boom");
    expect(r.reference).toHaveLength(8);
  });

  it("does not enforce a length when the policy setting is missing", async () => {
    m.loadPasswordPolicy.mockImplementationOnce(() => {
      throw new Error("missing");
    });
    m.resetPassword.mockResolvedValue({ ok: true });
    await expect(resetPasswordAction(prev, form({ ...good, newPassword: "x", confirmPassword: "x" }))).rejects.toThrow(go("/login?reason=reset"));
  });
});

describe("logoutAction", () => {
  it("ends the session on the server, clears the cookie and goes to sign-in", async () => {
    await expect(logoutAction()).rejects.toThrow(go("/login"));
    expect(m.logoutStaff).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ sessionToken: "tok" }));
    expect(s.clearSessionCookie).toHaveBeenCalled();
  });
});

describe("changeMyPasswordAction", () => {
  const prev = { error: null, fieldErrors: {}, done: false };
  const good = { currentPassword: "old-password-1", newPassword: "new-password-12", confirmPassword: "new-password-12" };

  it("asks for the current and the new password first", async () => {
    expect((await changeMyPasswordAction(prev, form({ newPassword: "x" }))).fieldErrors.currentPassword).toBeDefined();
    expect((await changeMyPasswordAction(prev, form({ currentPassword: "x" }))).fieldErrors.newPassword).toBeDefined();
    expect(m.changeStaffPassword).not.toHaveBeenCalled();
  });

  it("takes the user id from the session, never from the form, and keeps this device signed in", async () => {
    m.changeStaffPassword.mockResolvedValue({ ok: true, sessionVersion: 9 });
    const r = await changeMyPasswordAction(prev, form({ ...good, userId: "attacker" }));
    expect(r).toEqual({ error: null, fieldErrors: {}, done: true });
    expect(m.changeStaffPassword.mock.calls[0]![1]).toMatchObject({ userId: "u-1", currentPassword: "old-password-1" });
    expect(s.startSession).toHaveBeenCalledWith("u-1", 9);
  });

  it.each([
    ["WRONG_CURRENT_PASSWORD", "currentPassword", /current password is not correct/],
    ["WEAK_PASSWORD", "newPassword", /at least 12 characters/],
    ["MISMATCH", "confirmPassword", /do not match/],
    ["SAME_PASSWORD", "newPassword", /different from your current/],
  ])("maps %s to a message on the right field", async (code, field, text) => {
    m.changeStaffPassword.mockResolvedValue({ ok: false, code });
    const r = await changeMyPasswordAction(prev, form(good));
    expect(r.done).toBe(false);
    expect(r.fieldErrors[field]).toMatch(text);
  });

  it("explains a locked account and any other refusal without detail", async () => {
    m.changeStaffPassword.mockResolvedValue({ ok: false, code: "ACCOUNT_LOCKED" });
    expect((await changeMyPasswordAction(prev, form(good))).error).toMatch(/locked/);
    m.changeStaffPassword.mockResolvedValue({ ok: false, code: "SOMETHING_ELSE" });
    expect((await changeMyPasswordAction(prev, form(good))).error).toMatch(/Contact your hospital administrator/);
  });

  it("says nothing about the cause when the command throws, and uses 12 when the policy is missing", async () => {
    m.changeStaffPassword.mockRejectedValue(new Error("db down"));
    expect((await changeMyPasswordAction(prev, form(good))).error).toMatch(/password was not changed/);
    m.loadPasswordPolicy.mockImplementation(() => {
      throw new Error("missing");
    });
    m.changeStaffPassword.mockResolvedValue({ ok: false, code: "WEAK_PASSWORD" });
    expect((await changeMyPasswordAction(prev, form(good))).fieldErrors.newPassword).toMatch(/at least 12/);
  });
});
