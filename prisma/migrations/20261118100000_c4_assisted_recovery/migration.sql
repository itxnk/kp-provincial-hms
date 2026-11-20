-- C-4 (D-77): hospital-assisted recovery. A staff member verifies a patient in person and issues a one-time code (only its keyed hash is stored).
CREATE TABLE "PatientAssistedRecovery" (
    "patientAssistedRecoveryId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "issuedByUserId" UUID NOT NULL,
    "reasonCode" VARCHAR(30) NOT NULL,
    "codeHash" BYTEA NOT NULL,
    "attempts" SMALLINT NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "invalidatedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientAssistedRecovery_pkey" PRIMARY KEY ("patientAssistedRecoveryId")
);
CREATE INDEX "PatientAssistedRecovery_patientId_createdAt_idx" ON "PatientAssistedRecovery"("patientId", "createdAt");
ALTER TABLE "PatientAssistedRecovery" ADD CONSTRAINT "PatientAssistedRecovery_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAssistedRecovery" ADD CONSTRAINT "PatientAssistedRecovery_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAssistedRecovery" ADD CONSTRAINT "PatientAssistedRecovery_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A reset token now comes from either a phone code or a staff-issued code.
ALTER TABLE "PatientAuthToken" ALTER COLUMN "patientOtpVerificationId" DROP NOT NULL;
ALTER TABLE "PatientAuthToken" ADD COLUMN "patientAssistedRecoveryId" UUID;
ALTER TABLE "PatientAuthToken" ADD CONSTRAINT "PatientAuthToken_patientAssistedRecoveryId_fkey" FOREIGN KEY ("patientAssistedRecoveryId") REFERENCES "PatientAssistedRecovery"("patientAssistedRecoveryId") ON DELETE RESTRICT ON UPDATE CASCADE;
