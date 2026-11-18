// PD-2: M03 profile rules (V1.2 s.10): only phone and address may change; the CNIC is locked. Pure.
import { describe, expect, it } from "vitest";
import { maskCnic, validateContactUpdate } from "@/modules/patient-identity";

describe("validateContactUpdate", () => {
  it("accepts a phone in any of the usual Pakistani forms and stores the standard form", () => {
    for (const p of ["03001234567", "+923001234567", "0300-1234567", "923001234567"]) expect(validateContactUpdate({ phone: p })).toEqual({ ok: true, value: { phoneE164: "+923001234567" } });
  });
  it("accepts an address (trimmed, spaces collapsed) alone or together with a phone", () => {
    expect(validateContactUpdate({ address: "  House 1,   Street 2, Mardan " })).toEqual({ ok: true, value: { address: "House 1, Street 2, Mardan" } });
    expect(validateContactUpdate({ phone: "03001234567", address: "House 1, Mardan" })).toMatchObject({ ok: true });
  });
  it.each([["cnic"], ["CNIC"], ["fullName"], ["dateOfBirth"], ["genderCode"], ["portalStatus"], ["patientId"], ["hospitalId"], ["identityNumber"]])("%s is a field error, never silently ignored", (field) => {
    const r = validateContactUpdate({ phone: "03001234567", [field]: "x" });
    expect(r).toEqual({ ok: false, errors: [{ field, message: "This field cannot be changed." }] });
  });
  it("the CNIC in the body does not change a valid request into a partial success", () => {
    expect(validateContactUpdate({ cnic: "3520212345671" }).ok).toBe(false);
    expect(validateContactUpdate({ address: "House 1, Mardan", cnic: "3520212345671" }).ok).toBe(false);
  });
  it("an empty body, or one with neither field, is refused", () => {
    expect(validateContactUpdate({}).ok).toBe(false);
  });
  it.each([["0300123456"], ["+9230012345678"], ["02101234567"], [""], [null], [3001234567], ["abc"]])("bad phone %j", (phone) => {
    expect(validateContactUpdate({ phone })).toEqual({ ok: false, errors: [{ field: "phone", message: "Phone number is invalid" }] });
  });
  it.each([["abc"], ["   "], [""], [null], [12345678], ["x".repeat(501)], ["House 1\u0000, Mardan"], ["House 1\n, Mardan"]])("bad address %j", (address) => {
    expect(validateContactUpdate({ address })).toMatchObject({ ok: false, errors: [{ field: "address" }] });
  });
  it("500 characters is the largest address", () => {
    expect(validateContactUpdate({ address: "a".repeat(500) }).ok).toBe(true);
  });
  it("an error never contains the submitted value", () => {
    const r = validateContactUpdate({ phone: "0300-SECRET", address: "x", cnic: "3520212345671" });
    expect(JSON.stringify(r)).not.toMatch(/SECRET|3520212345671/);
  });
});

describe("maskCnic", () => {
  it("shows the first five digits and the last digit only", () => {
    expect(maskCnic("3520212345671")).toBe("35202-*******-1");
  });
  it("a malformed value is fully masked", () => {
    expect(maskCnic("123")).toBe("*************");
  });
});
