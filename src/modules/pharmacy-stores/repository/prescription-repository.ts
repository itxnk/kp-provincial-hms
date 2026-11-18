// SQL for the patient's own prescriptions (PD-6, D-73): MedicationOrder with its lines and medicines. Every function takes the CALLER'S transaction.
// The patient id AND the release gate (G-7) are always in the WHERE clause. Bound parameters only; text put into a statement comes from the fixed maps below.
import type { SqlDb } from "@/shared/sql";

export interface OrderRow {
  medicationOrderId: string;
  hospitalId: string;
  prescriberUserId: string;
  status: string;
  signedAt: string;
  createdAt: string;
}
export interface OrderLineRow {
  medicationOrderId: string;
  medicineName: string;
  strength: string;
  dosageForm: string;
  doseText: string;
  routeCode: string;
  frequencyCode: string;
  durationDays: number | null;
  quantityPrescribed: number;
}
export interface OrderFilter {
  prescriberUserId?: string;
  /** signedAt >= issuedFrom */
  issuedFrom?: Date;
  /** signedAt < issuedBefore (exclusive) */
  issuedBefore?: Date;
}
export type PrescriptionSortField = "issued_at";

const COLUMNS = `"medicationOrderId","hospitalId","prescriberUserId","status","signedAt","createdAt"`;
const iso = (v: unknown): string => (v instanceof Date ? v : new Date(v as string)).toISOString();
const toOrder = (r: Record<string, unknown>): OrderRow => ({
  medicationOrderId: r.medicationOrderId as string,
  hospitalId: r.hospitalId as string,
  prescriberUserId: r.prescriberUserId as string,
  status: r.status as string,
  signedAt: iso(r.signedAt),
  createdAt: iso(r.createdAt),
});
const ORDER: Record<PrescriptionSortField, (dir: "ASC" | "DESC") => string> = {
  issued_at: (d) => `"signedAt" ${d}, "medicationOrderId" ${d}`,
};
/** The release gate (G-7): only a signed and released order is shown; a release time in the future is not released yet. */
const RELEASED = `"signedAt" IS NOT NULL AND "releasedToPatientAt" IS NOT NULL AND "releasedToPatientAt" <= now()`;

function where(patientId: string, f: OrderFilter): { sql: string; params: unknown[] } {
  const params: unknown[] = [patientId];
  let sql = `"patientId" = $1::uuid AND ${RELEASED}`;
  if (f.prescriberUserId !== undefined) {
    params.push(f.prescriberUserId);
    sql += ` AND "prescriberUserId" = $${params.length}::uuid`;
  }
  if (f.issuedFrom) {
    params.push(f.issuedFrom.toISOString());
    sql += ` AND "signedAt" >= $${params.length}::timestamptz`;
  }
  if (f.issuedBefore) {
    params.push(f.issuedBefore.toISOString());
    sql += ` AND "signedAt" < $${params.length}::timestamptz`;
  }
  return { sql, params };
}

export async function listPatientOrders(
  tx: SqlDb,
  patientId: string,
  f: OrderFilter,
  sort: { field: PrescriptionSortField; direction: "asc" | "desc" },
  page: { limit: number; offset: number },
): Promise<{ rows: OrderRow[]; total: number }> {
  const w = where(patientId, f);
  const totalRows = await tx.$queryRawUnsafe<Array<{ total: number | bigint | string }>>(`SELECT count(*)::int AS total FROM "MedicationOrder" WHERE ${w.sql}`, ...w.params);
  const n = w.params.length;
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "MedicationOrder" WHERE ${w.sql} ORDER BY ${ORDER[sort.field](sort.direction === "asc" ? "ASC" : "DESC")} LIMIT $${n + 1}::int OFFSET $${n + 2}::int`,
    ...w.params,
    page.limit,
    page.offset,
  );
  return { rows: rows.map(toOrder), total: Number(totalRows[0]?.total ?? 0) };
}

/** One released order of THIS patient. No row means missing, someone else's OR not released: the caller cannot tell (V1.2 s.10). */
export async function findPatientOrder(tx: SqlDb, patientId: string, medicationOrderId: string): Promise<OrderRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "MedicationOrder" WHERE "medicationOrderId" = $1::uuid AND "patientId" = $2::uuid AND ${RELEASED}`,
    medicationOrderId,
    patientId,
  );
  return rows[0] ? toOrder(rows[0]) : null;
}

/** The lines of the given orders (already proven to be the patient's by the caller's earlier query), one statement for a whole page. */
export async function listOrderLines(tx: SqlDb, medicationOrderIds: readonly string[]): Promise<OrderLineRow[]> {
  if (medicationOrderIds.length === 0) return [];
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT l."medicationOrderId", m."genericName" AS "medicineName", m."strength", m."dosageForm", l."doseText", l."routeCode", l."frequencyCode",
            l."durationDays", l."quantityPrescribed"::float8 AS "quantityPrescribed"
       FROM "MedicationOrderLine" l JOIN "Medicine" m ON m."medicineId" = l."medicineId"
      WHERE l."medicationOrderId" = ANY($1::uuid[])
      ORDER BY l."createdAt", l."medicationOrderLineId"`,
    [...medicationOrderIds],
  );
  return rows.map((r) => ({
    medicationOrderId: r.medicationOrderId as string,
    medicineName: r.medicineName as string,
    strength: r.strength as string,
    dosageForm: r.dosageForm as string,
    doseText: r.doseText as string,
    routeCode: r.routeCode as string,
    frequencyCode: r.frequencyCode as string,
    durationDays: r.durationDays === null ? null : Number(r.durationDays),
    quantityPrescribed: Number(r.quantityPrescribed),
  }));
}
