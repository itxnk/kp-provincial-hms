/**
 * PUBLIC API of M01 Identity, Authentication, Authorization and Tenancy.
 * Other modules and src/app may import ONLY from "@/modules/identity-access" (this file).
 * Export commands, queries and types here as they are built. Keep internals private.
 */
export { manifest } from "./module";
export { seedAccessCatalogue, deterministicUuid } from "./seed/seed-access-catalogue";
export type { SeedResult } from "./seed/seed-access-catalogue";
export { authenticateStaff } from "./commands/authenticate-staff";
export type { AuthenticateStaffDeps, AuthenticateStaffInput, AuthenticateStaffResult } from "./commands/authenticate-staff";
export { loadLoginPolicy, DEV_LOGIN_POLICY } from "./domain/login-policy";
export type { LoginPolicy } from "./domain/login-policy";
export { PASSWORD_HASH_ALGORITHM } from "./domain/password-hasher";
export type { PasswordHasher } from "./domain/password-hasher";
export { createArgon2Hasher } from "./infra/argon2-hasher";
export { issueSessionToken, verifySessionToken, loadSessionPolicy, loadSessionSecret, DEV_SESSION_POLICY } from "./domain/session-token";
export type { SessionPolicy, SessionClaims, VerifyResult } from "./domain/session-token";
export { getCurrentPrincipal } from "./queries/get-current-principal";
export type { CurrentPrincipalResult } from "./queries/get-current-principal";
export { logoutStaff } from "./commands/logout-staff";
export { createAuthorizer } from "./queries/create-authorizer";
export { assignmentCovers, decide, allowedPermissionCodes } from "./domain/scope-rules";
export type { GrantRow, Decision, PermissionGrantRow } from "./domain/scope-rules";
export { getGrantedPermissions } from "./queries/get-granted-permissions";
export { isDeploymentActive, utcDay, DEPLOYMENT_REQUIRED_PERMISSIONS } from "./domain/deployment-rules";
export type { DeploymentRow } from "./domain/deployment-rules";
export { getActiveAssignments } from "./queries/get-active-assignments";
export {
  resolveWorkspaceAccess,
  canOpenHospital,
  roleNamesForHospital,
  commandRoleNames,
} from "./domain/workspace-access";
export type { ActiveAssignment, WorkspaceAccess } from "./domain/workspace-access";
// D-93 (PROPOSED): reconcile existing privileged assignments with IAM-002 MFA policy.
export { enforcePrivilegedMfaPolicy } from "./commands/enforce-privileged-mfa-policy";
export type { EnforcePrivilegedMfaPolicyDeps, EnforcePrivilegedMfaPolicyResult } from "./commands/enforce-privileged-mfa-policy";
export { assignRole } from "./commands/assign-role";
export type { AssignRoleDeps, AssignRoleCommandInput, AssignRoleResult } from "./commands/assign-role";
export { revokeRoleAssignment } from "./commands/revoke-role-assignment";
export type { RevokeRoleAssignmentDeps, RevokeRoleAssignmentResult } from "./commands/revoke-role-assignment";
export { listAssignmentsForUser } from "./queries/list-assignments-for-user";
export type { AssignmentView } from "./queries/list-assignments-for-user";
export { DEFAULT_ASSIGNMENT_POLICY } from "./domain/assignment-rules";
export type { AssignmentPolicy, AssignmentScope } from "./domain/assignment-rules";
export { ROLE_ASSIGNMENT_CHANGED } from "./events";
export { revokeSessions } from "./commands/revoke-sessions";
export type { RevokeSessionsDeps, SessionScope } from "./commands/revoke-sessions";
export { listSecurityEvents, DEFAULT_SECURITY_EVENT_LIMIT, MAX_SECURITY_EVENT_LIMIT } from "./queries/list-security-events";
export type { SecurityEventView } from "./queries/list-security-events";
export { SESSION_REVOKED } from "./events";
export { createStaffAccount } from "./commands/create-staff-account";
export type { CreateStaffAccountDeps, CreateStaffAccountResult } from "./commands/create-staff-account";
export { activateStaffAccount } from "./commands/activate-staff-account";
export type { ActivateStaffAccountDeps, ActivateStaffAccountInput, ActivateStaffAccountResult } from "./commands/activate-staff-account";
export { loadInvitePolicy, loadPasswordPolicy, DEV_INVITE_POLICY, DEV_PASSWORD_POLICY } from "./domain/account-rules";
export type { InvitePolicy, PasswordPolicy, CreateStaffAccountInput, AccountScope } from "./domain/account-rules";
export { normalizeCnic, loadStaffIdentityKeys, DEV_STAFF_IDENTITY_KEYS } from "./domain/staff-identity";
export type { StaffIdentityKeys } from "./domain/staff-identity";
export { USER_ACCOUNT_ACTIVATED } from "./events";
export { requestPasswordReset } from "./commands/request-password-reset";
export type { RequestPasswordResetDeps, RequestPasswordResetInput, RequestPasswordResetResult } from "./commands/request-password-reset";
export { resetPassword } from "./commands/reset-password";
export type { ResetPasswordDeps, ResetPasswordInput, ResetPasswordResult } from "./commands/reset-password";
export { loadResetPolicy, DEV_RESET_POLICY } from "./domain/reset-rules";
export type { ResetPolicy, ResetCodeSender, ResetCodeMessage } from "./domain/reset-rules";
export { createSimulatedResetCodeSender } from "./infra/simulated-reset-code-sender";
export { USER_PASSWORD_RESET } from "./events";
export { DEV_CLIENT_LOGIN_LIMIT } from "./commands/authenticate-staff";

// Patient registration and login (PA, D-47..D-52). Pure rules so far (PA-2); commands arrive with PA-3 onward.
export { loadPatientAuthPolicy, DEV_PATIENT_AUTH_POLICY } from "./domain/patient-auth-policy";
export type { PatientAuthPolicy } from "./domain/patient-auth-policy";
export { OTP_PURPOSES, isOtpShape, generateOtp, hashOtp, otpHashMatches, decideSend, evaluateOtpAttempt } from "./domain/patient-otp-rules";
export type { OtpPurpose, OtpRow, OtpOutcome, SendDecision } from "./domain/patient-otp-rules";
export {
  generateOpaqueToken, hashOpaqueToken, isOpaqueTokenShape, checkAuthToken, issuePatientAccessToken, verifyPatientAccessToken,
} from "./domain/patient-token-rules";
export type { AuthTokenPurpose, TokenRow, TokenCheck, PatientAccessClaims, PatientAccessVerify } from "./domain/patient-token-rules";
export { validateNewPassword, afterFailure, afterSuccess, isLocked, canAuthenticate } from "./domain/patient-password-rules";
export type { LockState } from "./domain/patient-password-rules";

// PA-3 registration commands (report 3.1, 3.4, 3.5). Registration never creates a session.
export { lookupPatient } from "./commands/lookup-patient";
export type { LookupPatientDeps, LookupPatientInput, LookupPatientResult } from "./commands/lookup-patient";
export { registerPatient } from "./commands/register-patient";
export type { RegisterPatientDeps, RegisterPatientInput, RegisterPatientResult } from "./commands/register-patient";
export { resendRegistrationOtp } from "./commands/resend-registration-otp";
export type { ResendRegistrationOtpDeps, ResendRegistrationOtpInput, ResendRegistrationOtpResult } from "./commands/resend-registration-otp";
export { verifyRegistrationOtp } from "./commands/verify-registration-otp";
export type { VerifyRegistrationOtpDeps, VerifyRegistrationOtpInput, VerifyRegistrationOtpResult } from "./commands/verify-registration-otp";
export { setPatientPassword } from "./commands/set-patient-password";
export type { SetPatientPasswordDeps, SetPatientPasswordInput, SetPatientPasswordResult } from "./commands/set-patient-password";
export type { PatientAuthDeps } from "./commands/patient-auth-support";
export { loadPatientRequestLimits, DEV_PATIENT_REQUEST_LIMITS } from "./domain/patient-request-limits";
export type { PatientRequestLimits } from "./domain/patient-request-limits";
export type { PatientOtpSender, PatientOtpMessage } from "./domain/patient-otp-sender";
export { createSimulatedPatientOtpSender } from "./infra/simulated-patient-otp-sender";
export { PATIENT_PORTAL_ACTIVATED } from "./events";

// Patient login and sessions (PA-4, report 3.7, 4D; D-51, D-52).
export { loginPatientWithPassword } from "./commands/login-patient-with-password";
export type { LoginPatientWithPasswordDeps, LoginPatientWithPasswordInput, LoginPatientWithPasswordResult } from "./commands/login-patient-with-password";
export { requestPatientLoginOtp } from "./commands/request-patient-login-otp";
export type { RequestPatientLoginOtpDeps, RequestPatientLoginOtpInput, RequestPatientLoginOtpResult } from "./commands/request-patient-login-otp";
export { verifyPatientLoginOtp } from "./commands/verify-patient-login-otp";
export type { VerifyPatientLoginOtpDeps, VerifyPatientLoginOtpInput, VerifyPatientLoginOtpResult } from "./commands/verify-patient-login-otp";
export { refreshPatientSession } from "./commands/refresh-patient-session";
export type { RefreshPatientSessionDeps, RefreshPatientSessionInput, RefreshPatientSessionResult } from "./commands/refresh-patient-session";
export { logoutPatient } from "./commands/logout-patient";
export type { LogoutPatientDeps, LogoutPatientInput, LogoutPatientResult } from "./commands/logout-patient";
export { getCurrentPatient } from "./commands/get-current-patient";
export type { GetCurrentPatientDeps, GetCurrentPatientResult } from "./commands/get-current-patient";
export type { PatientSessionDeps, StartedPatientSession } from "./commands/patient-session-support";
export { decideRefresh, newSessionTimes, withinSession, sessionIsLive } from "./domain/patient-session-rules";
export type { RefreshDecision, SessionTimes } from "./domain/patient-session-rules";
export { PATIENT_SESSION_REVOKED } from "./events";

// Patient password recovery (PA-5, report 3.8; D-58).
export { forgotPatientPassword } from "./commands/forgot-patient-password";
export type { ForgotPatientPasswordDeps, ForgotPatientPasswordInput, ForgotPatientPasswordResult } from "./commands/forgot-patient-password";
export { verifyForgotPasswordOtp } from "./commands/verify-forgot-password-otp";
export type { VerifyForgotPasswordOtpDeps, VerifyForgotPasswordOtpInput, VerifyForgotPasswordOtpResult } from "./commands/verify-forgot-password-otp";
export { resetPatientPassword, PASSWORD_RESET_REASON } from "./commands/reset-patient-password";
export type { ResetPatientPasswordDeps, ResetPatientPasswordInput, ResetPatientPasswordResult } from "./commands/reset-patient-password";
export { PATIENT_PASSWORD_RESET } from "./events";

export { removeAbandonedRegistrations, runAbandonedRegistrationCleanup, MIN_PENDING_RETENTION_SECONDS, MAX_CLEANUP_BATCH } from "./commands/remove-abandoned-registrations";
export type { CleanupRunResult, RemoveAbandonedRegistrationsDeps, RemoveAbandonedRegistrationsInput, RemoveAbandonedRegistrationsResult } from "./commands/remove-abandoned-registrations";

// PD-4 (D-71): doctor identity for patient-facing views (name only) and the doctor_id -> deployment ids mapping.
export { filterActiveDeploymentIds, listActiveDeploymentsForUser, listDeploymentIdsForUser, listDoctorsByDeploymentIds, listUserNames, listClinicDeployments } from "./queries/doctor-deployment-lookup";
export type { ActiveDeployment, ClinicDeployment, DeploymentDoctor, UserName } from "./queries/doctor-deployment-lookup";

// Signed-in "change my password" (patient and staff).
export { changePatientPassword } from "./commands/change-patient-password";
export type { ChangePatientPasswordDeps, ChangePatientPasswordInput, ChangePatientPasswordResult } from "./commands/change-patient-password";
export { changeStaffPassword } from "./commands/change-staff-password";
export type { ChangeStaffPasswordDeps, ChangeStaffPasswordInput, ChangeStaffPasswordResult } from "./commands/change-staff-password";

// Claiming a portal account for a hospital-created patient (PA-9).
export { claimPatientAccount } from "./commands/claim-patient-account";
export type { ClaimPatientAccountDeps, ClaimPatientAccountInput, ClaimPatientAccountResult } from "./commands/claim-patient-account";
export { issueAssistedRecovery, ASSISTED_RECOVERY_PERMISSION } from "./commands/issue-assisted-recovery";
export type { IssueAssistedRecoveryDeps, IssueAssistedRecoveryInput, IssueAssistedRecoveryResult } from "./commands/issue-assisted-recovery";
export { verifyAssistedRecovery } from "./commands/verify-assisted-recovery";
export type { VerifyAssistedRecoveryDeps, VerifyAssistedRecoveryInput, VerifyAssistedRecoveryResult } from "./commands/verify-assisted-recovery";
export { ASSISTED_RECOVERY_REASONS, isAssistedRecoveryReason, isRecoveryCodeShape, generateRecoveryCode, hashRecoveryCode, evaluateRecoveryAttempt } from "./domain/assisted-recovery-rules";
export type { AssistedRecoveryReason } from "./domain/assisted-recovery-rules";
export { PATIENT_RECOVERY_ISSUED } from "./events";

// Staff portal screens: directory, catalogue viewer, deployments.
export { listStaffAccounts, STAFF_ACCOUNT_STATUSES } from "./queries/list-staff-accounts";
export type { StaffAccountView } from "./queries/list-staff-accounts";
export { listRoleCatalogue } from "./queries/list-role-catalogue";
export type { RoleCatalogueEntry } from "./queries/list-role-catalogue";
export { listStaffDeployments, listHospitalStaff, deployStaff, changeDeploymentStatus, DEPLOYMENT_STATUSES } from "./commands/staff-deployments";
export type { DeploymentView } from "./commands/staff-deployments";

// C-5 (D-78, closes G-10): change the mobile number with a code sent to the NEW number.
export { requestPatientPhoneChange } from "./commands/request-patient-phone-change";
export type { RequestPatientPhoneChangeDeps, RequestPatientPhoneChangeInput, RequestPatientPhoneChangeResult } from "./commands/request-patient-phone-change";
export { verifyPatientPhoneChange } from "./commands/verify-patient-phone-change";
export type { VerifyPatientPhoneChangeDeps, VerifyPatientPhoneChangeInput, VerifyPatientPhoneChangeResult, PhoneChangeNotifyFn } from "./commands/verify-patient-phone-change";
export type { PatientNoticeSender, PhoneChangedNotice } from "./domain/patient-notice-sender";
export { createSimulatedPatientNoticeSender } from "./infra/simulated-patient-notice-sender";

// C-7: real SMS / email delivery, chosen by environment (simulated senders stay the default).
export { createPatientOtpSender, createPatientNoticeSender, createResetCodeSender } from "./infra/delivery";

// C-8 (D-85, PROPOSED): staff MFA (TOTP).
export { beginStaffMfaEnrolment, confirmStaffMfaEnrolment, verifyStaffMfa, devStaffMfaCode, DEV_CLIENT_MFA_LIMIT } from "./commands/staff-mfa";
export type { StaffMfaDeps, StaffMfaInput, StaffMfaFailure, BeginEnrolmentResult, ConfirmEnrolmentResult, VerifyMfaResult } from "./commands/staff-mfa";
export { resetStaffMfa } from "./commands/reset-staff-mfa";
export type { ResetStaffMfaDeps } from "./commands/reset-staff-mfa";
export { loadStaffMfaKeys, DEV_STAFF_MFA_KEYS } from "./domain/staff-mfa-keys";
export type { StaffMfaKeys } from "./domain/staff-mfa-keys";
export { MFA_CHALLENGE_SECONDS, verifyMfaChallengeToken } from "./domain/mfa-challenge-token";
