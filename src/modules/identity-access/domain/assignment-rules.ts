// Pure rules for role assignment commands: no database, no framework (D-37).
import { ValidationError } from "@/shared/errors";

export type AssignmentScope = { type: "PROVINCE" } | { type: "DISTRICT"; districtId: string } | { type: "HOSPITAL"; hospitalId: string };

export interface AssignRoleInput {
  /** The person receiving the role. */
  userId: string;
  roleCode: string;
  scope: AssignmentScope;
  /** Defaults to now. A future date is allowed: the assignment stays inert until then. */
  validFrom?: Date;
  /** null/undefined = open-ended. Must be after validFrom and after now. */
  validTo?: Date | null;
}

export interface ValidatedAssignment {
  userId: string;
  roleCode: string;
  scope: AssignmentScope;
  validFrom: Date;
  validTo: Date | null;
}

/**
 * Who may assign which roles (D-37, PROPOSED). The Roles Matrix gives the authority (`role.assignment.manage` at the scope of the
 * assignment) and says Provincial Super Admin manages Hospital Admin / Monitor assignments and privileged role administration, while
 * Hospital Admin works only inside its own hospital's delegated catalogue. The exact delegated catalogue is still TBD, so the policy is
 * injectable and the default asks for nothing the matrix does not say.
 */
export interface AssignmentPolicy {
  /** Roles whose assignment or revocation needs province-level `role.assignment.manage` (privileged roles). */
  privilegedRoleCodes: ReadonlySet<string>;
}

/**
 * Default privileged roles: the ones IAM-002 says must use MFA (Super Admin, DC, monitors, Hospital Admin), which the matrix also
 * treats as privileged role administration. PROVINCIAL_POLICY_AUTHORITY is NOT listed: the matrix says only the competent government
 * process assigns it and the delegation is TBD (SEC-TBD-01), so it needs the owner's decision rather than a guess here.
 */
export const DEFAULT_ASSIGNMENT_POLICY: AssignmentPolicy = {
  privilegedRoleCodes: new Set(["PROVINCIAL_SUPER_ADMIN", "DEPUTY_COMMISSIONER", "PROVINCIAL_MONITOR", "HOSPITAL_MONITOR", "HOSPITAL_ADMIN"]),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

// AuditEvent.reasonCode is VARCHAR(40).
const REASON_CODE = /^[A-Za-z0-9_.-]{2,40}$/;
export function validateReasonCode(v: string | null | undefined): string | null {
  if (v === undefined || v === null) return null;
  if (!REASON_CODE.test(v)) throw new ValidationError("Reason code must be 2-40 letters, digits, dots, hyphens or underscores", { field: "reasonCode" });
  return v;
}

/** Shape and window checks only. Existence of the user, role and place is checked inside the transaction. */
export function validateAssignInput(input: AssignRoleInput, now: Date): ValidatedAssignment {
  if (!isUuid(input.userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  if (typeof input.roleCode !== "string" || input.roleCode.length < 2 || input.roleCode.length > 60) {
    throw new ValidationError("Role code is not valid", { field: "roleCode" });
  }
  const s = input.scope;
  if (!s || (s.type !== "PROVINCE" && s.type !== "DISTRICT" && s.type !== "HOSPITAL")) throw new ValidationError("Scope is not valid", { field: "scope" });
  if (s.type === "DISTRICT") {
    // D-14 is open: AuditEvent has no districtId, and the log says no command may audit at DISTRICT scope until it is decided.
    throw new ValidationError("District-scope assignment is not available yet", { field: "scope" });
  }
  if (s.type === "HOSPITAL" && !isUuid(s.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "scope.hospitalId" });

  const validFrom = input.validFrom ?? now;
  if (!(validFrom instanceof Date) || Number.isNaN(validFrom.getTime())) throw new ValidationError("Start date is not valid", { field: "validFrom" });
  const validTo = input.validTo ?? null;
  if (validTo !== null) {
    if (!(validTo instanceof Date) || Number.isNaN(validTo.getTime())) throw new ValidationError("End date is not valid", { field: "validTo" });
    if (validTo.getTime() <= validFrom.getTime()) throw new ValidationError("End date must be after the start date", { field: "validTo" });
    if (validTo.getTime() <= now.getTime()) throw new ValidationError("End date must be in the future", { field: "validTo" });
  }
  return { userId: input.userId, roleCode: input.roleCode, scope: s, validFrom, validTo };
}

/** Existing ACTIVE assignment for the same user, role and place: same window means a retry (idempotent), a different window is a conflict. */
export function sameWindow(
  existing: { validFrom: Date; validTo: Date | null },
  wanted: { validFrom: Date; validTo: Date | null },
): boolean {
  const eq = (a: Date | null, b: Date | null) => (a === null || b === null ? a === b : a.getTime() === b.getTime());
  return existing.validFrom.getTime() === wanted.validFrom.getTime() && eq(existing.validTo, wanted.validTo);
}

/**
 * New validTo when an assignment is revoked. A started assignment ends now (so reports show when it stopped); an assignment that has
 * not started yet keeps its window, because the validity CHECK needs validTo > validFrom and a REVOKED row grants nothing anyway.
 */
export function revokedValidTo(existing: { validFrom: Date; validTo: Date | null }, now: Date): Date | null {
  if (existing.validFrom.getTime() >= now.getTime()) return existing.validTo;
  if (existing.validTo === null || existing.validTo.getTime() > now.getTime()) return now;
  return existing.validTo;
}

/** Is this assignment current? Same rule as getActiveAssignments / the authorizer (status, window; the caller checks the role). */
export function isCurrentWindow(a: { status: string; validFrom: Date; validTo: Date | null }, now: Date): boolean {
  return a.status === "ACTIVE" && a.validFrom.getTime() <= now.getTime() && (a.validTo === null || a.validTo.getTime() > now.getTime());
}
