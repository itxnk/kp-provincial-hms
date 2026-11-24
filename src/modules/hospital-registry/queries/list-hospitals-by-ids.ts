import type { SqlDb } from "@/shared/sql";
import { findHospitalsByIds } from "../repository/hospital-repository";
import type { HospitalSummary } from "./get-hospital-by-slug";

/**
 * Registry summaries for the given hospital ids, in name order. Retired hospitals are left out (D-32). No permission is
 * checked here: the caller passes only ids the person is already assigned to.
 */
export async function listHospitalsByIds(db: SqlDb, hospitalIds: readonly string[]): Promise<HospitalSummary[]> {
  if (hospitalIds.length === 0) return [];
  const rows = await findHospitalsByIds(db, hospitalIds);
  return rows.map((h) => ({ hospitalId: h.hospitalId, slug: h.slug, name: h.name, tier: h.tier, districtId: h.districtId, status: h.status }));
}
