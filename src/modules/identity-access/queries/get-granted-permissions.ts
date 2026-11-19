import type { ScopeRef } from "@/shared/authorization";
import type { SqlDb } from "@/shared/sql";
import { DEPLOYMENT_REQUIRED_PERMISSIONS, isDeploymentActive, utcDay } from "../domain/deployment-rules";
import { allowedPermissionCodes } from "../domain/scope-rules";
import { findAllGrants, findAuthUser, findDeploymentsAtHospital, findHospitalDistrict } from "../repository/authorization-repository";

/**
 * The permission codes a person holds right now at one scope (D-36). Read fresh from current assignments, never from a token.
 * Same rules as `createAuthorizer`: ACTIVE in-date assignments, active role, covering scope (D-32), explicit DENY wins, and for
 * permissions that need a deployment (D-34) an active StaffDeployment at that hospital (such a permission is never granted at
 * PROVINCE or DISTRICT scope). A missing or non-ACTIVE account gets an empty set.
 *
 * For menus and screens only. It does NOT replace `authorizer.require` on a command or query: the server always re-checks.
 * It does not check `sessionVersion`; the caller has already authenticated the request (`getCurrentPrincipal` / `requireUser`).
 */
export async function getGrantedPermissions(
  deps: {
    db: SqlDb;
    now?: () => Date;
    /** Which permissions need an active deployment. Defaults to the configured set (empty until the owners decide, D-34). */
    requiresDeployment?: (permissionCode: string) => boolean;
  },
  userId: string,
  scope: ScopeRef,
): Promise<ReadonlySet<string>> {
  const requiresDeployment = deps.requiresDeployment ?? ((code: string) => DEPLOYMENT_REQUIRED_PERMISSIONS.has(code));
  const user = await findAuthUser(deps.db, userId);
  if (!user || user.accountStatus !== "ACTIVE") return new Set();

  const now = (deps.now ?? (() => new Date()))();
  const grants = await findAllGrants(deps.db, userId, now);
  const hospitalDistrictId = scope.type === "HOSPITAL" ? await findHospitalDistrict(deps.db, scope.hospitalId) : null;
  const allowed = allowedPermissionCodes(grants, scope, hospitalDistrictId);

  const gated = allowed.filter(requiresDeployment);
  if (gated.length === 0) return new Set(allowed);
  let deploymentActive = false;
  if (scope.type === "HOSPITAL") {
    const today = utcDay(now);
    const deployments = await findDeploymentsAtHospital(deps.db, userId, scope.hospitalId);
    deploymentActive = deployments.some((d) => isDeploymentActive(d, today));
  }
  return new Set(allowed.filter((code) => !requiresDeployment(code) || deploymentActive));
}
