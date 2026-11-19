-- PA-1 CHECK constraints (Prisma cannot express them). Value lists: Data Dictionary, plus the report's PENDING/ACTIVE/DISABLED (D-49) and OTP purposes (report 3.4).
ALTER TABLE "Patient"
  ADD CONSTRAINT "ck_patient_identity_status" CHECK ("identityStatus" IN ('PENDING','VERIFIED','FAILED','UNAVAILABLE','UNVERIFIED_EMERGENCY')),
  ADD CONSTRAINT "ck_patient_record_status" CHECK ("recordStatus" IN ('ACTIVE','MERGED','INACTIVE')),
  ADD CONSTRAINT "ck_patient_portal_status" CHECK ("portalStatus" IS NULL OR "portalStatus" IN ('PENDING','ACTIVE','DISABLED')),
  ADD CONSTRAINT "ck_patient_merge" CHECK (("recordStatus" = 'MERGED') = ("mergedIntoPatientId" IS NOT NULL) AND "mergedIntoPatientId" IS DISTINCT FROM "patientId");

ALTER TABLE "PatientIdentity"
  ADD CONSTRAINT "ck_patient_identity_type" CHECK ("identityType" IN ('CNIC','B_FORM')),
  ADD CONSTRAINT "ck_patient_identity_verification" CHECK ("verificationStatus" IN ('PENDING','VERIFIED','FAILED','UNAVAILABLE','SIMULATED')),
  -- A self-entered CNIC can never be recorded as officially verified (report 3.2).
  ADD CONSTRAINT "ck_patient_identity_self_declared" CHECK ("verificationSource" <> 'SELF_DECLARED' OR "verificationStatus" IN ('PENDING','UNAVAILABLE','FAILED'));

ALTER TABLE "PatientCredential"
  ADD CONSTRAINT "ck_patient_credential_attempts" CHECK ("failedAttemptCount" >= 0);

ALTER TABLE "PatientOtpVerification"
  ADD CONSTRAINT "ck_patient_otp_purpose" CHECK ("purpose" IN ('REGISTRATION','LOGIN','FORGOT_PASSWORD')),
  ADD CONSTRAINT "ck_patient_otp_attempts" CHECK ("attempts" >= 0),
  ADD CONSTRAINT "ck_patient_otp_expiry" CHECK ("expiresAt" > "createdAt"),
  -- A verified OTP is spent at the same moment (single use, report 3.4).
  ADD CONSTRAINT "ck_patient_otp_verified_used" CHECK ("verifiedAt" IS NULL OR "isUsed"),
  -- The code is hashed: a 6-digit code stored as text would be 6 bytes; a keyed SHA-256 is 32.
  ADD CONSTRAINT "ck_patient_otp_hash_size" CHECK (octet_length("otpHash") = 32);

ALTER TABLE "PatientAuthToken"
  ADD CONSTRAINT "ck_patient_auth_token_purpose" CHECK ("purpose" IN ('SETUP_PASSWORD','RESET_PASSWORD')),
  ADD CONSTRAINT "ck_patient_auth_token_expiry" CHECK ("expiresAt" > "createdAt"),
  ADD CONSTRAINT "ck_patient_auth_token_hash_size" CHECK (octet_length("tokenHash") = 32);

ALTER TABLE "PatientSession"
  ADD CONSTRAINT "ck_patient_session_method" CHECK ("authMethod" IN ('PASSWORD','OTP')),
  ADD CONSTRAINT "ck_patient_session_expiry" CHECK ("expiresAt" > "createdAt"),
  ADD CONSTRAINT "ck_patient_session_revoke" CHECK (("revokedAt" IS NULL) = ("revokeReason" IS NULL));

ALTER TABLE "PatientRefreshToken"
  ADD CONSTRAINT "ck_patient_refresh_expiry" CHECK ("expiresAt" > "createdAt"),
  ADD CONSTRAINT "ck_patient_refresh_hash_size" CHECK (octet_length("tokenHash") = 32);

-- Patient-driven audit events (registration, login, password reset) have no GlobalUser actor: add PATIENT (D-48). Earlier migration is not edited.
ALTER TABLE "AuditEvent" DROP CONSTRAINT "ck_audit_event_actor_type";
ALTER TABLE "AuditEvent" ADD CONSTRAINT "ck_audit_event_actor_type" CHECK ("actorType" IN ('USER','SERVICE','SYSTEM','PATIENT'));
