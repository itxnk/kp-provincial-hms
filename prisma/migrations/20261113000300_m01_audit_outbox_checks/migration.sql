-- CHECK constraints and the append-only guard for AuditEvent / OutboxEvent.
-- Scope rules follow E2 finding E2-F01 (docs/source/e2-validation-report.md); see D-11.

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "ck_audit_event_actor_type" CHECK ("actorType" IN ('USER','SERVICE','SYSTEM')),
  ADD CONSTRAINT "ck_audit_event_outcome" CHECK ("outcome" IN ('SUCCESS','DENIED','FAILURE')),
  ADD CONSTRAINT "ck_audit_event_scope_columns" CHECK (
    "scopeType" IN ('PROVINCE','DISTRICT','HOSPITAL','PATIENT','SYSTEM')
    AND ("scopeType" <> 'HOSPITAL' OR "hospitalId" IS NOT NULL)
  );

ALTER TABLE "OutboxEvent"
  ADD CONSTRAINT "ck_outbox_event_status" CHECK ("status" IN ('PENDING','PROCESSING','RETRY_WAIT','SUCCEEDED','DEAD_LETTER','REQUIRES_REVIEW')),
  ADD CONSTRAINT "ck_outbox_event_scope_columns" CHECK (
    ("scopeType" = 'PROVINCE' AND "hospitalId" IS NULL)
    OR ("scopeType" = 'HOSPITAL' AND "hospitalId" IS NOT NULL)
  );

-- AUD-001: AuditEvent is append-only. Function and trigger name follow the E2 reference SQL.
CREATE OR REPLACE FUNCTION "reject_append_only_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; create a compensating or amendment record instead.', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "trg_audit_event_immutable"
  BEFORE UPDATE OR DELETE ON "AuditEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();
