// Pure rules for staff account creation and first sign-in (D-41, D-44). No database.
import { describe, expect, it } from "vitest";
import {
  DEV_INVITE_POLICY,
  DEV_PASSWORD_POLICY,
  TEMP_PASSWORD_LENGTH,
  generateTemporaryPassword,
  inviteExpiresAt,
  isAcceptablePassword,
  isInviteExpired,
  loadInvitePolicy,
  loadPasswordPolicy,
  normalizeEmail,
  validateCreateInput,
} from "../src/modules/identity-access/domain/account-rules";
import { ValidationError } from "../src/shared/errors";

const HID = "11111111-1111-4111-8111-111111111111";
const CNIC = "1730112345671"; // synthetic
const ok = { fullName: "  Test   Person ", email: "  Test.Person@Example.PK ", cnic: "17301-1234567-1", scope: { type: "PROVINCE" } as const };

describe("validateCreateInput", () => {
  it("trims the name, collapses spaces, lower-cases the email", () => {
    const v = validateCreateInput(ok);
    expect(v.fullName).toBe("Test Person");
    expect(v.email).toBe("test.person@example.pk");
    expect(v.cnic).toBe(CNIC);
    expect(v.scope).toEqual({ type: "PROVINCE" });
    expect(v.reasonCode).toBeNull();
  });
  it("requires a CNIC of 13 digits and names the field", () => {
    for (const cnic of ["", "123", "17301-12345671", "abcdefghijklm", undefined as never, null as never]) {
      expect(() => validateCreateInput({ ...ok, cnic }), String(cnic)).toThrow(ValidationError);
    }
    try {
      validateCreateInput({ ...ok, cnic: "123" });
    } catch (e) {
      expect((e as ValidationError).details).toEqual({ field: "cnic" });
    }
    expect(validateCreateInput({ ...ok, cnic: CNIC }).cnic).toBe(CNIC);
  });
  it("rejects an empty or over-long name", () => {
    expect(() => validateCreateInput({ ...ok, fullName: "   " })).toThrow(ValidationError);
    expect(() => validateCreateInput({ ...ok, fullName: "x".repeat(201) })).toThrow(ValidationError);
    expect(validateCreateInput({ ...ok, fullName: "x".repeat(200) }).fullName).toHaveLength(200);
  });
  it("rejects bad emails", () => {
    for (const email of ["", "nope", "a@b", "a b@c.pk", "@c.pk", `${"x".repeat(250)}@c.pk`]) {
      expect(() => validateCreateInput({ ...ok, email })).toThrow(ValidationError);
    }
  });
  it("names the field that failed", () => {
    try {
      validateCreateInput({ ...ok, email: "nope" });
    } catch (e) {
      expect((e as ValidationError).details).toEqual({ field: "email" });
    }
  });
  it("accepts a hospital scope with a valid id, rejects a bad id", () => {
    expect(validateCreateInput({ ...ok, scope: { type: "HOSPITAL", hospitalId: HID } }).scope).toEqual({ type: "HOSPITAL", hospitalId: HID });
    expect(() => validateCreateInput({ ...ok, scope: { type: "HOSPITAL", hospitalId: "nope" } })).toThrow(ValidationError);
  });
  it("refuses DISTRICT and unknown scopes (D-14)", () => {
    expect(() => validateCreateInput({ ...ok, scope: { type: "DISTRICT", districtId: HID } as never })).toThrow(ValidationError);
    expect(() => validateCreateInput({ ...ok, scope: undefined as never })).toThrow(ValidationError);
  });
  it("validates the reason code", () => {
    expect(validateCreateInput({ ...ok, reasonCode: "NEW_HIRE" }).reasonCode).toBe("NEW_HIRE");
    expect(() => validateCreateInput({ ...ok, reasonCode: "has space" })).toThrow(ValidationError);
  });
});

describe("temporary password and window", () => {
  it("is 16 characters from an alphabet without look-alikes, and different each time", () => {
    const a = generateTemporaryPassword();
    expect(a).toHaveLength(TEMP_PASSWORD_LENGTH);
    expect(a).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789]{16}$/);
    expect(generateTemporaryPassword()).not.toBe(a);
  });
  it("uses a spread of characters (no stuck or repeating generator)", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) for (const ch of generateTemporaryPassword()) seen.add(ch);
    expect(seen.size).toBeGreaterThan(40);
  });
  it("expires exactly at issue time + policy", () => {
    const t = new Date("2026-11-14T10:00:00Z");
    const p = { inviteValidSeconds: 3600 };
    expect(inviteExpiresAt(t, p)).toEqual(new Date("2026-11-14T11:00:00Z"));
    expect(isInviteExpired(t, new Date("2026-11-14T10:59:59Z"), p)).toBe(false);
    expect(isInviteExpired(t, new Date("2026-11-14T11:00:00Z"), p)).toBe(true);
    expect(isInviteExpired(t.toISOString(), new Date("2026-11-14T12:00:00Z"), p)).toBe(true);
  });
});

describe("policies are injected, not invented", () => {
  it("production must set both values", () => {
    expect(() => loadInvitePolicy({ NODE_ENV: "production" })).toThrow(/INVITE_VALID_SECONDS/);
    expect(() => loadPasswordPolicy({ NODE_ENV: "production" })).toThrow(/PASSWORD_MIN_LENGTH/);
  });
  it("env values win; non-production falls back to the labelled dev placeholders", () => {
    expect(loadInvitePolicy({ INVITE_VALID_SECONDS: "60" })).toEqual({ inviteValidSeconds: 60 });
    expect(loadPasswordPolicy({ PASSWORD_MIN_LENGTH: "14" })).toEqual({ minLength: 14 });
    expect(loadInvitePolicy({})).toBe(DEV_INVITE_POLICY);
    expect(loadPasswordPolicy({})).toBe(DEV_PASSWORD_POLICY);
  });
  it("rejects values that are not positive whole numbers", () => {
    expect(() => loadInvitePolicy({ INVITE_VALID_SECONDS: "0" })).toThrow();
    expect(() => loadPasswordPolicy({ PASSWORD_MIN_LENGTH: "abc" })).toThrow();
  });
});

describe("isAcceptablePassword", () => {
  const p = { minLength: 10 };
  it("checks length against the injected minimum and the technical maximum", () => {
    expect(isAcceptablePassword("x".repeat(9), p)).toBe(false);
    expect(isAcceptablePassword("x".repeat(10), p)).toBe(true);
    expect(isAcceptablePassword("x".repeat(1024), p)).toBe(true);
    expect(isAcceptablePassword("x".repeat(1025), p)).toBe(false);
    expect(isAcceptablePassword(undefined, p)).toBe(false);
  });
});

describe("misc", () => {
  it("normalizeEmail trims and lower-cases", () => expect(normalizeEmail("  A@B.PK ")).toBe("a@b.pk"));
});
