// F-6 (reworked for D-44): pure rules for the staff create screen and the first-sign-in password step, plus the menu entry. No database needed.
import { describe, expect, it } from "vitest";
import {
  ACTIVATED_NOTICE,
  FIRST_SIGN_IN_PROMPT,
  FORGOT_ACCEPTED_NOTICE,
  RESET_FAILED_MESSAGE,
  assignmentsLinkFor,
  createdNotice,
  formatPakistanDateTime,
  isCnicShape,
  parseCreateStaffForm,
  parseForgotPasswordForm,
  parseNewPasswordForm,
  parseResetPasswordForm,
  passwordChangeFailureMessage,
} from "../src/lib/staff-forms";
import { NAV, workspaceNav } from "../src/app/(portal)/shell/nav";
import { compareAsText } from "@/shared/compare";

const fd = (o: Record<string, string>) => ({ get: (k: string) => (k in o ? o[k] : null) });
const UID = "9df40fa8-fd1b-4710-9bd2-5000d5f3f5ed";
const CNIC = "17301-1234567-1"; // synthetic

describe("parseCreateStaffForm", () => {
  it("trims, collapses spaces in the name, lower-cases the email and keeps the CNIC as typed", () => {
    const r = parseCreateStaffForm(fd({ fullName: "  Amina   Bibi ", email: "  Amina.Bibi@Example.COM ", cnic: ` ${CNIC} ` }));
    expect(r).toEqual({ ok: true, value: { fullName: "Amina Bibi", email: "amina.bibi@example.com", cnic: CNIC } });
  });
  it("needs a name, an email and a CNIC, each with its own message", () => {
    const r = parseCreateStaffForm(fd({ fullName: "   ", email: "", cnic: "" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort(compareAsText)).toEqual(["cnic", "email", "fullName"]);
  });
  it("rejects emails without a domain dot, with spaces or with two @", () => {
    for (const email of ["amina", "amina@host", "a b@x.com", "a@@x.com", "@x.com"]) {
      const r = parseCreateStaffForm(fd({ fullName: "Amina", email, cnic: CNIC }));
      expect(r.ok, email).toBe(false);
    }
  });
  it("rejects a CNIC that is not 13 digits (dashes optional), and says what is expected", () => {
    for (const cnic of ["123", "17301-12345671", "173011234567", "17301123456712", "abcde-1234567-1", "17301 1234567 1"]) {
      const r = parseCreateStaffForm(fd({ fullName: "Amina", email: "a@x.com", cnic }));
      expect(r.ok, cnic).toBe(false);
      if (!r.ok) expect(r.fieldErrors.cnic?.[0]).toMatch(/13-digit/);
    }
    expect(parseCreateStaffForm(fd({ fullName: "Amina", email: "a@x.com", cnic: "1730112345671" })).ok).toBe(true);
  });
  it("enforces the column limits (name 200, email 254)", () => {
    expect(parseCreateStaffForm(fd({ fullName: "a".repeat(201), email: "a@x.com", cnic: CNIC })).ok).toBe(false);
    expect(parseCreateStaffForm(fd({ fullName: "a".repeat(200), email: "a@x.com", cnic: CNIC })).ok).toBe(true);
    expect(parseCreateStaffForm(fd({ fullName: "Amina", email: `${"a".repeat(250)}@x.com`, cnic: CNIC })).ok).toBe(false);
  });
  it("returns only name, email and CNIC: scope, hospital, role, status and password in the form are ignored", () => {
    const r = parseCreateStaffForm(fd({ fullName: "Amina", email: "a@x.com", cnic: CNIC, scope: "HOSPITAL", hospitalId: "11111111-1111-1111-1111-111111111111", roleCode: "SUPER_ADMIN", accountStatus: "ACTIVE", password: "chosen-by-admin" }));
    expect(r.ok && Object.keys(r.value).sort(compareAsText)).toEqual(["cnic", "email", "fullName"]);
    expect(JSON.stringify(r)).not.toContain("11111111");
    expect(JSON.stringify(r)).not.toContain("chosen-by-admin");
  });
  it("a field error never repeats what was typed", () => {
    const r = parseCreateStaffForm(fd({ fullName: "Amina", email: "a@x.com", cnic: "99999-bad" }));
    expect(JSON.stringify(r)).not.toContain("99999");
  });
});

describe("isCnicShape", () => {
  it("accepts 13 digits plain or in the 5-7-1 form only", () => {
    expect(isCnicShape("1730112345671")).toBe(true);
    expect(isCnicShape(CNIC)).toBe(true);
    for (const v of ["", "1730112345671 ", "17301-1234567", "17301-1234567-12", "17301-123456-71"]) expect(isCnicShape(v), v).toBe(false);
  });
});

describe("assignmentsLinkFor", () => {
  it("links to the assignments screen for a real user id", () => {
    expect(assignmentsLinkFor(UID)).toBe(`/command/assignments?user=${UID}`);
  });
  it("gives no link for anything that is not a user id, so nothing can be injected into the address", () => {
    for (const v of ["", "abc", `${UID}&x=1`, `${UID}/../../x`, "javascript:alert(1)"]) expect(assignmentsLinkFor(v), v).toBeNull();
  });
});

describe("createdNotice", () => {
  it("gives the expiry, tells the admin to hand the password over privately, and says it is shown once", () => {
    const n = createdNotice("15 Nov 2026, 10:00 (Pakistan time)");
    expect(n.detail).toContain("15 Nov 2026");
    expect(n.detail).toMatch(/own password/);
    expect(n.handover).toMatch(/privately/);
    expect(n.handover).toMatch(/only now/);
  });
  it("mentions no SMS or invite: nothing is sent", () => {
    const n = createdNotice("x");
    expect(`${n.title} ${n.detail} ${n.handover}`).not.toMatch(/invite|\bsent\b|emailed|sms|console/i);
  });
});

describe("formatPakistanDateTime", () => {
  it("shows Pakistan time", () => {
    expect(formatPakistanDateTime(new Date("2026-11-14T19:00:00Z"))).toBe("15 Nov 2026, 00:00 (Pakistan time)");
  });
  it("does not throw on a bad value", () => {
    expect(formatPakistanDateTime("nope")).toBe("the expiry time");
  });
});

describe("parseNewPasswordForm (second step of the first sign-in)", () => {
  const TEMP = "Abcd2345Efgh6789";
  const good = { cnic: " 17301-1234567-1 ", temporaryPassword: TEMP, newPassword: "correct horse battery", confirmPassword: "correct horse battery" };
  it("accepts a good form, trims the CNIC, never trims either password", () => {
    const r = parseNewPasswordForm(fd({ ...good, newPassword: " spaces are ok ", confirmPassword: " spaces are ok " }), 12);
    expect(r).toEqual({ ok: true, value: { cnic: "17301-1234567-1", temporaryPassword: TEMP, newPassword: " spaces are ok " } });
  });
  it("reports missing new-password fields, and a missing hidden CNIC or temporary password as a form-level problem", () => {
    const r = parseNewPasswordForm(fd({}), 12);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort(compareAsText)).toEqual(["confirmPassword", "form", "newPassword"]);
  });
  it("applies the minimum length from the policy, and none when the policy is unknown", () => {
    const short = { ...good, newPassword: "short", confirmPassword: "short" };
    const r = parseNewPasswordForm(fd(short), 12);
    expect(r.ok === false && r.fieldErrors.newPassword?.[0]).toContain("12");
    expect(parseNewPasswordForm(fd(short), null).ok).toBe(true); // the command still enforces its own policy
  });
  it("needs the two passwords to match", () => {
    const r = parseNewPasswordForm(fd({ ...good, confirmPassword: "something else entirely" }), 12);
    expect(r.ok === false && Object.keys(r.fieldErrors)).toEqual(["confirmPassword"]);
  });
  it("refuses a new password equal to the temporary password", () => {
    const r = parseNewPasswordForm(fd({ ...good, newPassword: TEMP, confirmPassword: TEMP }), 12);
    expect(r.ok === false && r.fieldErrors.newPassword?.[0]).toMatch(/different/);
  });
  it("never echoes a password or the temporary password in an error", () => {
    const r = parseNewPasswordForm(fd({ ...good, newPassword: "tooShort1", confirmPassword: "different" }), 12);
    const text = JSON.stringify(r);
    expect(text).not.toContain("tooShort1");
    expect(text).not.toContain(TEMP);
  });
});

describe("passwordChangeFailureMessage", () => {
  it("is one generic message for every refusal: it names no reason", () => {
    const m = passwordChangeFailureMessage("ACTIVATION_FAILED", 12);
    for (const word of ["expired", "locked", "unknown", "exist", "used", "suspended", "wrong"]) expect(m.toLowerCase(), word).not.toContain(word);
    expect(m).toMatch(/new temporary password/);
  });
  it("explains the password rule for form problems, and copes with an unknown policy", () => {
    expect(passwordChangeFailureMessage("INVALID_INPUT", 12)).toContain("12 characters");
    expect(passwordChangeFailureMessage("INVALID_INPUT", null)).not.toMatch(/at least/);
  });
  it("the prompt and the login notice say what to do next", () => {
    expect(FIRST_SIGN_IN_PROMPT).toMatch(/choose your own password/i);
    expect(ACTIVATED_NOTICE).toMatch(/sign in/i);
  });
});

describe("menu entry: Add staff member", () => {
  const item = NAV.flatMap((g) => g.items).find((i) => i.href === "/command/users/new");
  it("is ready and needs user.account.manage", () => {
    expect(item?.ready).toBe(true);
    expect(item?.permission).toBe("user.account.manage");
  });
  const labels = (codes: string[] | null, path = "/command/users/new") =>
    workspaceNav(NAV, path, { command: codes, hospitals: {} }).flatMap((g) => g.items.map((i) => i.label));
  it("shows in the command centre only with the permission", () => {
    expect(labels(["user.account.manage"])).toContain("Add staff member");
    expect(labels(["role.assignment.manage"])).not.toContain("Add staff member");
    expect(labels(null)).not.toContain("Add staff member");
  });
  it("never shows inside a hospital workspace", () => {
    const g = { command: ["user.account.manage"], hospitals: { lrh: ["user.account.manage"] } };
    expect(workspaceNav(NAV, "/app/lrh", g).flatMap((x) => x.items.map((i) => i.label))).not.toContain("Add staff member");
  });
});

describe("forgot and reset password forms (D-45)", () => {
  const good = { cnic: " 1730112345671 ", code: " 1234 5678 ", newPassword: "correct horse battery", confirmPassword: "correct horse battery" };
  it("forgot form: needs a CNIC of the right shape", () => {
    expect(parseForgotPasswordForm(fd({ cnic: " 1730112345671 " }))).toEqual({ ok: true, value: { cnic: "1730112345671" } });
    for (const cnic of ["", "123", "99999-bad"]) expect(parseForgotPasswordForm(fd({ cnic })).ok, cnic).toBe(false);
  });
  it("the accepted notice never confirms an account", () => {
    expect(FORGOT_ACCEPTED_NOTICE).toMatch(/^If an account matches/);
  });
  it("reset form: accepts a good form, ignores spaces inside the code, never trims the password", () => {
    const r = parseResetPasswordForm(fd({ ...good, newPassword: "  spaces are ok ", confirmPassword: "  spaces are ok " }), 12);
    expect(r).toEqual({ ok: true, value: { cnic: "1730112345671", code: "12345678", newPassword: "  spaces are ok " } });
  });
  it("reset form: each missing or malformed field gets its own message", () => {
    const r = parseResetPasswordForm(fd({}), 12);
    expect(r.ok === false && Object.keys(r.fieldErrors).sort(compareAsText)).toEqual(["cnic", "code", "confirmPassword", "newPassword"]);
    expect(parseResetPasswordForm(fd({ ...good, code: "12ab5678" }), 12).ok).toBe(false);
    expect(parseResetPasswordForm(fd({ ...good, code: "1234567" }), 12).ok).toBe(false);
  });
  it("reset form: applies the minimum length, matches the two passwords, and never echoes a password", () => {
    const short = parseResetPasswordForm(fd({ ...good, newPassword: "short", confirmPassword: "short" }), 12);
    expect(short.ok === false && short.fieldErrors.newPassword?.[0]).toContain("12");
    const mismatch = parseResetPasswordForm(fd({ ...good, confirmPassword: "different one entirely" }), 12);
    expect(mismatch.ok === false && Object.keys(mismatch.fieldErrors)).toEqual(["confirmPassword"]);
    expect(JSON.stringify(short)).not.toContain('"short"');
  });
  it("the failure message names no reason", () => {
    for (const word of ["expired", "locked", "unknown", "exist", "used", "suspended", "wrong", "incorrect"]) expect(RESET_FAILED_MESSAGE.toLowerCase(), word).not.toContain(word);
  });
});
