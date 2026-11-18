-- M01 OneTimeCodeChallenge (Data Dictionary; first used for staff PASSWORD_RESET, D-45). Mirrors prisma/schema.prisma; Prisma default naming.
-- "patientId" is a plain nullable column for now: Patient (M03) does not exist yet. Its FK is added by the migration that creates Patient.

CREATE TABLE "OneTimeCodeChallenge" (
    "oneTimeCodeChallengeId" UUID NOT NULL,
    "patientId" UUID,
    "userId" UUID,
    "destinationLookupHash" BYTEA NOT NULL,
    "codeHash" BYTEA NOT NULL,
    "purposeCode" VARCHAR(30) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "attemptCount" SMALLINT NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "OneTimeCodeChallenge_pkey" PRIMARY KEY ("oneTimeCodeChallengeId")
);

CREATE INDEX "OneTimeCodeChallenge_userId_purposeCode_status_idx" ON "OneTimeCodeChallenge"("userId", "purposeCode", "status");

ALTER TABLE "OneTimeCodeChallenge" ADD CONSTRAINT "OneTimeCodeChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
