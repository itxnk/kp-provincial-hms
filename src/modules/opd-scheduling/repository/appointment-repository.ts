// SQL for OPDAppointment reads. Every function takes the CALLER'S transaction. The patient id is always a bound parameter in the WHERE clause, so a row of
// another patient can never be returned. Bound parameters only; the only text put into a statement is chosen from the fixed maps below.
import type { SqlDb } from "@/shared/sql";

export interface AppointmentRow {
  opdAppointmentId: string;
  hospitalId: string;
  hospitalDepartmentId: string;
  staffDeploymentId: string | null;
  scheduledStartAt: string;
  scheduledEndAt: string | null;
  status: string;
  reason: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
}
export interface AppointmentFilter {
  /** Database status code. */
  status?: string;
  /** Match any of these deployments (the doctor's deployments). An empty list matches nothing. */
  staffDeploymentIds?: readonly string[];
  /** scheduledStartAt >= startFrom */
  startFrom?: Date;
  /** scheduledStartAt < startBefore (exclusive, so an end date can be passed as the start of the next day) */
  startBefore?: Date;
}
export type AppointmentSortField = "scheduled_at" | "created_at" | "status";

const COLUMNS = `"opdAppointmentId","hospitalId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","scheduledEndAt","status","reason","cancelReason","cancelledAt","createdAt"`;
const iso = (v: unknown): string => (v instanceof Date ? v : new Date(v as string)).toISOString();
const isoOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : iso(v));
const toRow = (r: Record<string, unknown>): AppointmentRow => ({
  opdAppointmentId: r.opdAppointmentId as string,
  hospitalId: r.hospitalId as string,
  hospitalDepartmentId: r.hospitalDepartmentId as string,
  staffDeploymentId: (r.staffDeploymentId as string | null) ?? null,
  scheduledStartAt: iso(r.scheduledStartAt),
  scheduledEndAt: isoOrNull(r.scheduledEndAt),
  status: r.status as string,
  reason: (r.reason as string | null) ?? null,
  cancelReason: (r.cancelReason as string | null) ?? null,
  cancelledAt: isoOrNull(r.cancelledAt),
  createdAt: iso(r.createdAt),
});

// The sort whitelist as SQL, with a stable tie-break so pages never repeat or skip a row.
const ORDER: Record<AppointmentSortField, (dir: "ASC" | "DESC") => string> = {
  scheduled_at: (d) => `"scheduledStartAt" ${d}, "opdAppointmentId" ${d}`,
  created_at: (d) => `"createdAt" ${d}, "opdAppointmentId" ${d}`,
  status: (d) => `"status" ${d}, "scheduledStartAt" DESC, "opdAppointmentId" DESC`,
};

function where(patientId: string, f: AppointmentFilter): { sql: string; params: unknown[] } {
  const params: unknown[] = [patientId];
  let sql = `"patientId" = $1::uuid`;
  if (f.status !== undefined) {
    params.push(f.status);
    sql += ` AND "status" = $${params.length}::text`;
  }
  if (f.staffDeploymentIds !== undefined) {
    params.push([...f.staffDeploymentIds]);
    sql += ` AND "staffDeploymentId" = ANY($${params.length}::uuid[])`;
  }
  if (f.startFrom) {
    params.push(f.startFrom.toISOString());
    sql += ` AND "scheduledStartAt" >= $${params.length}::timestamptz`;
  }
  if (f.startBefore) {
    params.push(f.startBefore.toISOString());
    sql += ` AND "scheduledStartAt" < $${params.length}::timestamptz`;
  }
  return { sql, params };
}

export async function listPatientAppointments(
  tx: SqlDb,
  patientId: string,
  f: AppointmentFilter,
  sort: { field: AppointmentSortField; direction: "asc" | "desc" },
  page: { limit: number; offset: number },
): Promise<{ rows: AppointmentRow[]; total: number }> {
  const w = where(patientId, f);
  const totalRows = await tx.$queryRawUnsafe<Array<{ total: number | bigint | string }>>(`SELECT count(*)::int AS total FROM "OPDAppointment" WHERE ${w.sql}`, ...w.params);
  const total = Number(totalRows[0]?.total ?? 0);
  const n = w.params.length;
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "OPDAppointment" WHERE ${w.sql} ORDER BY ${ORDER[sort.field](sort.direction === "asc" ? "ASC" : "DESC")} LIMIT $${n + 1}::int OFFSET $${n + 2}::int`,
    ...w.params,
    page.limit,
    page.offset,
  );
  return { rows: rows.map(toRow), total };
}

/** One appointment of THIS patient. No row means missing OR someone else's: the caller cannot tell (V1.2 s.10). */
export async function findPatientAppointment(tx: SqlDb, patientId: string, opdAppointmentId: string): Promise<AppointmentRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "OPDAppointment" WHERE "opdAppointmentId" = $1::uuid AND "patientId" = $2::uuid`,
    opdAppointmentId,
    patientId,
  );
  return rows[0] ? toRow(rows[0]) : null;
}

// ---------------------------------------------------------------- PD-5 writes (every function takes the CALLER'S transaction)

export interface NewAppointment {
  opdAppointmentId: string;
  hospitalId: string;
  patientId: string;
  hospitalDepartmentId: string;
  staffDeploymentId: string;
  scheduledStartAt: Date;
  idempotencyKey: string;
  reason: string | null;
  now: Date;
}
/**
 * Insert one BOOKED appointment (selectionMode PATIENT_CHOICE). `ON CONFLICT DO NOTHING` without a target absorbs BOTH unique rules, the partial
 * one-doctor-one-slot index and (hospitalId, idempotencyKey), without aborting the transaction; null means one of them already holds a row. A parallel
 * insert of the same slot waits for the first to commit, then gets null: exactly one winner (V1.2 s.3).
 */
export async function insertBookedAppointment(tx: SqlDb, a: NewAppointment): Promise<AppointmentRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `INSERT INTO "OPDAppointment"("opdAppointmentId","hospitalId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","selectionMode","status","idempotencyKey","reason","createdAt","updatedAt")
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::timestamptz,'PATIENT_CHOICE','BOOKED',$7::uuid,$8,$9::timestamptz,$9::timestamptz)
     ON CONFLICT DO NOTHING
     RETURNING ${COLUMNS}`,
    a.opdAppointmentId, a.hospitalId, a.patientId, a.hospitalDepartmentId, a.staffDeploymentId, a.scheduledStartAt.toISOString(), a.idempotencyKey, a.reason, a.now.toISOString(),
  );
  return rows[0] ? toRow(rows[0]) : null;
}

export interface AppointmentWithOwner extends AppointmentRow {
  patientId: string;
}
/** The row a key already created at this hospital, with its owner, so a replay can be told from a clash. */
export async function findAppointmentByKey(tx: SqlDb, hospitalId: string, idempotencyKey: string): Promise<AppointmentWithOwner | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS},"patientId" FROM "OPDAppointment" WHERE "hospitalId" = $1::uuid AND "idempotencyKey" = $2::uuid`,
    hospitalId,
    idempotencyKey,
  );
  return rows[0] ? { ...toRow(rows[0]), patientId: rows[0].patientId as string } : null;
}

/** Lock ONE appointment of THIS patient for the cancel decision. No row = missing or someone else's (the caller cannot tell). */
export async function lockPatientAppointment(tx: SqlDb, patientId: string, opdAppointmentId: string): Promise<AppointmentRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "OPDAppointment" WHERE "opdAppointmentId" = $1::uuid AND "patientId" = $2::uuid FOR UPDATE`,
    opdAppointmentId,
    patientId,
  );
  return rows[0] ? toRow(rows[0]) : null;
}

/** BOOKED -> CANCELLED with the time and the optional reason. The status and the patient are in the WHERE, so a lost race or a foreign row updates nothing. */
export async function markAppointmentCancelled(tx: SqlDb, patientId: string, opdAppointmentId: string, cancelReason: string | null, now: Date): Promise<AppointmentRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `UPDATE "OPDAppointment" SET "status" = 'CANCELLED', "cancelledAt" = $3::timestamptz, "cancelReason" = $4, "updatedAt" = $3::timestamptz
      WHERE "opdAppointmentId" = $1::uuid AND "patientId" = $2::uuid AND "status" = 'BOOKED'
      RETURNING ${COLUMNS}`,
    opdAppointmentId,
    patientId,
    now.toISOString(),
    cancelReason,
  );
  return rows[0] ? toRow(rows[0]) : null;
}

// ---------------------------------------------------------------- Staff side: a doctor's own list
export interface DoctorAppointmentRow {
  opdAppointmentId: string;
  patientId: string;
  hospitalDepartmentId: string;
  staffDeploymentId: string;
  scheduledStartAt: string;
  status: string;
  reason: string | null;
}
/** Appointments of the given deployments of ONE hospital in [from, before), in time order. The hospital is part of the WHERE, so another hospital's rows can never come back. */
export async function listAppointmentsForDeployments(tx: SqlDb, hospitalId: string, staffDeploymentIds: readonly string[], from: Date, before: Date, limit: number): Promise<DoctorAppointmentRow[]> {
  if (staffDeploymentIds.length === 0) return [];
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "opdAppointmentId","patientId","hospitalDepartmentId","staffDeploymentId","scheduledStartAt","status","reason" FROM "OPDAppointment"
      WHERE "hospitalId" = $1::uuid AND "staffDeploymentId" = ANY($2::uuid[]) AND "scheduledStartAt" >= $3::timestamptz AND "scheduledStartAt" < $4::timestamptz
      ORDER BY "scheduledStartAt", "opdAppointmentId" LIMIT $5::int`,
    hospitalId, [...staffDeploymentIds], from.toISOString(), before.toISOString(), limit,
  );
  return rows.map((r) => ({
    opdAppointmentId: r.opdAppointmentId as string, patientId: r.patientId as string, hospitalDepartmentId: r.hospitalDepartmentId as string,
    staffDeploymentId: r.staffDeploymentId as string, scheduledStartAt: iso(r.scheduledStartAt), status: r.status as string, reason: (r.reason as string | null) ?? null,
  }));
}

// ---------------------------------------------------------------- Clinic-times change: who is still expected
export interface UpcomingAppointment {
  opdAppointmentId: string;
  patientId: string;
  scheduledStartAt: string;
  status: string;
}
/** Appointments of ONE doctor at ONE hospital that are still to come (BOOKED or CONFIRMED, start after `now` and at or after `from`). Hospital and doctor are both in the WHERE. */
export async function listUpcomingForDeployment(tx: SqlDb, hospitalId: string, staffDeploymentId: string, now: Date, from: Date): Promise<UpcomingAppointment[]> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "opdAppointmentId","patientId","scheduledStartAt","status" FROM "OPDAppointment"
      WHERE "hospitalId" = $1::uuid AND "staffDeploymentId" = $2::uuid AND "status" IN ('BOOKED','CONFIRMED')
        AND "scheduledStartAt" > $3::timestamptz AND "scheduledStartAt" >= $4::timestamptz
      ORDER BY "scheduledStartAt", "opdAppointmentId" LIMIT 5000`,
    hospitalId, staffDeploymentId, now.toISOString(), from.toISOString(),
  );
  return rows.map((r) => ({ opdAppointmentId: r.opdAppointmentId as string, patientId: r.patientId as string, scheduledStartAt: iso(r.scheduledStartAt), status: r.status as string }));
}
