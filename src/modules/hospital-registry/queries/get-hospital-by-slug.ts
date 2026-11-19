import type { SqlDb } from "@/shared/sql";
import { findHospitalBySlug } from "../repository/hospital-repository";
import { normalizeSlug } from "../domain/hospital-rules";

export interface HospitalSummary {
  hospitalId: string;
  slug: string;
  name: string;
  tier: string;
  districtId: string;
  status: string;
}

/**
 * Registry lookup used to resolve a tenant from the URL slug. Returns minimal registry data only and no permission is
 * checked here: the caller (M01 tenant resolution) must then verify the user's assignment to this hospital.
 */
export async function getHospitalBySlug(db: SqlDb, slug: string): Promise<HospitalSummary | null> {
  const h = await findHospitalBySlug(db, normalizeSlug(slug));
  return h && { hospitalId: h.hospitalId, slug: h.slug, name: h.name, tier: h.tier, districtId: h.districtId, status: h.status };
}
