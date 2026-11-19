import type { Authorizer, ScopeRef } from "@/shared/authorization";
import { ForbiddenError, TenantViolationError, UnauthenticatedError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb } from "@/shared/sql";
import { DEPLOYMENT_REQUIRED_PERMISSIONS, isDeploymentActive, utcDay } from "../domain/deployment-rules";
import { decide } from "../domain/scope-rules";
import { findAuthUser, findDeploymentsAtHospital, findGrantsForPermission, findHospitalDistrict } from "../repository/authorization-repository";

/**
 * The real `Authorizer` (D-32). Order of checks, all server-side and all read fresh from the database:
 *  1. SYSTEM principal (built only by server code, never from a request) is allowed; a SERVICE principal is refused
 *     until service principals are designed.
 *  2. USER must exist, be ACTIVE, and carry the current sessionVersion, else UnauthenticatedError.
 *  3. Tenant guard: if the request already resolved an active hospital, a HOSPITAL-scope action on another hospital
 *     is a TenantViolationError, before any permission lookup.
 *  4. Permission: current ACTIVE, in-date assignments whose role grants the permission and whose scope covers the
 *     requested scope. Explicit DENY wins. Otherwise ForbiddenError.
 *  5. Deployment (D-34): for permissions in `requiresDeployment`, the user must also hold an ACTIVE, in-date
 *     StaffDeployment at the requested hospital. Such a permission can only be used at HOSPITAL scope.
 * Not built yet: MFA for privileged roles (D-27) and department/qualification checks.
 */
export function createAuthorizer(deps: {
  db: SqlDb;
  now?: () => Date;
  /** Which permissions need an active deployment. Defaults to the configured set (empty until the owners decide). */
  requiresDeployment?: (permissionCode: string) => boolean;
}): Authorizer {
  const requiresDeployment = deps.requiresDeployment ?? ((code: string) => DEPLOYMENT_REQUIRED_PERMISSIONS.has(code));
  return {
    async require(ctx: RequestContext, permissionCode: string, scope: ScopeRef): Promise<void> {
      const p = ctx.principal;
      if (p.kind === "SYSTEM") return;
      if (p.kind !== "USER" || !p.userId) throw new ForbiddenError("Principal not permitted", { permissionCode });

      const user = await findAuthUser(deps.db, p.userId);
      if (!user || user.accountStatus !== "ACTIVE" || p.sessionVersion === null || BigInt(user.sessionVersion) !== p.sessionVersion) {
        throw new UnauthenticatedError("Session is no longer valid");
      }

      if (scope.type === "HOSPITAL" && ctx.activeHospitalId !== null && ctx.activeHospitalId !== scope.hospitalId) {
        throw new TenantViolationError("Cross-tenant access blocked", {
          activeHospitalId: ctx.activeHospitalId,
          requestedHospitalId: scope.hospitalId,
          permissionCode,
        });
      }

      const now = (deps.now ?? (() => new Date()))();
      const grants = await findGrantsForPermission(deps.db, p.userId, permissionCode, now);
      const hospitalDistrictId = scope.type === "HOSPITAL" ? await findHospitalDistrict(deps.db, scope.hospitalId) : null;
      const decision = decide(grants, scope, hospitalDistrictId);
      if (decision !== "ALLOW") {
        throw new ForbiddenError("Not permitted", { permissionCode, scope: scope.type, reason: decision });
      }

      if (requiresDeployment(permissionCode)) {
        if (scope.type !== "HOSPITAL") {
          throw new ForbiddenError("Not permitted", { permissionCode, scope: scope.type, reason: "DEPLOYMENT_NEEDS_HOSPITAL_SCOPE" });
        }
        const today = utcDay(now);
        const deployments = await findDeploymentsAtHospital(deps.db, p.userId, scope.hospitalId);
        if (!deployments.some((d) => isDeploymentActive(d, today))) {
          throw new ForbiddenError("Not permitted", { permissionCode, scope: scope.type, reason: "NO_ACTIVE_DEPLOYMENT" });
        }
      }
    },
  };
}
