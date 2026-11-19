import type { RequestContext } from "./request-context";

/** Where a permission is being exercised. Scope types follow the canonical catalogue. */
export type ScopeRef =
  | { type: "PROVINCE" }
  | { type: "DISTRICT"; districtId: string }
  | { type: "HOSPITAL"; hospitalId: string };

/**
 * The single server-side authorization entry point (matrix Appendix B: requirePermission(permissionCode, scope, resource)).
 * M01 provides the real implementation; modules receive it as a dependency so they never hard-code role checks.
 * Throws UnauthenticatedError / ForbiddenError / TenantViolationError; resolves when the action is allowed.
 */
export interface Authorizer {
  require(ctx: RequestContext, permissionCode: string, scope: ScopeRef): Promise<void>;
}
