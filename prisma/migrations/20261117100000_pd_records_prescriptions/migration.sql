-- PD-6 (D-62, D-73): minimal Encounter and PatientRecordFile (M04), Medicine, MedicationOrder and MedicationOrderLine (M12). Mirrors prisma/schema.prisma; Prisma default naming.
-- Written by hand (the Prisma engine was not available); run `prisma migrate dev` and confirm it reports NO drift.
-- PatientRecordFile is not in the Data Dictionary (G-3) and MedicationOrder.releasedToPatientAt is additive (G-7): both PROPOSED (D-73).

CREATE TABLE "Encounter" (
    "encounterId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "encounterNumber" VARCHAR(40) NOT NULL,
    "encounterType" VARCHAR(12) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "departmentId" UUID,
    "openedAt" TIMESTAMPTZ(6) NOT NULL,
    "closedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Encounter_pkey" PRIMARY KEY ("encounterId")
);

CREATE TABLE "PatientRecordFile" (
    "patientRecordFileId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "encounterId" UUID,
    "authorUserId" UUID,
    "recordType" VARCHAR(30) NOT NULL,
    "recordDate" TIMESTAMPTZ(6) NOT NULL,
    "contentType" VARCHAR(100) NOT NULL,
    "storageKey" VARCHAR(255) NOT NULL,
    "releasedToPatientAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "PatientRecordFile_pkey" PRIMARY KEY ("patientRecordFileId")
);

CREATE TABLE "Medicine" (
    "medicineId" UUID NOT NULL,
    "medicineCode" VARCHAR(60) NOT NULL,
    "genericName" VARCHAR(180) NOT NULL,
    "strength" VARCHAR(80) NOT NULL,
    "dosageForm" VARCHAR(50) NOT NULL,
    "routeCode" VARCHAR(30),
    "activeIngredientCode" VARCHAR(80),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Medicine_pkey" PRIMARY KEY ("medicineId")
);

CREATE TABLE "MedicationOrder" (
    "medicationOrderId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "prescriberUserId" UUID NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "signedAt" TIMESTAMPTZ(6),
    "releasedToPatientAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "MedicationOrder_pkey" PRIMARY KEY ("medicationOrderId")
);

CREATE TABLE "MedicationOrderLine" (
    "medicationOrderLineId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "medicationOrderId" UUID NOT NULL,
    "medicineId" UUID NOT NULL,
    "doseText" VARCHAR(120) NOT NULL,
    "routeCode" VARCHAR(30) NOT NULL,
    "frequencyCode" VARCHAR(40) NOT NULL,
    "durationDays" INTEGER,
    "quantityPrescribed" DECIMAL(14,3) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "MedicationOrderLine_pkey" PRIMARY KEY ("medicationOrderLineId")
);

CREATE UNIQUE INDEX "Encounter_hospitalId_encounterNumber_key" ON "Encounter"("hospitalId", "encounterNumber");
CREATE UNIQUE INDEX "Encounter_hospitalId_encounterId_patientId_key" ON "Encounter"("hospitalId", "encounterId", "patientId");
CREATE INDEX "Encounter_patientId_openedAt_idx" ON "Encounter"("patientId", "openedAt");
CREATE INDEX "PatientRecordFile_patientId_recordDate_idx" ON "PatientRecordFile"("patientId", "recordDate");
CREATE UNIQUE INDEX "Medicine_medicineCode_key" ON "Medicine"("medicineCode");
CREATE UNIQUE INDEX "MedicationOrder_hospitalId_medicationOrderId_key" ON "MedicationOrder"("hospitalId", "medicationOrderId");
CREATE INDEX "MedicationOrder_patientId_signedAt_idx" ON "MedicationOrder"("patientId", "signedAt");
CREATE INDEX "MedicationOrderLine_hospitalId_medicationOrderId_idx" ON "MedicationOrderLine"("hospitalId", "medicationOrderId");

ALTER TABLE "Encounter" ADD CONSTRAINT "Encounter_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Encounter" ADD CONSTRAINT "Encounter_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Encounter" ADD CONSTRAINT "Encounter_hospitalId_departmentId_fkey" FOREIGN KEY ("hospitalId", "departmentId") REFERENCES "HospitalDepartment"("hospitalId", "hospitalDepartmentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordFile" ADD CONSTRAINT "PatientRecordFile_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordFile" ADD CONSTRAINT "PatientRecordFile_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordFile" ADD CONSTRAINT "PatientRecordFile_hospitalId_encounterId_patientId_fkey" FOREIGN KEY ("hospitalId", "encounterId", "patientId") REFERENCES "Encounter"("hospitalId", "encounterId", "patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordFile" ADD CONSTRAINT "PatientRecordFile_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrder" ADD CONSTRAINT "MedicationOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrder" ADD CONSTRAINT "MedicationOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrder" ADD CONSTRAINT "MedicationOrder_hospitalId_encounterId_patientId_fkey" FOREIGN KEY ("hospitalId", "encounterId", "patientId") REFERENCES "Encounter"("hospitalId", "encounterId", "patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrder" ADD CONSTRAINT "MedicationOrder_prescriberUserId_fkey" FOREIGN KEY ("prescriberUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrderLine" ADD CONSTRAINT "MedicationOrderLine_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrderLine" ADD CONSTRAINT "MedicationOrderLine_hospitalId_medicationOrderId_fkey" FOREIGN KEY ("hospitalId", "medicationOrderId") REFERENCES "MedicationOrder"("hospitalId", "medicationOrderId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicationOrderLine" ADD CONSTRAINT "MedicationOrderLine_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("medicineId") ON DELETE RESTRICT ON UPDATE CASCADE;
