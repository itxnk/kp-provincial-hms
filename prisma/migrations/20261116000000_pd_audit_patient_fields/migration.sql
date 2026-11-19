-- PD-1 (D-64): PM V1.2 section 9 requires patient_id, ip and user_agent on the audit entries of auth, profile and appointment actions.
-- Additive columns on AuditEvent. Old rows keep NULL (the table is append-only, so nothing is back-filled; before this migration the patient id sat in resourceId).
ALTER TABLE "AuditEvent"
  ADD COLUMN "actorPatientId" UUID,
  ADD COLUMN "ipAddress" VARCHAR(64),
  ADD COLUMN "userAgent" VARCHAR(256);

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "AuditEvent_actorPatientId_fkey" FOREIGN KEY ("actorPatientId") REFERENCES "Patient"("patientId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "AuditEvent_actorPatientId_idx" ON "AuditEvent"("actorPatientId");
