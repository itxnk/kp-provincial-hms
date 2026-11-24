-- PD-3 (D-62, D-70): M18 Notification, minimal (PM V1.2 s.7 and s.8). Mirrors prisma/schema.prisma; Prisma default naming.
-- Written by hand (the Prisma engine was not available); run `prisma migrate dev` and confirm it reports NO drift.
-- readAt is not in the Data Dictionary: additive, PROPOSED (D-70).

CREATE TABLE "Notification" (
    "notificationId" UUID NOT NULL,
    "recipientUserId" UUID,
    "patientId" UUID,
    "channelCode" VARCHAR(20) NOT NULL,
    "templateCode" VARCHAR(60) NOT NULL,
    "payload" JSONB NOT NULL,
    "providerCode" VARCHAR(60),
    "status" VARCHAR(24) NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "sentAt" TIMESTAMPTZ(6),
    "deliveredAt" TIMESTAMPTZ(6),
    "readAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("notificationId")
);

CREATE UNIQUE INDEX "Notification_idempotencyKey_key" ON "Notification"("idempotencyKey");
CREATE INDEX "Notification_patientId_createdAt_idx" ON "Notification"("patientId", "createdAt");
CREATE INDEX "Notification_recipientUserId_idx" ON "Notification"("recipientUserId");

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;
