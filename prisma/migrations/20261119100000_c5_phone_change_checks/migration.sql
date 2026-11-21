-- C-5 (phone change with a code sent to the NEW number, D-78). No new table: a PHONE_CHANGE row of PatientOtpVerification holds the pending number
-- (phoneEncrypted / phoneLookupHash are the NEW number) and the keyed hash of the code. Earlier migrations are not edited.
ALTER TABLE "PatientOtpVerification" DROP CONSTRAINT "ck_patient_otp_purpose";
ALTER TABLE "PatientOtpVerification"
  ADD CONSTRAINT "ck_patient_otp_purpose" CHECK ("purpose" IN ('REGISTRATION','LOGIN','FORGOT_PASSWORD','PHONE_CHANGE')),
  -- A phone-change code always belongs to a signed-in patient.
  ADD CONSTRAINT "ck_patient_otp_phone_change_patient" CHECK ("purpose" <> 'PHONE_CHANGE' OR "patientId" IS NOT NULL);
