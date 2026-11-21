ALTER TABLE "PatientAssistedRecovery"
  ADD CONSTRAINT "ck_assisted_recovery_reason" CHECK ("reasonCode" IN ('PHONE_LOST','PHONE_CHANGED','PHONE_NOT_RECEIVING','OTHER')),
  ADD CONSTRAINT "ck_assisted_recovery_attempts" CHECK ("attempts" >= 0),
  ADD CONSTRAINT "ck_assisted_recovery_expiry" CHECK ("expiresAt" > "createdAt"),
  ADD CONSTRAINT "ck_assisted_recovery_hash_size" CHECK (octet_length("codeHash") = 32),
  ADD CONSTRAINT "ck_assisted_recovery_one_end" CHECK ("usedAt" IS NULL OR "invalidatedAt" IS NULL);
-- Exactly one source for every auth token.
ALTER TABLE "PatientAuthToken"
  ADD CONSTRAINT "ck_patient_auth_token_source" CHECK (num_nonnulls("patientOtpVerificationId", "patientAssistedRecoveryId") = 1),
  ADD CONSTRAINT "ck_patient_auth_token_assisted_reset" CHECK ("patientAssistedRecoveryId" IS NULL OR "purpose" = 'RESET_PASSWORD');
