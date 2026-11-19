-- M01 StaffDeployment (T-04 item f, D-34). Mirrors prisma/schema.prisma; Prisma default naming.
-- hospitalDepartmentId and specialtyId are plain nullable columns for now: HospitalDepartment (M02) and Specialty do not exist yet.
-- Their foreign keys (composite ("hospitalId","hospitalDepartmentId") and ("specialtyId")) are added by the migration that creates those tables.

CREATE TABLE "StaffDeployment" (
    "staffDeploymentId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "hospitalDepartmentId" UUID,
    "specialtyId" UUID,
    "jobTitleCode" VARCHAR(60) NOT NULL,
    "employmentStatus" VARCHAR(24) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "supervisorDeploymentId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" UUID,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedByUserId" UUID,
    CONSTRAINT "StaffDeployment_pkey" PRIMARY KEY ("staffDeploymentId")
);

CREATE UNIQUE INDEX "StaffDeployment_hospitalId_staffDeploymentId_key" ON "StaffDeployment"("hospitalId", "staffDeploymentId");
CREATE INDEX "StaffDeployment_userId_hospitalId_idx" ON "StaffDeployment"("userId", "hospitalId");
CREATE INDEX "StaffDeployment_hospitalId_employmentStatus_idx" ON "StaffDeployment"("hospitalId", "employmentStatus");

ALTER TABLE "StaffDeployment" ADD CONSTRAINT "StaffDeployment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffDeployment" ADD CONSTRAINT "StaffDeployment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffDeployment" ADD CONSTRAINT "StaffDeployment_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffDeployment" ADD CONSTRAINT "StaffDeployment_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffDeployment" ADD CONSTRAINT "StaffDeployment_hospitalId_supervisorDeploymentId_fkey" FOREIGN KEY ("hospitalId", "supervisorDeploymentId") REFERENCES "StaffDeployment"("hospitalId", "staffDeploymentId") ON DELETE RESTRICT ON UPDATE CASCADE;
