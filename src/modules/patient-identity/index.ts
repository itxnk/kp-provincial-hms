/**
 * PUBLIC API of M03 Patient Identity, Registration and Guardian Access.
 * Only this file may be imported from outside the module. Export commands, queries and types here.
 * Built so far (PA-1/PA-2, D-47): protection of patient CNIC and phone. PA-3 adds the pending-patient write and the portal lookups used by M01's patient registration.
 */
export { manifest } from "./module";
export {
  normalizePatientCnic,
  normalizePkMobile,
  loadPatientProtectionKeys,
  DEV_PATIENT_PROTECTION_KEYS,
  encryptPatientField,
  decryptPatientField,
  patientIdentityLookupHash,
  patientPhoneLookupHash,
  protectPatientCnic,
  protectPatientPhone,
} from "./domain/patient-protection";
export type { PatientProtectionKeys } from "./domain/patient-protection";
export { DEV_REGISTRATION_RULES, validateRegistration } from "./domain/registration-rules";
export type { RegistrationRules, RegistrationInput, ValidRegistration, RegistrationValidation } from "./domain/registration-rules";
export { createPendingPatient } from "./commands/create-pending-patient";
export type { CreatePendingPatientResult } from "./commands/create-pending-patient";
export { findPortalPatientByCnic, findPortalPatientById, activatePortalPatient, findClaimCandidate, startPortalClaim } from "./queries/patient-lookup";
export type { PatientPortalView, ClaimCandidate } from "./queries/patient-lookup";
export { findAbandonedPendingPatients, removePendingPatients } from "./commands/remove-abandoned-pending-patients";

// PD-2 (D-62): the patient's own profile for the dashboard.
export { getPatientProfile } from "./queries/get-patient-profile";
export type { PatientProfile } from "./queries/get-patient-profile";
export { updatePatientContact } from "./commands/update-patient-contact";
export type { UpdatePatientContactDeps, UpdatePatientContactInput, UpdatePatientContactResult } from "./commands/update-patient-contact";
export { validateContactUpdate, maskCnic, EDITABLE_PROFILE_FIELDS, PROFILE_ADDRESS_LIMITS } from "./domain/profile-rules";
export type { ContactUpdate, ContactUpdateValidation, ProfileFieldError } from "./domain/profile-rules";
export { PATIENT_CONTACT_UPDATED } from "./events";

// C-5 (D-78): the write of a verified phone change (called by M01 inside its own transaction).
export { changePatientPhone } from "./commands/change-patient-phone";
export type { ChangePatientPhoneInput, ChangePatientPhoneResult } from "./commands/change-patient-phone";

// Doctor's appointment list: name, date of birth and gender only.
export { listPatientSummaries } from "./queries/list-patient-summaries";
export type { PatientSummary } from "./queries/list-patient-summaries";
