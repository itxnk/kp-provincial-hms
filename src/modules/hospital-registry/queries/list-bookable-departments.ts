// PD-5 (D-72): which of these hospital departments are open for a patient to book into: the department is ACTIVE AND its hospital is ACTIVE.
// (A DRAFT, SUSPENDED or RETIRED hospital, or a PLANNED, SUSPENDED or RETIRED department, takes no new bookings.) Read-only; returns ids only.
import type { SqlDb } from "@/shared/sql";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listBookableDepartmentIds(db: SqlDb, hospitalDepartmentIds: readonly string[]): Promise<string[]> {
  const ids = [...new Set(hospitalDepartmentIds)].filter((v) => UUID.test(v));
  if (ids.length === 0) return [];
  const rows = await db.$queryRawUnsafe<Array<{ hospitalDepartmentId: string }>>(
    `SELECT hd."hospitalDepartmentId"
       FROM "HospitalDepartment" hd JOIN "Hospital" h ON h."hospitalId" = hd."hospitalId"
      WHERE hd."hospitalDepartmentId" = ANY($1::uuid[]) AND hd."status" = 'ACTIVE' AND h."status" = 'ACTIVE'`,
    ids,
  );
  return rows.map((r) => r.hospitalDepartmentId);
}
