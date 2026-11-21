// Staff side of C-6: pure rules for a hospital admin's weekly clinic-time edit. No database, no framework.
// One edit REPLACES a doctor's whole weekly OPD timetable from a start day on. Times are the hospital's local clock ("HH:MM").
import { isCalendarDay, type FieldError } from "./schedule-rules";

export interface SessionInput { dayOfWeek: number; startTime: string; endTime: string }
/** Most sessions one timetable may hold (7 days x 4 sessions). */
export const MAX_SESSIONS = 28;
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMinutes = (c: string): number => Number(c.slice(0, 2)) * 60 + Number(c.slice(3, 5));

export type SessionsCheck = { ok: true; sessions: SessionInput[] } | { ok: false; errors: FieldError[] };

/** Checks the sessions of one timetable: real days (1-7), "HH:MM" times, end after start, no two sessions of a day overlapping. Returns them sorted by day then start. */
export function validateSessions(raw: unknown, slotMinutes: number): SessionsCheck {
  if (!Array.isArray(raw)) return { ok: false, errors: [{ field: "sessions", message: "Send a list of sessions." }] };
  if (raw.length > MAX_SESSIONS) return { ok: false, errors: [{ field: "sessions", message: `At most ${MAX_SESSIONS} sessions.` }] };
  const errors: FieldError[] = [];
  const out: SessionInput[] = [];
  raw.forEach((r, i) => {
    const f = `sessions[${i}]`;
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const day = o.dayOfWeek, s = o.startTime, e = o.endTime;
    if (typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 7) { errors.push({ field: `${f}.dayOfWeek`, message: "Choose a day from Monday to Sunday." }); return; }
    if (typeof s !== "string" || !CLOCK.test(s)) { errors.push({ field: `${f}.startTime`, message: "Use a time such as 09:00." }); return; }
    if (typeof e !== "string" || !CLOCK.test(e)) { errors.push({ field: `${f}.endTime`, message: "Use a time such as 13:00." }); return; }
    if (toMinutes(e) <= toMinutes(s)) { errors.push({ field: `${f}.endTime`, message: "The end must be after the start." }); return; }
    if (toMinutes(e) - toMinutes(s) < slotMinutes) { errors.push({ field: `${f}.endTime`, message: `A session must be at least ${slotMinutes} minutes long.` }); return; }
    out.push({ dayOfWeek: day, startTime: s, endTime: e });
  });
  if (errors.length > 0) return { ok: false, errors };
  out.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  for (let i = 1; i < out.length; i++) {
    const p = out[i - 1]!, c = out[i]!;
    if (p.dayOfWeek === c.dayOfWeek && toMinutes(c.startTime) < toMinutes(p.endTime)) {
      return { ok: false, errors: [{ field: "sessions", message: "Two sessions on the same day overlap." }] };
    }
  }
  return { ok: true, sessions: out };
}

/** The first day the new timetable applies: today or a later real day, at most one year ahead. */
export function validateEffectiveFrom(value: unknown, today: string): { ok: true; day: string } | { ok: false; error: FieldError } {
  if (typeof value !== "string" || !isCalendarDay(value)) return { ok: false, error: { field: "effectiveFrom", message: "Use a date such as 2026-12-01." } };
  if (value < today) return { ok: false, error: { field: "effectiveFrom", message: "Choose today or a later day." } };
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + 366 * 86_400_000).toISOString().slice(0, 10);
  if (value > limit) return { ok: false, error: { field: "effectiveFrom", message: "Choose a day within the next year." } };
  return { ok: true, day: value };
}
