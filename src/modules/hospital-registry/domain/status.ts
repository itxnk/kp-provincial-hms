export const HOSPITAL_STATUSES = ["DRAFT", "CONFIGURING", "TESTING", "READY_FOR_APPROVAL", "ACTIVE", "SUSPENDED", "RETIRED"] as const;
export type HospitalStatus = (typeof HOSPITAL_STATUSES)[number];

/**
 * Allowed status moves handled by changeHospitalStatus (D-19, PROPOSED).
 * Spec: DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED, with activation blocked until
 * checklist, evidence and approval are complete. READY_FOR_APPROVAL -> ACTIVE is deliberately NOT here: it happens only
 * through approveHospitalActivation (later slice). Un-suspending is not defined by the spec and is not implemented.
 */
const MOVES: Record<HospitalStatus, readonly HospitalStatus[]> = {
  DRAFT: ["CONFIGURING", "RETIRED"],
  CONFIGURING: ["TESTING", "RETIRED"],
  TESTING: ["READY_FOR_APPROVAL", "CONFIGURING", "RETIRED"],
  READY_FOR_APPROVAL: ["CONFIGURING", "RETIRED"],
  ACTIVE: ["SUSPENDED", "RETIRED"],
  SUSPENDED: ["RETIRED"],
  RETIRED: [],
};

export const isHospitalStatus = (v: unknown): v is HospitalStatus => HOSPITAL_STATUSES.includes(v as HospitalStatus);
export const canMove = (from: HospitalStatus, to: HospitalStatus): boolean => from !== to && MOVES[from].includes(to);
export const isActivation = (from: HospitalStatus, to: HospitalStatus): boolean => from === "READY_FOR_APPROVAL" && to === "ACTIVE";

/** Permission needed for a move: onboarding steps vs registry-level suspension/retirement (matrix section 9). */
export const permissionForMove = (to: HospitalStatus): "hospital.registry.update" | "hospital.onboarding.manage" =>
  to === "SUSPENDED" || to === "RETIRED" ? "hospital.registry.update" : "hospital.onboarding.manage";

/** Statuses in which the profile may still be edited. */
export const isProfileEditable = (s: HospitalStatus): boolean => s !== "RETIRED";
