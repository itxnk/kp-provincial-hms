// PD-4 (D-71): display names for a patient-facing view. Unlike listHospitalsByIds this keeps RETIRED hospitals and departments: a patient's past
// appointment must still show where it was. Read-only, no permission check; the caller passes ids from the patient's own rows.
import type { SqlDb } from "@/shared/sql";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (ids: readonly string[]): string[] => [...new Set(ids)].filter((v) => UUID.test(v));

export interface PlaceNames {
  hospitals: Array<{ hospitalId: string; name: string }>;
  /** `name` is the hospital's local name when set, else the template's name. */
  departments: Array<{ hospitalDepartmentId: string; name: string }>;
}

export async function getPlaceNames(db: SqlDb, ids: { hospitalIds: readonly string[]; departmentIds: readonly string[] }): Promise<PlaceNames> {
  const h = clean(ids.hospitalIds);
  const d = clean(ids.departmentIds);
  const hospitals = h.length === 0 ? [] : await db.$queryRawUnsafe<PlaceNames["hospitals"]>(`SELECT "hospitalId", "name" FROM "Hospital" WHERE "hospitalId" = ANY($1::uuid[])`, h);
  const departments =
    d.length === 0
      ? []
      : await db.$queryRawUnsafe<PlaceNames["departments"]>(
          `SELECT hd."hospitalDepartmentId", COALESCE(hd."localName", t."name") AS "name"
             FROM "HospitalDepartment" hd JOIN "DepartmentTemplate" t ON t."departmentTemplateId" = hd."departmentTemplateId"
            WHERE hd."hospitalDepartmentId" = ANY($1::uuid[])`,
          d,
        );
  return { hospitals, departments };
}
