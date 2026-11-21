// Pure rule for the day range of a doctor's appointment list (hospital local days). Unlike the patient's slot range, past days are allowed: a doctor looks back too.
import { addDays, daysBetween, isCalendarDay, type FieldError } from "./schedule-rules";

/** The longest range one list may cover. */
export const MAX_DOCTOR_RANGE_DAYS = 14;
export type DoctorDayRange = { ok: true; fromDay: string; toDay: string } | { ok: false; errors: FieldError[] };

/** `from` defaults to today, `to` to from + 6 days. `to` may not precede `from`; at most 14 days. */
export function parseDoctorDayRange(from: string | null, to: string | null, today: string): DoctorDayRange {
  const errors: FieldError[] = [];
  if (from !== null && !isCalendarDay(from)) errors.push({ field: "from", message: "Use a date such as 2026-12-01." });
  if (to !== null && !isCalendarDay(to)) errors.push({ field: "to", message: "Use a date such as 2026-12-01." });
  if (errors.length > 0) return { ok: false, errors };
  const fromDay = from ?? today;
  const toDay = to ?? addDays(fromDay, 6);
  if (toDay < fromDay) errors.push({ field: "to", message: "The end day cannot be before the start day." });
  else if (daysBetween(fromDay, toDay) + 1 > MAX_DOCTOR_RANGE_DAYS) errors.push({ field: "to", message: `Ask for at most ${MAX_DOCTOR_RANGE_DAYS} days at a time.` });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, fromDay, toDay };
}
