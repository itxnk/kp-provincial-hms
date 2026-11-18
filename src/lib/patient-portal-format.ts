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
