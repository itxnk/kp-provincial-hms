// Staff side of C-6: a hospital admin sets one doctor's weekly clinic times. validate -> authorize (`schedule.local.manage` at THIS hospital) -> one transaction
// (lock, replace the timetable, audit, outbox). M06 imports no other module: finding the doctor's deployment is injected (wired in the staff action).
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer } from "@/shared/authorization";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { OPD_SCHEDULE_UPDATED } from "../events";
import { validateEffectiveFrom, validateSessions } from "../domain/schedule-edit-rules";
import { appointmentsLeftOutside, isDigest, outsideDigest, timetableAfterEdit } from "../domain/schedule-impact";
import { localDayOf, localToUtc, type SlotPolicy } from "../domain/schedule-rules";
import { listUpcomingForDeployment, type UpcomingAppointment } from "../repository/appointment-repository";
import { listOpdSessions, lockDeploymentSchedule, replaceOpdTimetable } from "../repository/schedule-repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SCHEDULE_PERMISSION = "schedule.local.manage";

/** The deployment a timetable belongs to: active at this hospital and posted to a department (answered by M01). null = not such a deployment. */
export type FindClinicDeployment = (tx: SqlDb, hospitalId: string, staffDeploymentId: string, day: string) => Promise<{ hospitalDepartmentId: string } | null>;
export interface SetScheduleDeps { db: TxRunner; authorizer: Authorizer; slotPolicy: SlotPolicy; findDeployment: FindClinicDeployment; now?: () => Date }
/**
 * `confirmOutside` is the fingerprint (`digest`) of the appointments the admin was warned about. Without the matching fingerprint, a change that leaves booked
 * appointments outside the new times is refused and nothing is written. Confirming never cancels anything.
 */
export interface SetScheduleInput { hospitalId: string; staffDeploymentId: string; effectiveFrom: string | null; sessions: unknown; confirmOutside?: string | null }

/** Thrown (nothing written) when the new times would leave booked appointments outside the clinic and the admin has not confirmed exactly that set. */
export class ClinicTimesNeedConfirmationError extends ConflictError {
  constructor(readonly affected: readonly UpcomingAppointment[], readonly digest: string) {
    super(`${affected.length} booked appointment(s) fall outside the new clinic times`);
  }
}

export async function setDoctorWeeklySchedule(deps: SetScheduleDeps, ctx: RequestContext, input: SetScheduleInput): Promise<{ sessions: number; version: number; effectiveFrom: string; flaggedAppointments: number }> {
  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  const actor = ctx.principal.userId;
  if (!UUID.test(input.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  if (!UUID.test(input.staffDeploymentId)) throw new ValidationError("Doctor is not valid", { field: "staffDeploymentId" });
  await deps.authorizer.require(ctx, SCHEDULE_PERMISSION, { type: "HOSPITAL", hospitalId: input.hospitalId });

  const today = localDayOf((deps.now ?? (() => new Date()))(), deps.slotPolicy);
  const from = validateEffectiveFrom(input.effectiveFrom ?? today, today);
  if (!from.ok) throw new ValidationError(from.error.message, { field: from.error.field });
  const checked = validateSessions(input.sessions, deps.slotPolicy.slotMinutes);
  if (!checked.ok) {
    const first = checked.errors[0]!;
    throw new ValidationError(first.message, { field: first.field, fieldErrors: Object.fromEntries(checked.errors.map((e) => [e.field, [e.message]])) });
  }

  return deps.db.transaction(async (tx) => {
    const target = await deps.findDeployment(tx, input.hospitalId, input.staffDeploymentId, today);
    if (!target) throw new NotFoundError("Doctor not found");
    await lockDeploymentSchedule(tx, input.staffDeploymentId);
    // Who would be left outside? Read after the lock, before any write, so a refusal leaves everything as it was.
    const now = (deps.now ?? (() => new Date()))();
    const before = await listOpdSessions(tx, input.staffDeploymentId);
    const after = timetableAfterEdit(before, from.day, checked.sessions);
    const upcoming = await listUpcomingForDeployment(tx, input.hospitalId, input.staffDeploymentId, now, localToUtc(from.day, "00:00", deps.slotPolicy));
    const outside = appointmentsLeftOutside(upcoming, before, after, from.day, deps.slotPolicy);
    const digest = outsideDigest(outside.map((a) => a.opdAppointmentId));
    if (outside.length > 0 && !(isDigest(input.confirmOutside) && input.confirmOutside === digest)) throw new ClinicTimesNeedConfirmationError(outside, digest);
    const { version } = await replaceOpdTimetable(tx, {
      hospitalId: input.hospitalId, staffDeploymentId: input.staffDeploymentId, hospitalDepartmentId: target.hospitalDepartmentId, from: from.day, actorId: actor,
      sessions: checked.sessions.map((s) => ({ id: randomUUID(), ...s })),
    });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL", hospitalId: input.hospitalId, actionCode: OPD_SCHEDULE_UPDATED, resourceType: "DoctorSchedule", resourceId: input.staffDeploymentId, outcome: "SUCCESS",
        changeSummary: { effectiveFrom: from.day, sessions: checked.sessions.length, version, outsideAppointments: outside.length },
      },
      outbox: { scopeType: "HOSPITAL", hospitalId: input.hospitalId, aggregateType: "DoctorSchedule", aggregateId: input.staffDeploymentId, eventType: OPD_SCHEDULE_UPDATED, payload: { effectiveFrom: from.day, sessions: checked.sessions.length, version, outsideAppointments: outside.length } },
    });
    return { sessions: checked.sessions.length, version, effectiveFrom: from.day, flaggedAppointments: outside.length };
  });
}
