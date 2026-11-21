// Pure helpers for the doctor's appointment screen. No React, no database.
export const GENDER_LABELS: Record<string, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
export const genderLabel = (code: string | null): string => (code ? GENDER_LABELS[code.toUpperCase()] ?? "—" : "—");

/** Whole years on `today` ("YYYY-MM-DD") for a date of birth; null for a missing, malformed or future date. */
export function ageOn(dateOfBirth: string | null, today: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth ?? "");
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!d || !t) return null;
  let age = Number(t[1]) - Number(d[1]);
  if (Number(t[2]) < Number(d[2]) || (Number(t[2]) === Number(d[2]) && Number(t[3]) < Number(d[3]))) age--;
  return age >= 0 && age < 150 ? age : null;
}

/** The hospital's local clock "HH:MM" of an instant, given the offset in minutes (Pakistan +300). */
export const localClock = (iso: string, offsetMinutes: number): string => new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString().slice(11, 16);
export const localDay = (iso: string, offsetMinutes: number): string => new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString().slice(0, 10);

/** Rows grouped by hospital-local day, each group in time order; an empty day does not appear. */
export function groupByLocalDay<T extends { scheduledStartAt: string }>(rows: readonly T[], offsetMinutes: number): { day: string; rows: T[] }[] {
  const out: { day: string; rows: T[] }[] = [];
  for (const r of [...rows].sort((a, b) => Date.parse(a.scheduledStartAt) - Date.parse(b.scheduledStartAt))) {
    const day = localDay(r.scheduledStartAt, offsetMinutes);
    const last = out[out.length - 1];
    if (last && last.day === day) last.rows.push(r);
    else out.push({ day, rows: [r] });
  }
  return out;
}
