import { ForbiddenError, TenantViolationError, ValidationError } from "./errors";
import type { RequestContext } from "./request-context";

/**
 * Tenant guard (D-32). The hospital for hospital-owned data always comes from the server-resolved context,
 * never from a value the client sent.
 */

/** The active hospital of this request. A hospital-level read or write without one is refused. */
export function requireActiveHospital(ctx: RequestContext): string {
  if (!ctx.activeHospitalId) throw new ForbiddenError("No active hospital for this request");
  return ctx.activeHospitalId;
}

/**
 * Use when a client also sent a hospital id (URL, form field, DTO). It must equal the active hospital,
 * otherwise it is a cross-tenant attempt. Returns the trusted id.
 */
export function assertSameTenant(ctx: RequestContext, clientSuppliedHospitalId: string | null | undefined): string {
  const active = requireActiveHospital(ctx);
  if (clientSuppliedHospitalId != null && clientSuppliedHospitalId !== active) {
    throw new TenantViolationError("Cross-tenant access blocked", { activeHospitalId: active, requestedHospitalId: clientSuppliedHospitalId });
  }
  return active;
}

/** The placeholder a query writes where its hospital filter belongs. */
export const TENANT_PLACEHOLDER = "{{tenant}}";

/**
 * Builds a query whose hospital filter is forced from the context. The SQL must contain `{{tenant}}`
 * (a query that forgot it is rejected, so the filter cannot be left out by accident). The placeholder becomes
 * `<column> = $n::uuid`, with the active hospital appended as the last bound parameter.
 *   tenantQuery(ctx, `SELECT * FROM "Ward" WHERE {{tenant}} AND "isActive"`, [], '"hospitalId"')
 */
export function tenantQuery(
  ctx: RequestContext,
  sql: string,
  params: unknown[] = [],
  column = '"hospitalId"',
): { sql: string; params: unknown[] } {
  if (!sql.includes(TENANT_PLACEHOLDER)) throw new ValidationError(`Tenant query must contain ${TENANT_PLACEHOLDER}`);
  if (sql.split(TENANT_PLACEHOLDER).length > 2) throw new ValidationError(`Tenant query must contain ${TENANT_PLACEHOLDER} once`);
  const hospitalId = requireActiveHospital(ctx);
  return { sql: sql.replace(TENANT_PLACEHOLDER, `${column} = $${params.length + 1}::uuid`), params: [...params, hospitalId] };
}
