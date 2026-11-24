// Pure helpers for the staff "clinic times" screens: reading the weekly form, and showing a timetable. No React, no database.
import { compareCodeUnits } from "@/shared/compare";
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const SESSIONS_PER_DAY = 2;
export interface FormSession { dayOfWeek: number; startTime: string; endTime: string }

/** Reads fields `d{day}_{n}_start` / `d{day}_{n}_end` (day 1-7, n 1-2). A pair left empty is no session; half a pair is an error shown against that field. */
export function sessionsFromForm(get: (name: string) => string): { sessions: FormSession[]; errors: Record<string, string[]> } {
  const sessions: FormSession[] = [];
  const errors: Record<string, string[]> = {};
  for (let day = 1; day <= 7; day++) {
    for (let n = 1; n <= SESSIONS_PER_DAY; n++) {
      const start = get(`d${day}_${n}_start`).trim();
      const end = get(`d${day}_${n}_end`).trim();
      if (!start && !end) continue;
      if (!start || !end) { errors[`${DAY_NAMES[day - 1]} session ${n}`] = ["Give both a start and an end time, or leave both empty."]; continue; }
      sessions.push({ dayOfWeek: day, startTime: start, endTime: end });
    }
  }
  return { sessions, errors };
}

const hm = (t: string) => t.slice(0, 5);
export interface TimetableRow { dayOfWeek: number; startTime: string; endTime: string; effectiveFrom: string; effectiveTo: string | null }

/** "Mon 09:00-12:00, 14:00-16:00 · Wed 09:00-12:00". Empty list -> "No clinic times". */
export function summarizeTimetable(rows: readonly Pick<TimetableRow, "dayOfWeek" | "startTime" | "endTime">[]): string {
  if (rows.length === 0) return "No clinic times";
  const byDay = new Map<number, string[]>();
  for (const r of [...rows].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))) {
    byDay.set(r.dayOfWeek, [...(byDay.get(r.dayOfWeek) ?? []), `${hm(r.startTime)}-${hm(r.endTime)}`]);
  }
  return [...byDay.entries()].map(([d, t]) => `${DAY_NAMES[d - 1]!.slice(0, 3)} ${t.join(", ")}`).join(" · ");
}

/** The timetable in force on `today`; when none is yet (it starts later), the earliest one that is coming. Rows of older timetables are left out. */
export function currentTimetable<T extends TimetableRow>(rows: readonly T[], today: string): T[] {
  const now = rows.filter((r) => r.effectiveFrom <= today && (r.effectiveTo === null || r.effectiveTo >= today));
  if (now.length > 0) return now;
  const future = rows.filter((r) => r.effectiveFrom > today);
  if (future.length === 0) return [];
  const first = future.map((r) => r.effectiveFrom).sort(compareCodeUnits)[0]!;
  return future.filter((r) => r.effectiveFrom === first);
}

/** What the admin is shown when a change would leave booked appointments outside the new times. */
export interface OutsideWarning {
  status: "needs_confirmation";
  count: number;
  /** Fingerprint of exactly these appointments; posted back by the confirm button. */
  digest: string;
  shown: { day: string; time: string; patient: string }[];
  more: number;
}
export const OUTSIDE_LIST_LIMIT = 20;

/** Builds the warning: dates (hospital local) and patient names, at most OUTSIDE_LIST_LIMIT lines and a count of the rest. Names come from the caller. */
export function describeOutside(
  affected: readonly { patientId: string; scheduledStartAt: string }[], digest: string, nameOf: (patientId: string) => string | undefined, offsetMinutes: number,
): OutsideWarning {
  const local = (iso: string) => new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString();
  const shown = affected.slice(0, OUTSIDE_LIST_LIMIT).map((a) => ({ day: local(a.scheduledStartAt).slice(0, 10), time: local(a.scheduledStartAt).slice(11, 16), patient: nameOf(a.patientId) ?? "Unknown patient" }));
  return { status: "needs_confirmation", count: affected.length, digest, shown, more: Math.max(0, affected.length - shown.length) };
}
