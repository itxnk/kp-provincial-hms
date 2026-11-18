// PD-3: validation of an IN_APP notification before it is written. Pure. The payload is "minimal data" (Data Dictionary): a flat object of short
// scalars, only the keys the template accepts, and never a CNIC or a phone number (these limits are DEV placeholders, D-70).
import { NOTIFICATION_TEMPLATES, type NotificationCatalogue } from "./notification-templates";

export const PAYLOAD_LIMITS = { maxKeys: 10, maxStringLength: 120 } as const;
export type PayloadValue = string | number | boolean;
export type NotificationPayload = Record<string, PayloadValue>;
export interface NotificationFieldError {
  field: string;
  message: string;
}
export type NotificationValidation = { ok: true; payload: NotificationPayload } | { ok: false; errors: NotificationFieldError[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

// A 13-digit CNIC (with or without dashes) or a Pakistani mobile number (03XXXXXXXXX or +923XXXXXXXXX, spaces and dashes ignored).
const CNIC_LIKE = /(?<!\d)\d{5}-?\d{7}-?\d(?!\d)/;
const PHONE_LIKE = /(?<!\d)(?:\+92|0092|92|0)3\d{9}(?!\d)/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

export function validateInAppNotification(
  input: { templateCode: unknown; payload?: unknown },
  catalogue: NotificationCatalogue = NOTIFICATION_TEMPLATES,
): NotificationValidation {
  const errors: NotificationFieldError[] = [];
  const template = typeof input.templateCode === "string" ? catalogue[input.templateCode] : undefined;
  if (!template) errors.push({ field: "templateCode", message: "This template is not in the catalogue." });

  const raw = input.payload === undefined ? {} : input.payload;
  const payload: NotificationPayload = {};
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    errors.push({ field: "payload", message: "The payload must be an object." });
  } else {
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > PAYLOAD_LIMITS.maxKeys) errors.push({ field: "payload", message: `The payload may have at most ${PAYLOAD_LIMITS.maxKeys} keys.` });
    for (const [k, v] of entries) {
      if (template && !template.payloadKeys.includes(k)) {
        errors.push({ field: `payload.${k}`, message: "This key is not accepted by the template." });
        continue;
      }
      if (typeof v === "boolean") payload[k] = v;
      else if (typeof v === "number") {
        if (Number.isFinite(v)) payload[k] = v;
        else errors.push({ field: `payload.${k}`, message: "This number is not valid." });
      } else if (typeof v === "string") {
        const compact = v.replace(/[\s]/g, "");
        if (v.length === 0 || v.length > PAYLOAD_LIMITS.maxStringLength || CONTROL.test(v)) errors.push({ field: `payload.${k}`, message: "This value is not valid." });
        else if (!isUuid(v) && (CNIC_LIKE.test(compact) || PHONE_LIKE.test(compact.replace(/-/g, "")))) errors.push({ field: `payload.${k}`, message: "The payload must not contain personal identifiers." });
        else payload[k] = v;
      } else errors.push({ field: `payload.${k}`, message: "Use a text, number or true/false value." });
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, payload };
}
