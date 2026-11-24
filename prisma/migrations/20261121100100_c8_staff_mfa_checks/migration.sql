-- C-8 (D-85): rules the database itself enforces for staff MFA.
ALTER TABLE "StaffMfaFactor"
  ADD CONSTRAINT "ck_staff_mfa_factor_status" CHECK ("status" IN ('PENDING','ACTIVE')),
  ADD CONSTRAINT "ck_staff_mfa_factor_active_confirmed" CHECK ("status" <> 'ACTIVE' OR "confirmedAt" IS NOT NULL),
  ADD CONSTRAINT "ck_staff_mfa_factor_step" CHECK ("lastUsedStep" IS NULL OR "lastUsedStep" >= 0),
  ADD CONSTRAINT "ck_staff_mfa_factor_secret_size" CHECK (octet_length("secretEncrypted") >= 30);
ALTER TABLE "StaffMfaBackupCode"
  ADD CONSTRAINT "ck_staff_mfa_backup_hash_size" CHECK (octet_length("codeHash") = 32);
