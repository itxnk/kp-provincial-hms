// Pure rules for "which booked appointments does a clinic-times change leave outside the clinic?". No database, no framework.
// A booked appointment is OUTSIDE the clinic times when its start is not one of the doctor's slot starts. Only appointments still to come count
// (BOOKED or CONFIRMED, start after now). Nothing here cancels or moves anything: it only tells people.
import { createHash } from "node:crypto";
import { compareCodeUnits } from "@/shared/compare";
import type { SessionInput } from "./schedule-edit-rules";
import { addDays, isSlotStart, localDayOf, type ScheduleSession, type SlotPolicy } from "./schedule-rules";

/** Statuses of an appointment whose patient is still expected (the others are over, cancelled or moved). */
export const UPCOMING_STATUSES = ["BOOKED", "CONFIRMED"] as const;
export const isUpcomingStatus = (status: string): boolean => (UPCOMING_STATUSES as readonly string[]).includes(status);

/**
 * The doctor's sessions as they stand AFTER one edit. Mirrors `replaceOpdTimetable`: rows that start on or after `from` are dropped, rows that started earlier
 * and are still open are closed the day before, older rows stay, and the new sessions start on `from`.
 */
export function timetableAfterEdit(existing: readonly ScheduleSession[], from: string, sessions: readonly SessionInput[]): ScheduleSession[] {
  const kept = existing
    .filter((s) => s.effectiveFrom < from)
    .map((s) => (s.effectiveTo === null || s.effectiveTo >= from ? { ...s, effectiveTo: addDays(from, -1) } : s));
  return [...kept, ...sessions.map((s) => ({ dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, effectiveFrom: from, effectiveTo: null }))];
}

/**
 * Does the doctor sit at `at`? A doctor with NO session rows at all follows the booking rule: bookable anywhere unless `requireSchedule` is on. This is the same
 * answer `bookOwnAppointment` gives, so a screen and the booking rule never disagree about one time.
 */
export function isWithinClinicTimes(sessions: readonly ScheduleSession[], at: Date, policy: SlotPolicy): boolean {
  if (sessions.length === 0) return !policy.requireSchedule;
  return isSlotStart(sessions, at, policy);
}

/**
 * The appointments that this edit pushes outside the clinic: on or after the new start day `from`, inside the clinic times today and outside them after the
 * edit. An appointment that was already outside before is not counted again (it is already flagged for the doctor). Returned in time order.
 */
export function appointmentsLeftOutside<T extends { scheduledStartAt: string; opdAppointmentId: string }>(
  appointments: readonly T[], before: readonly ScheduleSession[], after: readonly ScheduleSession[], from: string, policy: SlotPolicy,
): T[] {
  return appointments
    .filter((a) => {
      const at = new Date(a.scheduledStartAt);
      return localDayOf(at, policy) >= from && isWithinClinicTimes(before, at, policy) && !isWithinClinicTimes(after, at, policy);
    })
    .sort((a, b) => Date.parse(a.scheduledStartAt) - Date.parse(b.scheduledStartAt) || a.opdAppointmentId.localeCompare(b.opdAppointmentId));
}

/**
 * A short fingerprint of exactly which appointments an edit leaves outside. The admin confirms THIS set: if one more patient books, or another admin changes the
 * times, the fingerprint changes and the confirmation no longer counts (the admin is warned again).
 */
export function outsideDigest(appointmentIds: readonly string[]): string {
  return createHash("sha256").update([...appointmentIds].sort(compareCodeUnits).join(",")).digest("hex").slice(0, 16);
}
export const isDigest = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{16}$/.test(v);
