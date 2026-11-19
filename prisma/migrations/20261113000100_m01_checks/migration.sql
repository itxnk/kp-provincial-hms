-- M01 CHECK constraints from the Data Dictionary (Prisma cannot express these).

ALTER TABLE "Hospital"
  ADD CONSTRAINT "ck_hospital_tier" CHECK ("tier" IN ('TERTIARY','DHQ','THQ')),
  ADD CONSTRAINT "ck_hospital_status" CHECK ("status" IN ('DRAFT','CONFIGURING','TESTING','READY_FOR_APPROVAL','ACTIVE','SUSPENDED','RETIRED'));

ALTER TABLE "GlobalUser"
  ADD CONSTRAINT "ck_globaluser_accountstatus" CHECK ("accountStatus" IN ('INVITED','ACTIVE','SUSPENDED','LOCKED','DISABLED'));

ALTER TABLE "RolePermission"
  ADD CONSTRAINT "ck_rolepermission_effect" CHECK ("effect" IN ('ALLOW','DENY'));

-- Scope discriminator: PROVINCE has no district/hospital; DISTRICT needs districtId only; HOSPITAL needs hospitalId only.
ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "ck_ura_status" CHECK ("status" IN ('PENDING','ACTIVE','REVOKED','EXPIRED')),
  ADD CONSTRAINT "ck_ura_scope" CHECK (
    ("scopeType" = 'PROVINCE' AND "districtId" IS NULL AND "hospitalId" IS NULL) OR
    ("scopeType" = 'DISTRICT' AND "districtId" IS NOT NULL AND "hospitalId" IS NULL) OR
    ("scopeType" = 'HOSPITAL' AND "hospitalId" IS NOT NULL AND "districtId" IS NULL)
  ),
  ADD CONSTRAINT "ck_ura_validity" CHECK ("validTo" IS NULL OR "validTo" > "validFrom");
