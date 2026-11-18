-- CHECK constraints for OneTimeCodeChallenge (Prisma cannot express them). Values are the Data Dictionary lists.
ALTER TABLE "OneTimeCodeChallenge"
  ADD CONSTRAINT "ck_otc_purpose" CHECK ("purposeCode" IN ('LOGIN','PHONE_VERIFICATION','PASSWORD_RESET')),
  ADD CONSTRAINT "ck_otc_status" CHECK ("status" IN ('PENDING','VERIFIED','EXPIRED','LOCKED','CANCELLED')),
  ADD CONSTRAINT "ck_otc_one_owner" CHECK (num_nonnulls("patientId","userId") = 1),
  ADD CONSTRAINT "ck_otc_attempts" CHECK ("attemptCount" >= 0);
