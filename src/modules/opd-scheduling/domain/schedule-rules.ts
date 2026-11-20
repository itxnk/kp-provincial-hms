// C-6 (D-79, PROPOSED): pure rules for turning a doctor's weekly OPD sessions into bookable slots. No database, no framework.
// A session is "Monday 09:00 to 13:00, from 2026-01-01"; a slot is one consultation start inside it. Nothing here is clinical policy: the slot length and the
// hospital's clock offset are settings (D-79), and capacity per slot is exactly ONE patient (the unique slot index in the database enforces it).
// Session times are the hospital's LOCAL clock (Data Dictionary: "Start time local to hospital"); slots leave here as UTC instants.

export interface SlotPolicy {
  /** Length of one consultation slot in minutes. */
  slotMinutes: number;
  /** Local time = UTC + this many minutes (Pakistan: +300, no daylight saving). The hospital's own zone is an open decision (D-34), so it is one setting. */
  utcOffsetMinutes: number;
  /** false (default): a doctor with NO schedule rows can still be booked at any future minute, as in PD-5. true: no schedule means no booking. */
  requireSchedule: boolean;
}
export const DEFAULT_SLOT_POLICY: SlotPolicy = { slotMinutes: 15, utcOffsetMinutes: 300, requireSchedule: false };
/** The longest range one slot request may cover. */
export const MAX_SLOT_RANGE_DAYS = 14;

/** One weekly session as read from DoctorSchedule (times as "HH:MM:SS", dates as "YYYY-MM-DD"). */
export interface ScheduleSession {
  dayOfWeek: number; // 1 = Monday .. 7 = Sunday
  startTime: string;
  endTime: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

function intSetting(env: Record<string, string | undefined>, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === "") return fallback;
  if (!/^-?\d{1,5}$/.test(raw)) throw new Error(`${name} must be a whole number`);
  const n = Number(raw);
  if (n < min || n > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return n;
}

/** Reads OPD_SLOT_MINUTES (5-120, default 15), OPD_UTC_OFFSET_MINUTES (-720 to 840, default 300) and OPD_REQUIRE_SCHEDULE (true/false, default false). A bad value throws; the message names the setting, never a value. */
export function loadSlotPolicy(env: Record<string, string | undefined> = process.env): SlotPolicy {
  const slotMinutes = intSetting(env, "OPD_SLOT_MINUTES", DEFAULT_SLOT_POLICY.slotMinutes, 5, 120);
  if (1440 % slotMinutes !== 0) throw new Error("OPD_SLOT_MINUTES must divide a day (1440 minutes) evenly");
  const utcOffsetMinutes = intSetting(env, "OPD_UTC_OFFSET_MINUTES", DEFAULT_SLOT_POLICY.utcOffsetMinutes, -720, 840);
  const req = env.OPD_REQUIRE_SCHEDULE?.trim().toLowerCase();
  if (req !== undefined && req !== "" && req !== "true" && req !== "false") throw new Error("OPD_REQUIRE_SCHEDULE must be true or false");
  return { slotMinutes, utcOffsetMinutes, requireSchedule: req === "true" };
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** "YYYY-MM-DD" is a real calendar day. */
export function isCalendarDay(v: string): boolean {
  const m = DAY.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === v;
}
export function addDays(day: string, n: number): string {
  const m = DAY.exec(day)!;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n)).toISOString().slice(0, 10);
}
/** Whole days from `a` to `b` (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
/** 1 = Monday .. 7 = Sunday. */
export function isoDayOfWeek(day: string): number {
  const d = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return d === 0 ? 7 : d;
}

/** The hospital's local calendar day of an instant. */
export function localDayOf(at: Date, policy: Pick<SlotPolicy, "utcOffsetMinutes">): string {
  return new Date(at.getTime() + policy.utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}
/** The UTC instant of a local day and "HH:MM[:SS]" clock time. */
export function localToUtc(day: string, clock: string, policy: Pick<SlotPolicy, "utcOffsetMinutes">): Date {
  const [h = "0", m = "0", s = "0"] = clock.split(":");
  return new Date(Date.parse(`${day}T00:00:00Z`) + (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 - policy.utcOffsetMinutes * 60_000);
}

const minutesOf = (clock: string): number => {
  const [h = "0", m = "0", s = "0"] = clock.split(":");
  return Number(h) * 60 + Number(m) + Number(s) / 60;
};

/** Every slot start (UTC) of one LOCAL day, sorted, no duplicates (two overlapping sessions never give the same start twice). A slot must END inside its session. */
export function slotStartsForDay(sessions: readonly ScheduleSession[], day: string, policy: SlotPolicy): Date[] {
  if (!isCalendarDay(day)) return [];
  const dow = isoDayOfWeek(day);
  const out = new Map<number, Date>();
  for (const s of sessions) {
    if (s.dayOfWeek !== dow || s.effectiveFrom > day || (s.effectiveTo !== null && s.effectiveTo < day)) continue;
    const start = minutesOf(s.startTime);
    const end = minutesOf(s.endTime);
    for (let t = start; t + policy.slotMinutes <= end + 1e-9; t += policy.slotMinutes) {
      const at = localToUtc(day, `${Math.floor(t / 60)}:${Math.round(t % 60)}:00`, policy);
      out.set(at.getTime(), at);
    }
  }
  return [...out.values()].sort((a, b) => a.getTime() - b.getTime());
}

/** Slot starts for local days fromDay..toDay inclusive. */
export function slotStartsBetween(sessions: readonly ScheduleSession[], fromDay: string, toDay: string, policy: SlotPolicy): Date[] {
  const out: Date[] = [];
  for (let d = fromDay, i = 0; d <= toDay && i <= MAX_SLOT_RANGE_DAYS + 1; d = addDays(d, 1), i++) out.push(...slotStartsForDay(sessions, d, policy));
  return out;
}

/** Is `at` exactly one of the doctor's slot starts? */
export function isSlotStart(sessions: readonly ScheduleSession[], at: Date, policy: SlotPolicy): boolean {
  const t = at.getTime();
  return slotStartsForDay(sessions, localDayOf(at, policy), policy).some((s) => s.getTime() === t);
}

export interface FieldError {
  field: string;
  message: string;
}
export type SlotRange = { ok: true; fromDay: string; toDay: string } | { ok: false; errors: FieldError[] };
/**
 * The `from` and `to` of a slots request (local days "YYYY-MM-DD"). `from` defaults to today, `to` to from + 6 days. `to` may not precede `from` and the range
 * may not exceed 14 days (MAX_SLOT_RANGE_DAYS). A day before today is refused: there is nothing to book in the past.
 */
export function parseSlotRange(from: string | null, to: string | null, now: Date, policy: Pick<SlotPolicy, "utcOffsetMinutes">): SlotRange {
  const errors: FieldError[] = [];
  const today = localDayOf(now, policy);
  if (from !== null && !isCalendarDay(from)) errors.push({ field: "from", message: "Use a date such as 2026-12-01." });
  if (to !== null && !isCalendarDay(to)) errors.push({ field: "to", message: "Use a date such as 2026-12-01." });
  if (errors.length > 0) return { ok: false, errors };
  const fromDay = from ?? today;
  const toDay = to ?? addDays(fromDay, 6);
  if (fromDay < today) errors.push({ field: "from", message: "Choose today or a later day." });
  if (toDay < fromDay) errors.push({ field: "to", message: "The end day cannot be before the start day." });
  else if (daysBetween(fromDay, toDay) + 1 > MAX_SLOT_RANGE_DAYS) errors.push({ field: "to", message: `Ask for at most ${MAX_SLOT_RANGE_DAYS} days at a time.` });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, fromDay, toDay };
}

export const NOT_OFFERED_MESSAGE = "The doctor does not see patients at this time.";
