-- PD-1 (D-64): a patient id may only be set on an event whose actor is a patient. New migration; the earlier ones are not edited.
ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "ck_audit_event_actor_patient" CHECK ("actorPatientId" IS NULL OR "actorType" = 'PATIENT');
