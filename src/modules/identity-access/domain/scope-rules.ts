// Pure authorization rules: no database, no framework (D-32).
import type { ScopeRef } from "@/shared/authorization";
import { compareCodeUnits } from "@/shared/compare";

/** One role grant that applies to a user through one ACTIVE, in-date assignment. */
export interface GrantRow {
  scopeType: "PROVINCE" | "DISTRICT" | "HOSPITAL";
  districtId: string | null;
  hospitalId: string | null;
  effect: "ALLOW" | "DENY";
}

/**
 * Does an assignment's scope cover the scope where the action happens?
 * PROVINCE covers everything. DISTRICT covers that district and the hospitals in it (D-32, PROPOSED).
 * HOSPITAL covers only that hospital. A narrower assignment never covers a broader request.
 * `requestedHospitalDistrictId` is the district of the requested hospital, looked up server-side.
 */
export function assignmentCovers(
  grant: Pick<GrantRow, "scopeType" | "districtId" | "hospitalId">,
  requested: ScopeRef,
  requestedHospitalDistrictId: string | null,
): boolean {
  switch (grant.scopeType) {
    case "PROVINCE":
      return true;
    case "DISTRICT":
      if (!grant.districtId) return false;
      if (requested.type === "DISTRICT") return requested.districtId === grant.districtId;
      if (requested.type === "HOSPITAL") return requestedHospitalDistrictId === grant.districtId;
      return false;
    case "HOSPITAL":
      return requested.type === "HOSPITAL" && !!grant.hospitalId && grant.hospitalId === requested.hospitalId;
  }
}

export type Decision = "ALLOW" | "DENY_EXPLICIT" | "DENY_NO_GRANT";

/** An explicit DENY on any covering assignment wins; otherwise one covering ALLOW is enough. */
export function decide(grants: GrantRow[], requested: ScopeRef, requestedHospitalDistrictId: string | null): Decision {
  const covering = grants.filter((g) => assignmentCovers(g, requested, requestedHospitalDistrictId));
  if (covering.some((g) => g.effect === "DENY")) return "DENY_EXPLICIT";
  return covering.some((g) => g.effect === "ALLOW") ? "ALLOW" : "DENY_NO_GRANT";
}

/** A grant row that also names the permission it is for (used when reading every permission of a user at once). */
export interface PermissionGrantRow extends GrantRow {
  permissionCode: string;
}

/**
 * Every permission code the grants allow at the requested scope. Uses the same `decide` as the authorizer, so a code is in the
 * set exactly when `authorizer.require` would not throw for it on the grant rules (DENY wins). The deployment rule (D-34) is applied by the caller.
 */
export function allowedPermissionCodes(
  grants: readonly PermissionGrantRow[],
  requested: ScopeRef,
  requestedHospitalDistrictId: string | null,
): string[] {
  const byCode = new Map<string, GrantRow[]>();
  for (const g of grants) {
    const list = byCode.get(g.permissionCode);
    if (list) list.push(g);
    else byCode.set(g.permissionCode, [g]);
  }
  const allowed: string[] = [];
  for (const [code, list] of byCode) {
    if (decide(list, requested, requestedHospitalDistrictId) === "ALLOW") allowed.push(code);
  }
  return allowed.sort(compareCodeUnits);
}
