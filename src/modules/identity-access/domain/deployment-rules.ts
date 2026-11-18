// Pure deployment rules: no database, no framework (D-34).

export interface DeploymentRow {
  hospitalId: string;
  employmentStatus: string;
  /** `YYYY-MM-DD` as returned for a DATE column (or a Date at UTC midnight). */
  effectiveFrom: string | Date;
  effectiveTo: string | Date | null;
}

/** Calendar day (UTC) of an instant as `YYYY-MM-DD`. Which time zone the hospital's day follows is an open decision (D-34). */
export const utcDay = (d: Date): string => d.toISOString().slice(0, 10);

const asDay = (v: string | Date): string => (typeof v === "string" ? v.slice(0, 10) : utcDay(v));

/**
 * A deployment counts only while the status is ACTIVE (not ON_LEAVE, SUSPENDED or ENDED) and `today` is inside
 * [effectiveFrom, effectiveTo]; both ends are inclusive and effectiveTo may be open.
 */
export function isDeploymentActive(row: DeploymentRow, today: string): boolean {
  if (row.employmentStatus !== "ACTIVE") return false;
  if (asDay(row.effectiveFrom) > today) return false;
  return row.effectiveTo === null || asDay(row.effectiveTo) >= today;
}

/**
 * Permissions that need an active deployment at the hospital where they are used. The Roles Matrix says
 * "where required" without listing them, so the list is configuration the owners decide, not code (D-34).
 * Empty until then: the mechanism is built and tested, nothing is gated by default.
 */
export const DEPLOYMENT_REQUIRED_PERMISSIONS: ReadonlySet<string> = new Set<string>();
