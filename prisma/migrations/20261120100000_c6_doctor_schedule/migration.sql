-- C-6 (D-79, PROPOSED): DoctorSchedule (M06), the doctor's weekly OPD sessions. Mirrors prisma/schema.prisma; Prisma default naming.
-- Written by hand (the Prisma engine was not available); run `prisma migrate dev` and confirm it reports NO drift.

CREATE TABLE "DoctorSchedule" (
    "doctorScheduleId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "staffDeploymentId" UUID NOT NULL,
    "hospitalDepartmentId" UUID NOT NULL,
    "scheduleType" VARCHAR(20) NOT NULL,
    "dayOfWeek" SMALLINT NOT NULL,
    "startTime" TIME(6) NOT NULL,
    "endTime" TIME(6) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "scheduleVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" UUID,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedByUserId" UUID,
    CONSTRAINT "DoctorSchedule_pkey" PRIMARY KEY ("doctorScheduleId")
);

CREATE INDEX "DoctorSchedule_staffDeploymentId_dayOfWeek_idx" ON "DoctorSchedule"("staffDeploymentId", "dayOfWeek");

ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_hospitalId_staffDeploymentId_fkey" FOREIGN KEY ("hospitalId", "staffDeploymentId") REFERENCES "StaffDeployment"("hospitalId", "staffDeploymentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_hospitalId_hospitalDepartmentId_fkey" FOREIGN KEY ("hospitalId", "hospitalDepartmentId") REFERENCES "HospitalDepartment"("hospitalId", "hospitalDepartmentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
