// Pure helpers for the patient screens: dates, labels, the booking time, the 24-hour hint. No React, no browser objects other than Date.
const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: string): boolean => UUID.test(v.trim());

/** "LAB_REPORT" -> "Lab report". */
export function titleCase(code: string): string {
  const s = code.replace(/[_-]+/g, " ").trim().toLowerCase();
  return s === "" ? "" : s.charAt(0).toUpperCase() + s.slice(1);
}

const valid = (iso: string): Date | null => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d; };
export function fmtDate(iso: string | null | undefined): string {
  const d = iso ? valid(iso) : null;
  return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
}
export function fmtTime(iso: string | null | undefined): string {
  const d = iso ? valid(iso) : null;
  return d ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }) : "—";
}
export function fmtDateTime(iso: string | null | undefined): string {
  const d = iso ? valid(iso) : null;
  return d ? `${fmtDate(iso)}, ${fmtTime(iso)}` : "—";
}

/** Local date ("YYYY-MM-DD") and time ("HH:MM") from the form -> an ISO instant with Z. null when either is not a real moment. */
export function toScheduledAt(date: string, time: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || !t) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), h = Number(t[1]), mi = Number(t[2]);
  const dt = new Date(y, mo - 1, d, h, mi, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || dt.getHours() !== h || dt.getMinutes() !== mi) return null;
  return dt.toISOString();
}

/** Today as "YYYY-MM-DD" in the viewer's zone (the `min` of the date input). */
export function todayInput(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Only a hint: the server decides (V1.2 s.4, 24 hours before the start, server time). */
export function cancelWindowOpen(scheduledAt: string, now: Date = new Date()): boolean {
  const d = valid(scheduledAt);
  return d !== null && d.getTime() - now.getTime() >= DAY_MS;
}

export function waitText(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  return s < 60 ? `${s} second${s === 1 ? "" : "s"}` : `${Math.ceil(s / 60)} minute${Math.ceil(s / 60) === 1 ? "" : "s"}`;
}

export type Tone = "ok" | "warn" | "bad" | "info" | "muted";
export function statusTone(status: string): Tone {
  switch (status.toLowerCase()) {
    case "booked": case "confirmed": case "signed": return "info";
    case "completed": case "dispensed": return "ok";
    case "cancelled": case "no_show": return "bad";
    case "partially_dispensed": case "arrived": return "warn";
    default: return "muted";
  }
}

/** Slots grouped by the viewer's calendar day, in time order, for the booking screen. A day with no slot does not appear. */
export function groupSlotsByDay<T extends { startsAt: string }>(slots: readonly T[]): { day: string; label: string; slots: T[] }[] {
  const sorted = [...slots].filter((s) => valid(s.startsAt) !== null).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const out: { day: string; label: string; slots: T[] }[] = [];
  for (const s of sorted) {
    const day = todayInput(new Date(s.startsAt));
    const last = out[out.length - 1];
    if (last && last.day === day) last.slots.push(s);
    else out.push({ day, label: fmtDate(s.startsAt), slots: [s] });
  }
  return out;
}

/** "YYYY-MM-DD" plus n days (calendar arithmetic, no zone). */
export function addDaysInput(day: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n)).toISOString().slice(0, 10);
}

// ---- Booking cascade (hospital -> department -> doctor), built from the bookable-doctors list. Only places that really have a bookable doctor appear. ----
interface Placed { id: string; fullName: string; hospital: { id: string; name: string }; department: { id: string; name: string } }
export interface PlaceOption { id: string; name: string }
const byName = (a: PlaceOption, b: PlaceOption) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

/** Distinct hospitals that have at least one bookable doctor. */
export function hospitalOptions(doctors: readonly Placed[]): PlaceOption[] {
  return [...new Map(doctors.map((d) => [d.hospital.id, { id: d.hospital.id, name: d.hospital.name }])).values()].sort(byName);
}
/** Distinct departments of one hospital that have at least one bookable doctor. Empty until a hospital is chosen. */
export function departmentOptions(doctors: readonly Placed[], hospitalId: string): PlaceOption[] {
  if (!hospitalId) return [];
  return [...new Map(doctors.filter((d) => d.hospital.id === hospitalId).map((d) => [d.department.id, { id: d.department.id, name: d.department.name }])).values()].sort(byName);
}
/** The doctors of one department of one hospital. Empty until both are chosen. */
export function doctorOptions<T extends Placed>(doctors: readonly T[], hospitalId: string, departmentId: string): T[] {
  if (!hospitalId || !departmentId) return [];
  return doctors.filter((d) => d.hospital.id === hospitalId && d.department.id === departmentId).sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id));
}
/** "Sat, 21 Nov" for a "YYYY-MM-DD" day (calendar label, no zone shift). */
export function fmtDayChip(day: string): string {
  const d = valid(`${day}T12:00:00`);
  return d ? d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : day;
}
