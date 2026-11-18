// Registration input rules for a self-registering patient (PA-3, report 3.5 step 5). Pure: no database, no clock except where passed in.
// Values the report and Data Dictionary leave open (gender catalogue, required address fields) are injected options with DEV placeholders.
import { normalizePatientCnic, normalizePkMobile } from "./patient-protection";

export interface RegistrationRules {
  /** Gender values from the approved catalogue (Data Dictionary: "TBD clinical catalogue"). OPEN: dev placeholder only. */
  genderCodes: readonly string[];
  /** Whether a date of birth / gender / address must be supplied. OPEN (report asks for them, does not say which are mandatory). */
  require: { dateOfBirth: boolean; genderCode: boolean; address: boolean };
}

/** DEV ONLY placeholders, not approved catalogue values. */
export const DEV_REGISTRATION_RULES: RegistrationRules = {
  genderCodes: ["MALE", "FEMALE", "OTHER"],
  require: { dateOfBirth: true, genderCode: true, address: false },
};

export interface RegistrationInput {
  cnic: unknown;
  fullName: unknown;
  phone: unknown;
  dateOfBirth?: unknown;
  genderCode?: unknown;
  address?: unknown;
}
export interface ValidRegistration {
  cnic13: string;
  fullName: string;
  phoneE164: string;
  dateOfBirth: string | null; // YYYY-MM-DD
  genderCode: string | null;
  address: string | null;
}
export type RegistrationValidation = { ok: true; value: ValidRegistration } | { ok: false; invalidFields: string[] };

const MAX_ADDRESS = 500;
const isIsoDate = (s: string, today: Date): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return false; // rejects 2026-02-30
  return s >= "1900-01-01" && d.getTime() <= today.getTime();
};

/** Collects every bad field name (never the values: they are personal data). */
export function validateRegistration(input: RegistrationInput, rules: RegistrationRules, today: Date): RegistrationValidation {
  const bad: string[] = [];
  const cnic13 = normalizePatientCnic(input.cnic);
  if (!cnic13) bad.push("cnic");
  const name = typeof input.fullName === "string" ? input.fullName.replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 200) bad.push("fullName");
  const phoneE164 = normalizePkMobile(input.phone);
  if (!phoneE164) bad.push("phone");

  const opt = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
  let dateOfBirth: string | null = null;
  if (!opt(input.dateOfBirth)) {
    if (typeof input.dateOfBirth === "string" && isIsoDate(input.dateOfBirth.trim(), today)) dateOfBirth = input.dateOfBirth.trim();
    else bad.push("dateOfBirth");
  } else if (rules.require.dateOfBirth) bad.push("dateOfBirth");

  let genderCode: string | null = null;
  if (!opt(input.genderCode)) {
    if (typeof input.genderCode === "string" && rules.genderCodes.includes(input.genderCode.trim())) genderCode = input.genderCode.trim();
    else bad.push("genderCode");
  } else if (rules.require.genderCode) bad.push("genderCode");

  let address: string | null = null;
  if (!opt(input.address)) {
    const a = typeof input.address === "string" ? input.address.trim() : "";
    if (a.length >= 1 && a.length <= MAX_ADDRESS) address = a;
    else bad.push("address");
  } else if (rules.require.address) bad.push("address");

  if (bad.length) return { ok: false, invalidFields: bad };
  return { ok: true, value: { cnic13: cnic13!, fullName: name, phoneE164: phoneE164!, dateOfBirth, genderCode, address } };
}
