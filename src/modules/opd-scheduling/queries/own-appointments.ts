// PD-4 (API-05, API-06, D-65): the patient's own appointments across every hospital, scoped by the session's patient id only.
// The answer carries ids; names of the doctor, department and hospital are added by the caller from M01 and M02's public queries.
import type { SqlDb } from "@/shared/sql";
import { fromApiStatus, toApiStatus } from "../domain/appointment-status";
import { findPatientAppointment, listPatientAppointments, type AppointmentRow, type AppointmentSortField } from "../repository/appointment-repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One appointment as the module returns it: no patient id, no idempotency key, no deployment id other than the one needed to find the doctor. */
export interface OwnAppointment {
  appointmentId: string;
  /** API status name (lower case). */
  status: string;
  scheduledAt: string;
  scheduledEndAt: string | null;
  reason: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  hospitalId: string;
  hospitalDepartmentId: string;
  /** Lets the caller look up the doctor; not shown to the patient. */
  staffDeploymentId: string | null;
}
export const toOwnAppointment = (r: AppointmentRow): OwnAppointment => ({
  appointmentId: r.opdAppointmentId,
  status: toApiStatus(r.status),
  scheduledAt: r.scheduledStartAt,
  scheduledEndAt: r.scheduledEndAt,
  reason: r.reason,
  cancelReason: r.cancelReason,
  cancelledAt: r.cancelledAt,
  createdAt: r.createdAt,
  hospitalId: r.hospitalId,
  hospitalDepartmentId: r.hospitalDepartmentId,
  staffDeploymentId: r.staffDeploymentId,
});

export interface OwnAppointmentsQuery {
  /** API status name; an unknown name matches nothing. */
  status?: string;
  /** The doctor's deployments; an empty list matches nothing. */
  staffDeploymentIds?: readonly string[];
  startFrom?: Date;
  startBefore?: Date;
  sort: { field: AppointmentSortField; direction: "asc" | "desc" };
  limit: number;
  offset: number;
}

export async function listOwnAppointments(tx: SqlDb, patientId: string, q: OwnAppointmentsQuery): Promise<{ items: OwnAppointment[]; total: number }> {
  let status: string | undefined;
  if (q.status !== undefined) {
    const s = fromApiStatus(q.status);
    if (!s) return { items: [], total: 0 };
    status = s;
  }
  if (q.staffDeploymentIds !== undefined && q.staffDeploymentIds.length === 0) return { items: [], total: 0 };
  const { rows, total } = await listPatientAppointments(
    tx,
    patientId,
    {
      ...(status ? { status } : {}),
      ...(q.staffDeploymentIds ? { staffDeploymentIds: q.staffDeploymentIds } : {}),
      ...(q.startFrom ? { startFrom: q.startFrom } : {}),
      ...(q.startBefore ? { startBefore: q.startBefore } : {}),
    },
    q.sort,
    { limit: q.limit, offset: q.offset },
  );
  return { items: rows.map(toOwnAppointment), total };
}

/** The patient's own appointment, or null when it is missing, malformed or belongs to someone else (the caller answers all three with the same 404). */
export async function getOwnAppointment(tx: SqlDb, patientId: string, appointmentId: string): Promise<OwnAppointment | null> {
  if (!UUID.test(appointmentId)) return null;
  const row = await findPatientAppointment(tx, patientId, appointmentId.toLowerCase());
  return row ? toOwnAppointment(row) : null;
}
