// PA-3 pure rules: registration input validation (report 3.1, 3.3, 3.5 step 5). No database.
import { describe, expect, it } from "vitest";
import { DEV_REGISTRATION_RULES, validateRegistration } from "../src/modules/patient-identity";

const TODAY = new Date("2026-11-15T00:00:00Z");
const good = { cnic: "17301-1234567-1", fullName: "  Synthetic   Patient ", phone: "0300-1234567", dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Street 2, Peshawar" };
const bad = (over: Record<string, unknown>) => {
  const r = validateRegistration({ ...good, ...over }, DEV_REGISTRATION_RULES, TODAY);
  return r.ok ? [] : r.invalidFields;
};

describe("validateRegistration", () => {
  it("normalises a valid submission (CNIC 13 digits, phone +923XXXXXXXXX, tidy name)", () => {
    const r = validateRegistration(good, DEV_REGISTRATION_RULES, TODAY);
    expect(r).toEqual({ ok: true, value: { cnic13: "1730112345671", fullName: "Synthetic Patient", phoneE164: "+923001234567", dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Street 2, Peshawar" } });
  });
  it("CNIC with letters or the wrong length is rejected (report test table)", () => {
    expect(bad({ cnic: "1730A-1234567-1" })).toEqual(["cnic"]);
    expect(bad({ cnic: "173011234567" })).toEqual(["cnic"]);
    expect(bad({ cnic: "17301123456712" })).toEqual(["cnic"]);
    expect(bad({ cnic: 1730112345671 })).toEqual(["cnic"]);
    expect(bad({ cnic: undefined })).toEqual(["cnic"]);
  });
  it("phone must be a Pakistani mobile; names only are reported, never values", () => {
    expect(bad({ phone: "042-1234567" })).toEqual(["phone"]);
    expect(bad({ phone: "" })).toEqual(["phone"]);
    expect(JSON.stringify(validateRegistration({ ...good, cnic: "bad" }, DEV_REGISTRATION_RULES, TODAY))).not.toContain("bad");
  });
  it("date of birth: real calendar date, not in the future, not before 1900", () => {
    for (const d of ["2026-02-30", "2027-01-01", "1899-12-31", "17-05-1990", "x"]) expect(bad({ dateOfBirth: d }), d).toEqual(["dateOfBirth"]);
    expect(bad({ dateOfBirth: "2026-11-15" })).toEqual([]); // today is allowed
  });
  it("gender must come from the injected catalogue; address has a size limit", () => {
    expect(bad({ genderCode: "ROBOT" })).toEqual(["genderCode"]);
    expect(validateRegistration({ ...good, genderCode: "X" }, { ...DEV_REGISTRATION_RULES, genderCodes: ["X"] }, TODAY).ok).toBe(true);
    expect(bad({ address: "a".repeat(501) })).toEqual(["address"]);
  });
  it("required-ness is injected: optional fields may be left out when the rules say so", () => {
    const rules = { ...DEV_REGISTRATION_RULES, require: { dateOfBirth: false, genderCode: false, address: false } };
    const r = validateRegistration({ cnic: good.cnic, fullName: good.fullName, phone: good.phone }, rules, TODAY);
    expect(r.ok && r.value).toMatchObject({ dateOfBirth: null, genderCode: null, address: null });
    expect(validateRegistration({ cnic: good.cnic, fullName: good.fullName, phone: good.phone }, DEV_REGISTRATION_RULES, TODAY)).toEqual({ ok: false, invalidFields: ["dateOfBirth", "genderCode"] });
  });
  it("a one-letter or empty name is rejected", () => {
    expect(bad({ fullName: "A" })).toEqual(["fullName"]);
    expect(bad({ fullName: "   " })).toEqual(["fullName"]);
    expect(bad({ fullName: "n".repeat(201) })).toEqual(["fullName"]);
  });
});
