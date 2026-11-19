-- PD-4 (D-62, D-64, D-71): minimal DepartmentTemplate and HospitalDepartment (M02) and OPDAppointment (M06). Mirrors prisma/schema.prisma; Prisma default naming.
-- Written by hand (the Prisma engine was not available); run `prisma migrate dev` and confirm it reports NO drift.
-- reason, cancelReason and cancelledAt are not in the Data Dictionary: additive, PROPOSED (D-64).

CREATE TABLE "DepartmentTemplate" (
    "departmentTemplateId" UUID NOT NULL,
    "departmentCode" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "groupCode" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "DepartmentTemplate_pkey" PRIMARY KEY ("departmentTemplateId")
);

CREATE TABLE "HospitalDepartment" (
    "hospitalDepartmentId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "departmentTemplateId" UUID NOT NULL,
    "localName" VARCHAR(150),
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "HospitalDepartment_pkey" PRIMARY KEY ("hospitalDepartmentId")
);

CREATE TABLE "OPDAppointment" (
    "opdAppointmentId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "hospitalDepartmentId" UUID NOT NULL,
    "staffDeploymentId" UUID,
    "scheduledStartAt" TIMESTAMPTZ(6) NOT NULL,
    "scheduledEndAt" TIMESTAMPTZ(6),
    "selectionMode" VARCHAR(20) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "reason" VARCHAR(500),
    "cancelReason" VARCHAR(500),
    "cancelledAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" UUID,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedByUserId" UUID,
    CONSTRAINT "OPDAppointment_pkey" PRIMARY KEY ("opdAppointmentId")
);

CREATE UNIQUE INDEX "DepartmentTemplate_departmentCode_key" ON "DepartmentTemplate"("departmentCode");
CREATE UNIQUE INDEX "HospitalDepartment_hospitalId_departmentTemplateId_key" ON "HospitalDepartment"("hospitalId", "departmentTemplateId");
CREATE UNIQUE INDEX "HospitalDepartment_hospitalId_hospitalDepartmentId_key" ON "HospitalDepartment"("hospitalId", "hospitalDepartmentId");
CREATE UNIQUE INDEX "OPDAppointment_hospitalId_idempotencyKey_key" ON "OPDAppointment"("hospitalId", "idempotencyKey");
CREATE UNIQUE INDEX "OPDAppointment_hospitalId_opdAppointmentId_key" ON "OPDAppointment"("hospitalId", "opdAppointmentId");
CREATE INDEX "OPDAppointment_patientId_scheduledStartAt_idx" ON "OPDAppointment"("patientId", "scheduledStartAt");

ALTER TABLE "HospitalDepartment" ADD CONSTRAINT "HospitalDepartment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalDepartment" ADD CONSTRAINT "HospitalDepartment_departmentTemplateId_fkey" FOREIGN KEY ("departmentTemplateId") REFERENCES "DepartmentTemplate"("departmentTemplateId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_hospitalId_hospitalDepartmentId_fkey" FOREIGN KEY ("hospitalId", "hospitalDepartmentId") REFERENCES "HospitalDepartment"("hospitalId", "hospitalDepartmentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_hospitalId_staffDeploymentId_fkey" FOREIGN KEY ("hospitalId", "staffDeploymentId") REFERENCES "StaffDeployment"("hospitalId", "staffDeploymentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OPDAppointment" ADD CONSTRAINT "OPDAppointment_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
