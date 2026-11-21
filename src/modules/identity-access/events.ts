/** Domain events M01 publishes through the outbox. Names follow the module spec's [PROPOSED] list; more are added with their commands. */
export const ROLE_ASSIGNMENT_CHANGED = "role.assignment.changed";
export const SESSION_REVOKED = "session.revoked";
export const USER_ACCOUNT_ACTIVATED = "user.account.activated";
export const USER_PASSWORD_RESET = "user.password.reset";
export const PATIENT_PORTAL_ACTIVATED = "patient.portal.activated";
export const PATIENT_SESSION_REVOKED = "patient.session.revoked";
export const PATIENT_PASSWORD_RESET = "patient.password.reset";
export const PATIENT_RECOVERY_ISSUED = "patient.recovery.issued";
export const USER_MFA_ENROLLED = "user.mfa.enrolled";
export const USER_MFA_RESET = "user.mfa.reset";
