// C-6 (D-79): the patient-facing availability reads of M06. No permission check: a patient may see which doctors take bookings and when they are free.
// Names (doctor, department, hospital) are added by the portal layer from M01 and M02's public queries; this module returns ids and times only.
import type { SqlDb } from "@/shared/sql";
import { addDays, isSlotStart, localToUtc, slotStartsBetween, type SlotPolicy } from "../domain/schedule-rules";
import { listHeldStarts, listOpdSessions, listSchedulableDeployments, type SchedulableDeployment } from "../repository/schedule-repository";

export type { SchedulableDeployment };
export { listSchedulableDeployments };

export interface FreeSlot {
  /** ISO instant, UTC, whole minute. */
  startsAt: string;
  endsAt: string;
}

/** Free slots of one deployment for the local days fromDay..toDay: every slot of its sessions, minus the ones already held, minus any that has already started. */
export async function listFreeSlots(db: SqlDb, input: { staffDeploymentId: string; fromDay: string; toDay: string }, now: Date, policy: SlotPolicy): Promise<FreeSlot[]> {
  const sessions = await listOpdSessions(db, input.staffDeploymentId);
  if (sessions.length === 0) return [];
  const all = slotStartsBetween(sessions, input.fromDay, input.toDay, policy);
  if (all.length === 0) return [];
  const held = new Set(await listHeldStarts(db, input.staffDeploymentId, localToUtc(input.fromDay, "00:00", policy), localToUtc(addDays(input.toDay, 1), "00:00", policy)));
  return all
    .filter((s) => s.getTime() > now.getTime() && !held.has(s.getTime()))
    .map((s) => ({ startsAt: s.toISOString().replace(".000Z", "Z"), endsAt: new Date(s.getTime() + policy.slotMinutes * 60_000).toISOString().replace(".000Z", "Z") }));
}

/**
 * Does the doctor offer a consultation that starts at `at`?
 *  OFFERED      the time is exactly one of the doctor's slot starts;
 *  NOT_OFFERED  the doctor has OPD sessions but not at this time (also: not on a slot boundary);
 *  NO_SCHEDULE  the deployment has no OPD session at all (PD-5 behaviour: the booking command decides, by `requireSchedule`).
 * Whether the slot is still free is NOT decided here: the unique index does that at insert time, so two patients can never both win.
 */
export async function checkOfferedSlot(db: SqlDb, staffDeploymentId: string, at: Date, policy: SlotPolicy): Promise<"OFFERED" | "NOT_OFFERED" | "NO_SCHEDULE"> {
  const sessions = await listOpdSessions(db, staffDeploymentId);
  if (sessions.length === 0) return "NO_SCHEDULE";
  return isSlotStart(sessions, at, policy) ? "OFFERED" : "NOT_OFFERED";
}
