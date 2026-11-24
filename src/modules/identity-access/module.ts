import type { ModuleManifest } from "@/shared/module";
import { ROLE_ASSIGNMENT_CHANGED, SESSION_REVOKED, USER_ACCOUNT_ACTIVATED, USER_PASSWORD_RESET, PATIENT_PORTAL_ACTIVATED, PATIENT_SESSION_REVOKED, PATIENT_PASSWORD_RESET, PATIENT_RECOVERY_ISSUED, USER_MFA_ENROLLED, USER_MFA_RESET } from "./events";
import { M01_PERMISSIONS } from "./permissions";

export const manifest: ModuleManifest = {
  id: "M01",
  slug: "identity-access",
  name: "Identity, Authentication, Authorization and Tenancy",
  status: "IN_PROGRESS",
  dependsOn: ["M03"], // patient registration protects CNIC/phone through the M03 public API (D-47)
  ownedModels: ["GlobalUser", "UserCredential", "Role", "Permission", "RolePermission", "UserRoleAssignment", "StaffDeployment", "OneTimeCodeChallenge",
    "PatientCredential", "PatientOtpVerification", "PatientAuthToken", "PatientSession", "PatientRefreshToken", "PatientAssistedRecovery", "StaffMfaFactor", "StaffMfaBackupCode"],
  permissions: M01_PERMISSIONS,
  publishedEvents: [ROLE_ASSIGNMENT_CHANGED, SESSION_REVOKED, USER_ACCOUNT_ACTIVATED, USER_PASSWORD_RESET, PATIENT_PORTAL_ACTIVATED, PATIENT_SESSION_REVOKED, PATIENT_PASSWORD_RESET, PATIENT_RECOVERY_ISSUED, USER_MFA_ENROLLED, USER_MFA_RESET],
};
