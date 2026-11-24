-- AuditEvent and OutboxEvent tables (mirrors prisma/schema.prisma; Prisma default naming).
-- Created early so the shared audit/outbox helper has a target. Owners: AuditEvent -> M19, OutboxEvent -> M18 (see D-10).

CREATE TABLE "AuditEvent" (
    "auditEventId" UUID NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "actorUserId" UUID,
    "actorType" VARCHAR(20) NOT NULL,
    "hospitalId" UUID,
    "scopeType" VARCHAR(16) NOT NULL,
    "actionCode" VARCHAR(100) NOT NULL,
    "resourceType" VARCHAR(60) NOT NULL,
    "resourceId" UUID,
    "outcome" VARCHAR(20) NOT NULL,
    "reasonCode" VARCHAR(40),
    "correlationId" UUID,
    "changeSummary" JSONB,
    "previousHash" BYTEA,
    "eventHash" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("auditEventId")
);

CREATE TABLE "OutboxEvent" (
    "outboxEventId" UUID NOT NULL,
    "scopeType" VARCHAR(16) NOT NULL,
    "hospitalId" UUID,
    "aggregateType" VARCHAR(60) NOT NULL,
    "aggregateId" UUID NOT NULL,
    "eventType" VARCHAR(100) NOT NULL,
    "eventVersion" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(6),
    "processedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("outboxEventId")
);

CREATE INDEX "AuditEvent_correlationId_idx" ON "AuditEvent"("correlationId");
CREATE INDEX "AuditEvent_actorUserId_idx" ON "AuditEvent"("actorUserId");
CREATE INDEX "AuditEvent_hospitalId_idx" ON "AuditEvent"("hospitalId");
CREATE UNIQUE INDEX "OutboxEvent_idempotencyKey_key" ON "OutboxEvent"("idempotencyKey");
CREATE INDEX "OutboxEvent_hospitalId_idx" ON "OutboxEvent"("hospitalId");
CREATE INDEX "OutboxEvent_status_nextAttemptAt_idx" ON "OutboxEvent"("status", "nextAttemptAt");

ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "GlobalUser"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE;
