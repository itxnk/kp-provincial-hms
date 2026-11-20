// Staff side: the signed-in doctor's OWN appointments at one hospital (assigned consultations). Authorizes `encounter.read_assigned` at that hospital (the
// matrix: "MO/Consultant: assigned consultations"; no new code). Only deployments of the caller are used, so a doctor can never list a colleague's patients.
// M06 imports no other module: the caller's deployments are injected. Patient names are added by the screen from M03 (name, age, gender only).
import type { Authorizer } from "@/shared/authorization";
import { ForbiddenError, ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { parseDoctorDayRange } from "../domain/doctor-day-range";
import { isUpcomingStatus, isWithinClinicTimes } from "../domain/schedule-impact";
import { localDayOf, localToUtc, addDays, type ScheduleSession, type SlotPolicy } from "../domain/schedule-rules";
import { listOpdSessions } from "../repository/schedule-repository";
import { listAppointmentsForDeployments, type DoctorAppointmentRow as StoredRow } from "../repository/appointment-repository";

/** A stored row plus `outsideClinicTimes`: still to come, but the doctor's CURRENT clinic times do not include it (the times changed after it was booked). */
export interface DoctorAppointmentRow extends StoredRow { outsideClinicTimes: boolean }
export const DOCTOR_APPOINTMENTS_PERMISSION = "encounter.read_assigned";
/** The most rows one answer lists. */
export const DOCTOR_APPOINTMENT_LIMIT = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The caller's own deployment ids at this hospital that count on `day` (answered by M01). */
export type FindOwnDeployments = (tx: SqlDb, userId: string, hospitalId: string, day: string) => Promise<string[]>;
export interface DoctorAppointmentsDeps { db: TxRunner; authorizer: Authorizer; slotPolicy: SlotPolicy; findOwnDeployments: FindOwnDeployments; now?: () => Date }
export interface DoctorAppointmentsResult { fromDay: string; toDay: string; appointments: DoctorAppointmentRow[] }

export async function listDoctorAppointments(deps: DoctorAppointmentsDeps, ctx: RequestContext, input: { hospitalId: string; from: string | null; to: string | null }): Promise<DoctorAppointmentsResult> {
  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const userId = ctx.principal.userId;
  if (!UUID.test(input.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  await deps.authorizer.require(ctx, DOCTOR_APPOINTMENTS_PERMISSION, { type: "HOSPITAL", hospitalId: input.hospitalId });
  const now = (deps.now ?? (() => new Date()))();
  const today = localDayOf(now, deps.slotPolicy);
  const range = parseDoctorDayRange(input.from, input.to, today);
  if (!range.ok) throw new ValidationError(range.errors[0]!.message, { field: range.errors[0]!.field, fieldErrors: Object.fromEntries(range.errors.map((e) => [e.field, [e.message]])) });
  return deps.db.transaction(async (tx) => {
    // A deployment counts if it is active on any day of the range's start or end (a doctor posted mid-range still sees the days they worked).
    const ids = [...new Set([...(await deps.findOwnDeployments(tx, userId, input.hospitalId, range.fromDay)), ...(await deps.findOwnDeployments(tx, userId, input.hospitalId, range.toDay))])];
    const stored = await listAppointmentsForDeployments(tx, input.hospitalId, ids, localToUtc(range.fromDay, "00:00", deps.slotPolicy), localToUtc(addDays(range.toDay, 1), "00:00", deps.slotPolicy), DOCTOR_APPOINTMENT_LIMIT);
    const sessions = new Map<string, ScheduleSession[]>();
    const upcoming = (a: StoredRow) => isUpcomingStatus(a.status) && Date.parse(a.scheduledStartAt) > now.getTime();
    for (const dep of new Set(stored.filter(upcoming).map((a) => a.staffDeploymentId))) sessions.set(dep, await listOpdSessions(tx, dep));
    const appointments = stored.map((a) => {
      const s = sessions.get(a.staffDeploymentId);
      return { ...a, outsideClinicTimes: upcoming(a) && s !== undefined && !isWithinClinicTimes(s, new Date(a.scheduledStartAt), deps.slotPolicy) };
    });
    return { fromDay: range.fromDay, toDay: range.toDay, appointments };
  });
}
