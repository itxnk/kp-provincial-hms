-- M01 initial tables (mirrors prisma/schema.prisma; Prisma default naming).

CREATE TABLE "District" (
    "districtId" UUID NOT NULL,
    "districtCode" VARCHAR(30) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "District_pkey" PRIMARY KEY ("districtId")
);

CREATE TABLE "Hospital" (
    "hospitalId" UUID NOT NULL,
    "hospitalCode" VARCHAR(40) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "tier" VARCHAR(20) NOT NULL,
    "districtId" UUID NOT NULL,
    "address" JSONB,
    "status" VARCHAR(24) NOT NULL,
    "goLiveApprovedAt" TIMESTAMPTZ(6),
    "goLiveApprovedByUserId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Hospital_pkey" PRIMARY KEY ("hospitalId")
);

CREATE TABLE "GlobalUser" (
    "userId" UUID NOT NULL,
    "staffIdentityEncrypted" BYTEA,
    "staffIdentityLookupHash" BYTEA,
    "sessionVersion" BIGINT NOT NULL DEFAULT 1,
    "fullName" VARCHAR(200) NOT NULL,
    "email" VARCHAR(254),
    "phoneEncrypted" BYTEA,
    "accountStatus" VARCHAR(24) NOT NULL,
    "mfaRequired" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "GlobalUser_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "UserCredential" (
    "userCredentialId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "credentialType" VARCHAR(24) NOT NULL,
    "passwordHash" TEXT,
    "hashAlgorithm" VARCHAR(24),
    "credentialStatus" VARCHAR(20) NOT NULL,
    "passwordChangedAt" TIMESTAMPTZ(6),
    "failedAttemptCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "UserCredential_pkey" PRIMARY KEY ("userCredentialId")
);

CREATE TABLE "Role" (
    "roleId" UUID NOT NULL,
    "roleCode" VARCHAR(60) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "isReadOnly" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Role_pkey" PRIMARY KEY ("roleId")
);

CREATE TABLE "Permission" (
    "permissionId" UUID NOT NULL,
    "permissionCode" VARCHAR(100) NOT NULL,
    "resourceCode" VARCHAR(60) NOT NULL,
    "actionCode" VARCHAR(40) NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Permission_pkey" PRIMARY KEY ("permissionId")
);

CREATE TABLE "RolePermission" (
    "rolePermissionId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "effect" VARCHAR(10) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("rolePermissionId")
);

CREATE TABLE "UserRoleAssignment" (
    "userRoleAssignmentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "scopeType" VARCHAR(16) NOT NULL,
    "districtId" UUID,
    "hospitalId" UUID,
    "validFrom" TIMESTAMPTZ(6) NOT NULL,
    "validTo" TIMESTAMPTZ(6),
    "assignedByUserId" UUID NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "UserRoleAssignment_pkey" PRIMARY KEY ("userRoleAssignmentId")
);

CREATE UNIQUE INDEX "District_districtCode_key" ON "District"("districtCode");
CREATE UNIQUE INDEX "District_name_key" ON "District"("name");
CREATE UNIQUE INDEX "Hospital_hospitalCode_key" ON "Hospital"("hospitalCode");
CREATE UNIQUE INDEX "Hospital_slug_key" ON "Hospital"("slug");
CREATE INDEX "Hospital_districtId_idx" ON "Hospital"("districtId");
CREATE UNIQUE INDEX "GlobalUser_staffIdentityLookupHash_key" ON "GlobalUser"("staffIdentityLookupHash");
CREATE UNIQUE INDEX "GlobalUser_email_key" ON "GlobalUser"("email");
CREATE INDEX "UserCredential_userId_idx" ON "UserCredential"("userId");
CREATE UNIQUE INDEX "Role_roleCode_key" ON "Role"("roleCode");
CREATE UNIQUE INDEX "Permission_permissionCode_key" ON "Permission"("permissionCode");
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");
CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");
CREATE INDEX "UserRoleAssignment_userId_status_idx" ON "UserRoleAssignment"("userId", "status");
CREATE INDEX "UserRoleAssignment_roleId_idx" ON "UserRoleAssignment"("roleId");
CREATE INDEX "UserRoleAssignment_districtId_idx" ON "UserRoleAssignment"("districtId");
CREATE INDEX "UserRoleAssignment_hospitalId_idx" ON "UserRoleAssignment"("hospitalId");

ALTER TABLE "Hospital" ADD CONSTRAINT "Hospital_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("districtId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Hospital" ADD CONSTRAINT "Hospital_goLiveApprovedByUserId_fkey" FOREIGN KEY ("goLiveApprovedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserCredential" ADD CONSTRAINT "UserCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("roleId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("permissionId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("roleId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("districtId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserRoleAssignment" ADD CONSTRAINT "UserRoleAssignment_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
