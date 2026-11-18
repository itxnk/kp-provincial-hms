// PD-2 (PM Patient Dashboard V1.2 s.10, D-62): what a patient may change in their own profile. Pure: no database, no clock.
// ONLY `phone` and `address` may be sent. Any other field (the CNIC above all, but also fullName, dateOfBirth, genderCode, portalStatus ...) is a field error,
// never silently ignored, so a client cannot believe it changed something it did not. Values are never echoed back in an error (personal data).
import { normalizePkMobile } from "./patient-protection";

export const EDITABLE_PROFILE_FIELDS = ["phone", "address"] as const;
/** Same upper bound as registration (500). The minimum is a DEV placeholder: the approved address rules are an open decision (M03 spec, TBD). */
export const PROFILE_ADDRESS_LIMITS = { min: 5, max: 500 } as const;

export interface ContactUpdate {
  phoneE164?: string;
  address?: string;
}
export interface ProfileFieldError {
  field: string;
  message: string;
}
export type ContactUpdateValidation = { ok: true; value: ContactUpdate } | { ok: false; errors: ProfileFieldError[] };

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export function validateContactUpdate(body: Record<string, unknown>): ContactUpdateValidation {
  const errors: ProfileFieldError[] = [];
  const allowed = new Set<string>(EDITABLE_PROFILE_FIELDS);
  for (const key of Object.keys(body)) if (!allowed.has(key)) errors.push({ field: key, message: "This field cannot be changed." });

  const value: ContactUpdate = {};
  if ("phone" in body) {
    const phone = normalizePkMobile(body.phone);
    if (phone) value.phoneE164 = phone;
    else errors.push({ field: "phone", message: "Phone number is invalid" });
  }
  if ("address" in body) {
    const a = body.address;
    const text = typeof a === "string" ? a.replace(/[ \t]+/g, " ").trim() : "";
    if (typeof a === "string" && text.length >= PROFILE_ADDRESS_LIMITS.min && text.length <= PROFILE_ADDRESS_LIMITS.max && !CONTROL_CHARS.test(text)) value.address = text;
    else errors.push({ field: "address", message: `Address must be ${PROFILE_ADDRESS_LIMITS.min} to ${PROFILE_ADDRESS_LIMITS.max} characters.` });
  }
  if (errors.length === 0 && value.phoneE164 === undefined && value.address === undefined) errors.push({ field: "phone", message: "Send a phone or an address to update." });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** `35202-*******-1`: the first five and the last digit of a 13-digit CNIC. The full number is never returned by the dashboard. */
export function maskCnic(cnic13: string): string {
  return /^\d{13}$/.test(cnic13) ? `${cnic13.slice(0, 5)}-*******-${cnic13.slice(12)}` : "*************";
}
