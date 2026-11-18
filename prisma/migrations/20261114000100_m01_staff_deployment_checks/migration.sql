-- CHECK constraints for StaffDeployment (Prisma cannot express them). Data Dictionary: employmentStatus CHECK.

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "ck_staff_deployment_status" CHECK ("employmentStatus" IN ('ACTIVE','ON_LEAVE','SUSPENDED','ENDED')),
  ADD CONSTRAINT "ck_staff_deployment_dates" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"),
  ADD CONSTRAINT "ck_staff_deployment_not_own_supervisor" CHECK ("supervisorDeploymentId" IS NULL OR "supervisorDeploymentId" <> "staffDeploymentId");
