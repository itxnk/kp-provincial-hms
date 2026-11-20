// PD-5 (API-06, V1.2 s.3, D-72): a patient books an appointment for themselves. validate -> transaction -> insert -> audit -> outbox -> in-app notice,
// all in ONE commit. The patient id comes from the verified session only; the hospital, department and deployment are DERIVED from the chosen doctor
// (G-1, D-65), never read from the request. Only one of two parallel requests for the same doctor and time wins: the loser gets SLOT_TAKEN (HTTP 409
// "This slot is no longer available"), enforced by the partial unique index, not by a check-then-insert.
// M06 imports no other module: finding the doctor's deployment and writing the notice are injected (wired in src/lib/patient-portal/server.ts).
import { randomUUID } from "node:crypto";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { OPD_APPOINTMENT_BOOKED } from "../events";
import { APPOINTMENT_BOOKED_TEMPLATE, isUuid, validateBooking, type FieldError } from "../domain/booking-rules";
import { NOT_OFFERED_MESSAGE, type SlotPolicy } from "../domain/schedule-rules";
import { checkOfferedSlot } from "../queries/doctor-availability";
import { deterministicUuid } from "../domain/derived-ids";
import { findAppointmentByKey, insertBookedAppointment } from "../repository/appointment-repository";
import { toOwnAppointment, type OwnAppointment } from "../queries/own-appointments";

/** Where a booking lands. All three come from one StaffDeployment row, so the composite foreign keys can never be asked to mix hospitals. */
export interface BookingTarget {
  hospitalId: string;
  hospitalDepartmentId: string;
  staffDeploymentId: string;
}
export type TargetResolution = { kind: "ok"; target: BookingTarget } | { kind: "none" } | { kind: "ambiguous" };
export type NotifyFn = (tx: SqlDb, ctx: RequestContext, input: { patientId: string; templateCode: string; payload: Record<string, string>; idempotencyKey: string }) => Promise<{ ok: boolean }>;

export interface BookDeps {
  db: TxRunner;
  /** The doctor's (user id) one bookable deployment at `at`, or none / more than one. */
  resolveTarget: (tx: SqlDb, doctorUserId: string, at: Date, now: Date) => Promise<TargetResolution>;
  notify: NotifyFn;
  /**
   * C-6 (D-79): when given, a doctor who HAS a schedule can only be booked at one of their slot starts. A doctor with no schedule rows keeps the PD-5
   * behaviour (any future whole minute) unless `policy.requireSchedule` is true. Left out (older callers and tests): no schedule check at all.
   */
  slotPolicy?: SlotPolicy;
  now?: () => Date;
  newId?: () => string;
}
export interface BookInput {
  /** From the verified session ONLY. */
  patientId: string;
  /** The parsed JSON body, exactly as received (unknown fields are reported, not dropped). */
  body: Record<string, unknown>;
  /** The `Idempotency-Key` header if the client sent one (G-6). A retry with the same key returns the first answer. */
  idempotencyKey?: string;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export type BookResult =
  /** `created` is false when the same key and same request came again: the first appointment is returned and nothing new is written. */
  | { ok: true; created: boolean; appointment: OwnAppointment }
  | { ok: false; code: "VALIDATION"; errors: FieldError[] }
  | { ok: false; code: "SLOT_TAKEN" }
  /** The key was already used for a different request (another patient, doctor or time). */
  | { ok: false; code: "IDEMPOTENCY_CONFLICT" };

export async function bookOwnAppointment(deps: BookDeps, input: BookInput): Promise<BookResult> {
  const now = (deps.now ?? (() => new Date()))();
  const v = validateBooking(input.body, now);
  const errors: FieldError[] = v.ok ? [] : [...v.errors];
  if (input.idempotencyKey !== undefined && !isUuid(input.idempotencyKey)) errors.push({ field: "Idempotency-Key", message: "This value is not valid." });
  if (!v.ok || errors.length > 0) return { ok: false, code: "VALIDATION", errors };
  if (!isUuid(input.patientId)) return { ok: false, code: "VALIDATION", errors: [{ field: "patientId", message: "This value is not valid." }] };

  const key = (input.idempotencyKey ?? (deps.newId ?? randomUUID)()).toLowerCase();
  const ctx: RequestContext = {
    principal: { kind: "PATIENT", userId: null, sessionVersion: null },
    activeHospitalId: null,
    correlationId: input.correlationId,
    client: { ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null },
  };

  return deps.db.transaction(async (tx: SqlDb): Promise<BookResult> => {
    const r = await deps.resolveTarget(tx, v.value.doctorId, v.value.scheduledAt, now);
    // No such doctor, a doctor not on duty at that hospital then, a department or hospital not open for booking, and a doctor with two bookable
    // deployments at once all give the same field error: the patient cannot probe who works where.
    if (r.kind !== "ok") return { ok: false, code: "VALIDATION", errors: [{ field: "doctorId", message: "This doctor cannot be booked for that time." }] };
    const t = r.target;

    if (deps.slotPolicy) {
      const offered = await checkOfferedSlot(tx, t.staffDeploymentId, v.value.scheduledAt, deps.slotPolicy);
      if (offered === "NOT_OFFERED" || (offered === "NO_SCHEDULE" && deps.slotPolicy.requireSchedule)) {
        return { ok: false, code: "VALIDATION", errors: [{ field: "scheduledAt", message: NOT_OFFERED_MESSAGE }] };
      }
    }

    const appointmentId = (deps.newId ?? randomUUID)();
    const row = await insertBookedAppointment(tx, {
      opdAppointmentId: appointmentId,
      hospitalId: t.hospitalId,
      patientId: input.patientId,
      hospitalDepartmentId: t.hospitalDepartmentId,
      staffDeploymentId: t.staffDeploymentId,
      scheduledStartAt: v.value.scheduledAt,
      idempotencyKey: key,
      reason: v.value.reason ?? null,
      now,
    });

    if (!row) {
      // One of the two unique rules refused the insert. If our key already made a row, this is a retry (same request) or a clash (anything else).
      const existing = await findAppointmentByKey(tx, t.hospitalId, key);
      if (existing) {
        const same = existing.patientId === input.patientId && existing.staffDeploymentId === t.staffDeploymentId && new Date(existing.scheduledStartAt).getTime() === v.value.scheduledAt.getTime();
        return same ? { ok: true, created: false, appointment: toOwnAppointment(existing) } : { ok: false, code: "IDEMPOTENCY_CONFLICT" };
      }
      return { ok: false, code: "SLOT_TAKEN" };
    }

    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL",
        hospitalId: t.hospitalId,
        actionCode: "opd.appointment.book",
        resourceType: "appointment",
        resourceId: row.opdAppointmentId,
        outcome: "SUCCESS",
        actorPatientId: input.patientId,
        // Ids and the time only: the free-text reason may hold health details, so only whether there is one is recorded.
        changeSummary: { staffDeploymentId: t.staffDeploymentId, scheduledAt: row.scheduledStartAt, hasReason: v.value.reason !== undefined },
      },
      outbox: {
        scopeType: "HOSPITAL",
        hospitalId: t.hospitalId,
        aggregateType: "OPDAppointment",
        aggregateId: row.opdAppointmentId,
        eventType: OPD_APPOINTMENT_BOOKED,
        payload: { appointmentId: row.opdAppointmentId, patientId: input.patientId, hospitalId: t.hospitalId, staffDeploymentId: t.staffDeploymentId, scheduledAt: row.scheduledStartAt },
        idempotencyKey: deterministicUuid(`opd.appointment.booked:${row.opdAppointmentId}`),
      },
    });
    const note = await deps.notify(tx, ctx, {
      patientId: input.patientId,
      templateCode: APPOINTMENT_BOOKED_TEMPLATE,
      payload: { appointmentId: row.opdAppointmentId },
      idempotencyKey: deterministicUuid(`notice:${APPOINTMENT_BOOKED_TEMPLATE}:${row.opdAppointmentId}`),
    });
    // The notice commits with the booking or not at all: a failure here rolls the whole booking back (the caller sees a 500, never a half-done booking).
    if (!note.ok) throw new Error("NOTIFICATION_NOT_WRITTEN");
    return { ok: true, created: true, appointment: toOwnAppointment(row) };
  });
}
