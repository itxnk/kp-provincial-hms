// Pure rules: which workspaces a set of current role assignments opens (D-32, proposed).

export type ScopeType = "PROVINCE" | "DISTRICT" | "HOSPITAL";

export interface ActiveAssignment {
  assignmentId: string;
  roleCode: string;
  roleName: string;
  scopeType: ScopeType;
  districtId: string | null;
  hospitalId: string | null;
}

export interface WorkspaceAccess {
  /** Hospitals whose workspace the person may open: only through a HOSPITAL-scope assignment. */
  hospitalIds: string[];
  /** Whether the person may open the provincial command centre: any PROVINCE or DISTRICT scope assignment. */
  commandCentre: boolean;
}

export function resolveWorkspaceAccess(assignments: readonly ActiveAssignment[]): WorkspaceAccess {
  const hospitalIds = new Set<string>();
  let commandCentre = false;
  for (const a of assignments) {
    if (a.scopeType === "HOSPITAL" && a.hospitalId) hospitalIds.add(a.hospitalId);
    else if (a.scopeType === "PROVINCE" || a.scopeType === "DISTRICT") commandCentre = true;
  }
  return { hospitalIds: [...hospitalIds], commandCentre };
}

export const canOpenHospital = (access: WorkspaceAccess, hospitalId: string): boolean => access.hospitalIds.includes(hospitalId);

/** Names of the roles the person holds in one hospital (HOSPITAL scope only), without duplicates. */
export function roleNamesForHospital(assignments: readonly ActiveAssignment[], hospitalId: string): string[] {
  return [...new Set(assignments.filter((a) => a.scopeType === "HOSPITAL" && a.hospitalId === hospitalId).map((a) => a.roleName))];
}

/** Names of the roles the person holds at province or district scope, without duplicates. */
export function commandRoleNames(assignments: readonly ActiveAssignment[]): string[] {
  return [...new Set(assignments.filter((a) => a.scopeType === "PROVINCE" || a.scopeType === "DISTRICT").map((a) => a.roleName))];
}
