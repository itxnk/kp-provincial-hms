// PD-5 (D-72): pure rules for booking and cancelling an appointment as a patient. No database, no framework.
// V1.2 s.3 (one slot, one winner), s.4 (cancellation), G-1 and G-6 proposed defaults. Nothing here decides clinical policy: there is no schedule, slot
// length or booking horizon yet (DoctorSchedule is not built), so the only time rules are "in the future" and "on a whole minute".

export interface FieldError {
  field: string;
  message: string;
}

/** V1.2 s.4: the patient may cancel only when the start is at least this far away. UTC, server time. */
export const CANCEL_MIN_LEAD_MS = 24 * 60 * 60 * 1000;
export const REASON_MAX_LENGTH = 500;

/** Notification template codes M18 must know (a test checks the catalogue). Wording is TBD (G-5). */
export const APPOINTMENT_BOOKED_TEMPLATE = "APPOINTMENT_BOOKED";
export const APPOINTMENT_CANCELLED_TEMPLATE = "APPOINTMENT_CANCELLED";

/** The fixed 409 message of V1.2 s.3. */
export const SLOT_TAKEN_MESSAGE = "This slot is no longer available";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
// A full ISO 8601 instant WITH an offset (Z or +hh:mm): a bare local time is refused because the server cannot know the zone.
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** The date part names a day that exists (a parser may roll 30 February over into March; that is refused here). */
function realCalendarDay(iso: string): boolean {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** The optional free-text reason. undefined = absent. Control characters and anything over 500 characters are refused. */
function reasonOf(v: unknown, errors: FieldError[]): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") {
    errors.push({ field: "reason", message: "The reason must be text." });
    return undefined;
  }
  const t = v.trim();
  if (t === "") return undefined;
  if (t.length > REASON_MAX_LENGTH || CONTROL.test(t)) {
    errors.push({ field: "reason", message: `The reason may have at most ${REASON_MAX_LENGTH} characters and no control characters.` });
    return undefined;
  }
  return t;
}

export interface BookingInput {
  doctorId: string;
  scheduledAt: Date;
  reason?: string;
}
export type BookingValidation = { ok: true; value: BookingInput } | { ok: false; errors: FieldError[] };

/**
 * G-1 default body: `doctorId`, `scheduledAt`, optional `reason`. Any other field (a patient id, a hospital id, a status ...) is a 400, never ignored and never read.
 * `scheduledAt` must be an ISO instant with an offset, on a whole minute (no seconds or fraction), and strictly after `now`.
 */
export function validateBooking(body: Record<string, unknown>, now: Date): BookingValidation {
  const errors: FieldError[] = [];
  for (const k of Object.keys(body)) {
    if (k !== "doctorId" && k !== "scheduledAt" && k !== "reason") errors.push({ field: k, message: "This field is not accepted." });
  }
  const doctorId = body.doctorId;
  if (!isUuid(doctorId)) errors.push({ field: "doctorId", message: "Choose a doctor." });

  let when: Date | null = null;
  const raw = body.scheduledAt;
  if (typeof raw !== "string" || !ISO_INSTANT.test(raw) || Number.isNaN(Date.parse(raw)) || !realCalendarDay(raw)) {
    errors.push({ field: "scheduledAt", message: "Use a date and time such as 2026-12-01T09:00:00Z." });
  } else {
    when = new Date(raw);
    if (when.getUTCSeconds() !== 0 || when.getUTCMilliseconds() !== 0) {
      errors.push({ field: "scheduledAt", message: "The time must be on a whole minute." });
      when = null;
    } else if (when.getTime() <= now.getTime()) {
      errors.push({ field: "scheduledAt", message: "Choose a time in the future." });
      when = null;
    }
  }
  const reason = reasonOf(body.reason, errors);
  if (errors.length > 0 || !when || !isUuid(doctorId)) return { ok: false, errors };
  return { ok: true, value: { doctorId: doctorId.toLowerCase(), scheduledAt: when, ...(reason !== undefined ? { reason } : {}) } };
}

export type CancelValidation = { ok: true; value: { reason?: string } } | { ok: false; errors: FieldError[] };
/** V1.2 s.4 body: only an optional `reason`. An empty body is fine. */
export function validateCancel(body: Record<string, unknown>): CancelValidation {
  const errors: FieldError[] = [];
  for (const k of Object.keys(body)) if (k !== "reason") errors.push({ field: k, message: "This field is not accepted." });
  const reason = reasonOf(body.reason, errors);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: reason !== undefined ? { reason } : {} };
}

/**
 * V1.2 s.4: allowed only when start - now >= 24 hours. Exactly 24:00:00 is allowed, 23:59:59 is not; a start in the past or already begun is never allowed
 * (it is below 24 hours, so one comparison covers all three).
 */
export const cancellationWindowOpen = (scheduledStartAt: Date, now: Date): boolean => scheduledStartAt.getTime() - now.getTime() >= CANCEL_MIN_LEAD_MS;

/** G-6: only BOOKED can be cancelled. */
export const isCancellable = (status: string): boolean => status === "BOOKED";
