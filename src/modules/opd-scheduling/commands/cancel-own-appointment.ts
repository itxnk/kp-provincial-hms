// PD-5 (API-07, V1.2 s.4, D-72): a patient cancels one of their own appointments. Order of answers, fixed by V1.2 s.4: not yours (or missing) -> 404; not
// BOOKED -> 409 (this covers "already cancelled"); fewer than 24 hours before the start, or already started or past -> 409. On success: status CANCELLED,
// cancelledAt = now, the optional reason saved, the slot free again (the partial unique index ignores CANCELLED rows), audit, outbox and an in-app notice,
// all in one commit. The row is locked first, so two parallel cancels give one success and one 409. The row is never deleted.
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { OPD_APPOINTMENT_CANCELLED } from "../events";
import { APPOINTMENT_CANCELLED_TEMPLATE, cancellationWindowOpen, isCancellable, isUuid, validateCancel, type FieldError } from "../domain/booking-rules";
import { deterministicUuid } from "../domain/derived-ids";
import { lockPatientAppointment, markAppointmentCancelled } from "../repository/appointment-repository";
import { toOwnAppointment, type OwnAppointment } from "../queries/own-appointments";
import type { NotifyFn } from "./book-own-appointment";

export interface CancelDeps {
  db: TxRunner;
  notify: NotifyFn;
  now?: () => Date;
}
export interface CancelInput {
  /** From the verified session ONLY. */
  patientId: string;
  /** The path segment, untrusted. */
  appointmentId: string;
  body: Record<string, unknown>;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export type CancelResult =
  | { ok: true; appointment: OwnAppointment }
  | { ok: false; code: "VALIDATION"; errors: FieldError[] }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "NOT_CANCELLABLE_STATUS" }
  | { ok: false; code: "CANCELLATION_WINDOW_CLOSED" };

export async function cancelOwnAppointment(deps: CancelDeps, input: CancelInput): Promise<CancelResult> {
  const v = validateCancel(input.body);
  if (!v.ok) return { ok: false, code: "VALIDATION", errors: v.errors };
  if (!isUuid(input.appointmentId) || !isUuid(input.patientId)) return { ok: false, code: "NOT_FOUND" };
  const appointmentId = input.appointmentId.toLowerCase();
  const now = (deps.now ?? (() => new Date()))();
  const ctx: RequestContext = {
    principal: { kind: "PATIENT", userId: null, sessionVersion: null },
    activeHospitalId: null,
    correlationId: input.correlationId,
    client: { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null },
  };

  return deps.db.transaction(async (tx: SqlDb): Promise<CancelResult> => {
    const current = await lockPatientAppointment(tx, input.patientId, appointmentId);
    if (!current) return { ok: false, code: "NOT_FOUND" };
    if (!isCancellable(current.status)) return { ok: false, code: "NOT_CANCELLABLE_STATUS" };
    if (!cancellationWindowOpen(new Date(current.scheduledStartAt), now)) return { ok: false, code: "CANCELLATION_WINDOW_CLOSED" };

    const row = await markAppointmentCancelled(tx, input.patientId, appointmentId, v.value.reason ?? null, now);
    if (!row) return { ok: false, code: "NOT_CANCELLABLE_STATUS" };

    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL",
        hospitalId: row.hospitalId,
        actionCode: "opd.appointment.cancel",
        resourceType: "appointment",
        resourceId: row.opdAppointmentId,
        outcome: "SUCCESS",
        actorPatientId: input.patientId,
        changeSummary: { previousStatus: current.status, scheduledAt: row.scheduledStartAt, hasReason: v.value.reason !== undefined },
      },
      outbox: {
        scopeType: "HOSPITAL",
        hospitalId: row.hospitalId,
        aggregateType: "OPDAppointment",
        aggregateId: row.opdAppointmentId,
        eventType: OPD_APPOINTMENT_CANCELLED,
        payload: { appointmentId: row.opdAppointmentId, patientId: input.patientId, hospitalId: row.hospitalId, staffDeploymentId: row.staffDeploymentId, scheduledAt: row.scheduledStartAt },
        idempotencyKey: deterministicUuid(`opd.appointment.cancelled:${row.opdAppointmentId}`),
      },
    });
    const note = await deps.notify(tx, ctx, {
      patientId: input.patientId,
      templateCode: APPOINTMENT_CANCELLED_TEMPLATE,
      payload: { appointmentId: row.opdAppointmentId },
      idempotencyKey: deterministicUuid(`notice:${APPOINTMENT_CANCELLED_TEMPLATE}:${row.opdAppointmentId}`),
    });
    if (!note.ok) throw new Error("NOTIFICATION_NOT_WRITTEN");
    return { ok: true, appointment: toOwnAppointment(row) };
  });
}
