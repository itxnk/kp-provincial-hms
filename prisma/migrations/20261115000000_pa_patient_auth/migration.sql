-- PA-1 (D-47..D-52): Patient, PatientIdentity (M03) and the patient login tables (M01). Mirrors prisma/schema.prisma; Prisma default naming.
-- Written by hand (the Prisma engine was not available); run `prisma migrate dev` and confirm it reports NO drift.

CREATE TABLE "Patient" (
    "patientId" UUID NOT NULL,
    "fullName" VARCHAR(200) NOT NULL,
    "dateOfBirth" DATE,
    "genderCode" VARCHAR(24),
    "phoneEncrypted" BYTEA,
    "phoneLookupHash" BYTEA,
    "addressEncrypted" BYTEA,
    "identityStatus" VARCHAR(24) NOT NULL,
    "recordStatus" VARCHAR(24) NOT NULL,
    "mergedIntoPatientId" UUID,
    "portalStatus" VARCHAR(16),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Patient_pkey" PRIMARY KEY ("patientId")
);

CREATE TABLE "PatientIdentity" (
    "patientIdentityId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "identityType" VARCHAR(20) NOT NULL,
    "identityNumberEncrypted" BYTEA NOT NULL,
    "identityLookupHash" BYTEA NOT NULL,
    "verificationStatus" VARCHAR(24) NOT NULL,
    "verificationSource" VARCHAR(30) NOT NULL,
    "verifiedAt" TIMESTAMPTZ(6),
    "isPrimary" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "PatientIdentity_pkey" PRIMARY KEY ("patientIdentityId")
);

CREATE TABLE "PatientCredential" (
    "patientCredentialId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "hashAlgorithm" VARCHAR(24) NOT NULL,
    "passwordChangedAt" TIMESTAMPTZ(6) NOT NULL,
    "failedAttemptCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(6),
    "lastLoginAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "PatientCredential_pkey" PRIMARY KEY ("patientCredentialId")
);

CREATE TABLE "PatientOtpVerification" (
    "patientOtpVerificationId" UUID NOT NULL,
    "patientId" UUID,
    "phoneEncrypted" BYTEA NOT NULL,
    "phoneLookupHash" BYTEA NOT NULL,
    "otpHash" BYTEA NOT NULL,
    "purpose" VARCHAR(20) NOT NULL,
    "attempts" SMALLINT NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMPTZ(6),
    CONSTRAINT "PatientOtpVerification_pkey" PRIMARY KEY ("patientOtpVerificationId")
);

CREATE TABLE "PatientAuthToken" (
    "patientAuthTokenId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "patientOtpVerificationId" UUID NOT NULL,
    "purpose" VARCHAR(20) NOT NULL,
    "tokenHash" BYTEA NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientAuthToken_pkey" PRIMARY KEY ("patientAuthTokenId")
);

CREATE TABLE "PatientSession" (
    "patientSessionId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "authMethod" VARCHAR(12) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "revokeReason" VARCHAR(40),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientSession_pkey" PRIMARY KEY ("patientSessionId")
);

CREATE TABLE "PatientRefreshToken" (
    "patientRefreshTokenId" UUID NOT NULL,
    "patientSessionId" UUID NOT NULL,
    "tokenHash" BYTEA NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "rotatedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientRefreshToken_pkey" PRIMARY KEY ("patientRefreshTokenId")
);

CREATE INDEX "Patient_phoneLookupHash_idx" ON "Patient"("phoneLookupHash");
CREATE INDEX "Patient_portalStatus_createdAt_idx" ON "Patient"("portalStatus", "createdAt");
CREATE UNIQUE INDEX "PatientIdentity_identityLookupHash_key" ON "PatientIdentity"("identityLookupHash");
CREATE INDEX "PatientIdentity_patientId_idx" ON "PatientIdentity"("patientId");
CREATE UNIQUE INDEX "PatientCredential_patientId_key" ON "PatientCredential"("patientId");
CREATE INDEX "PatientOtpVerification_patientId_purpose_isUsed_idx" ON "PatientOtpVerification"("patientId", "purpose", "isUsed");
CREATE INDEX "PatientOtpVerification_phoneLookupHash_purpose_createdAt_idx" ON "PatientOtpVerification"("phoneLookupHash", "purpose", "createdAt");
CREATE UNIQUE INDEX "PatientAuthToken_tokenHash_key" ON "PatientAuthToken"("tokenHash");
CREATE INDEX "PatientAuthToken_patientId_purpose_idx" ON "PatientAuthToken"("patientId", "purpose");
CREATE INDEX "PatientSession_patientId_revokedAt_idx" ON "PatientSession"("patientId", "revokedAt");
CREATE UNIQUE INDEX "PatientRefreshToken_tokenHash_key" ON "PatientRefreshToken"("tokenHash");
CREATE INDEX "PatientRefreshToken_patientSessionId_idx" ON "PatientRefreshToken"("patientSessionId");

ALTER TABLE "Patient" ADD CONSTRAINT "Patient_mergedIntoPatientId_fkey" FOREIGN KEY ("mergedIntoPatientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientIdentity" ADD CONSTRAINT "PatientIdentity_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientCredential" ADD CONSTRAINT "PatientCredential_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientOtpVerification" ADD CONSTRAINT "PatientOtpVerification_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAuthToken" ADD CONSTRAINT "PatientAuthToken_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAuthToken" ADD CONSTRAINT "PatientAuthToken_patientOtpVerificationId_fkey" FOREIGN KEY ("patientOtpVerificationId") REFERENCES "PatientOtpVerification"("patientOtpVerificationId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientSession" ADD CONSTRAINT "PatientSession_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRefreshToken" ADD CONSTRAINT "PatientRefreshToken_patientSessionId_fkey" FOREIGN KEY ("patientSessionId") REFERENCES "PatientSession"("patientSessionId") ON DELETE RESTRICT ON UPDATE CASCADE;
-- The plain patientId column of OneTimeCodeChallenge (staff recovery table, M01) now gets its FK, as the earlier migration promised.
ALTER TABLE "OneTimeCodeChallenge" ADD CONSTRAINT "OneTimeCodeChallenge_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
