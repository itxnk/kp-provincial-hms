-- C-8 (D-85, PROPOSED): staff multi-factor sign-in (TOTP). The secret is stored encrypted; backup codes only as keyed hashes.
CREATE TABLE "StaffMfaFactor" (
    "staffMfaFactorId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "secretEncrypted" BYTEA NOT NULL,
    "status" VARCHAR(12) NOT NULL,
    "lastUsedStep" BIGINT,
    "confirmedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "StaffMfaFactor_pkey" PRIMARY KEY ("staffMfaFactorId")
);
CREATE UNIQUE INDEX "StaffMfaFactor_userId_key" ON "StaffMfaFactor"("userId");
ALTER TABLE "StaffMfaFactor" ADD CONSTRAINT "StaffMfaFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "StaffMfaBackupCode" (
    "staffMfaBackupCodeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" BYTEA NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffMfaBackupCode_pkey" PRIMARY KEY ("staffMfaBackupCodeId")
);
CREATE UNIQUE INDEX "StaffMfaBackupCode_userId_codeHash_key" ON "StaffMfaBackupCode"("userId", "codeHash");
CREATE INDEX "StaffMfaBackupCode_userId_idx" ON "StaffMfaBackupCode"("userId");
ALTER TABLE "StaffMfaBackupCode" ADD CONSTRAINT "StaffMfaBackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
