// PD-6 (API-10, API-11, D-73): the patient's own RELEASED prescriptions across every hospital, scoped by the session's patient id only (D-65).
// V1.0 stores `medicines` as JSON; here it is built at read time from the order lines (G-4), so there is one source of truth.
import type { SqlDb } from "@/shared/sql";
import { findPatientOrder, listOrderLines, listPatientOrders, type OrderLineRow, type OrderRow, type PrescriptionSortField } from "../repository/prescription-repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PrescribedMedicine {
  name: string;
  strength: string;
  dosageForm: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number | null;
  quantity: number;
}
/** One prescription as the module returns it: no patient id. `prescriberUserId` lets the caller look up the doctor's name. */
export interface OwnPrescription {
  prescriptionId: string;
  /** Lower case: signed, partially_dispensed, dispensed or cancelled (a draft is never released). */
  status: string;
  /** The signing time. */
  issuedAt: string;
  createdAt: string;
  hospitalId: string;
  prescriberUserId: string;
  medicines: PrescribedMedicine[];
}
const toMedicine = (l: OrderLineRow): PrescribedMedicine => ({
  name: l.medicineName,
  strength: l.strength,
  dosageForm: l.dosageForm,
  dose: l.doseText,
  route: l.routeCode,
  frequency: l.frequencyCode,
  durationDays: l.durationDays,
  quantity: l.quantityPrescribed,
});
function assemble(orders: readonly OrderRow[], lines: readonly OrderLineRow[]): OwnPrescription[] {
  const by = new Map<string, PrescribedMedicine[]>();
  for (const l of lines) by.set(l.medicationOrderId, [...(by.get(l.medicationOrderId) ?? []), toMedicine(l)]);
  return orders.map((o) => ({
    prescriptionId: o.medicationOrderId,
    status: o.status.toLowerCase(),
    issuedAt: o.signedAt,
    createdAt: o.createdAt,
    hospitalId: o.hospitalId,
    prescriberUserId: o.prescriberUserId,
    medicines: by.get(o.medicationOrderId) ?? [],
  }));
}

export interface OwnPrescriptionsQuery {
  /** The doctor's user id (the API's `doctor_id`). */
  doctorId?: string;
  issuedFrom?: Date;
  issuedBefore?: Date;
  sort: { field: PrescriptionSortField; direction: "asc" | "desc" };
  limit: number;
  offset: number;
}

export async function listOwnPrescriptions(tx: SqlDb, patientId: string, q: OwnPrescriptionsQuery): Promise<{ items: OwnPrescription[]; total: number }> {
  const { rows, total } = await listPatientOrders(
    tx,
    patientId,
    { ...(q.doctorId !== undefined ? { prescriberUserId: q.doctorId } : {}), ...(q.issuedFrom ? { issuedFrom: q.issuedFrom } : {}), ...(q.issuedBefore ? { issuedBefore: q.issuedBefore } : {}) },
    q.sort,
    { limit: q.limit, offset: q.offset },
  );
  return { items: assemble(rows, await listOrderLines(tx, rows.map((r) => r.medicationOrderId))), total };
}

/** The patient's own released prescription, or null when it is missing, malformed, someone else's or not released (the caller answers all four with the same 404). */
export async function getOwnPrescription(tx: SqlDb, patientId: string, prescriptionId: string): Promise<OwnPrescription | null> {
  if (!UUID.test(prescriptionId)) return null;
  const row = await findPatientOrder(tx, patientId, prescriptionId.toLowerCase());
  if (!row) return null;
  return assemble([row], await listOrderLines(tx, [row.medicationOrderId]))[0]!;
}
