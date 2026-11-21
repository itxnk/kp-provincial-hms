import type { Authorizer } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";

export interface HospitalListItem {
  hospitalId: string;
  hospitalCode: string;
  slug: string;
  name: string;
  tier: string;
  status: string;
  districtId: string;
  districtName: string;
}
export interface DistrictOption { districtId: string; name: string }

/** Every hospital in the registry (retired ones included), by name. Needs `hospital.registry.update` at PROVINCE scope. */
export async function listHospitals(deps: { db: TxRunner; authorizer: Authorizer }, ctx: RequestContext): Promise<HospitalListItem[]> {
  await deps.authorizer.require(ctx, "hospital.registry.update", { type: "PROVINCE" });
  return deps.db.transaction((tx) =>
    tx.$queryRawUnsafe<HospitalListItem[]>(
      `SELECT h."hospitalId", h."hospitalCode", h."slug", h."name", h."tier", h."status", h."districtId", d."name" AS "districtName"
         FROM "Hospital" h JOIN "District" d ON d."districtId" = h."districtId" ORDER BY h."name" ASC`,
    ),
  );
}

/** Active districts for the create/edit forms. Same permission as the list. */
export async function listDistricts(deps: { db: TxRunner; authorizer: Authorizer }, ctx: RequestContext): Promise<DistrictOption[]> {
  await deps.authorizer.require(ctx, "hospital.registry.update", { type: "PROVINCE" });
  return deps.db.transaction((tx) => tx.$queryRawUnsafe<DistrictOption[]>(`SELECT "districtId", "name" FROM "District" WHERE "isActive"=true ORDER BY "name" ASC`));
}
