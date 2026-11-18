-- KP Provincial HMS — E2 follow-up review patch v0.1
-- STATUS: PROPOSED FOR DATA ARCHITECT / SECURITY / ARCHITECTURE BOARD REVIEW.
-- DO NOT APPLY until the base schema and original E2 supplemental migration have
-- been generated, reviewed and tested in a disposable PostgreSQL database.
--
-- Findings addressed:
-- 1) Source scopeType/hospitalId discriminator rules are missing on FeeSchedule,
--    ScheduleVersion and OutboxEvent; AuditEvent lacks its HOSPITAL-scope check.
-- 2) OtSession.scheduleVersionId is source-described as a composite FK, but the
--    current candidate SQL has a single-column FK. ScheduleVersion is GLOBAL and
--    may be either PROVINCE-scoped (hospitalId NULL) or HOSPITAL-scoped. A
--    conditional trigger is proposed: province versions may be used by any
--    hospital; hospital versions may only be used by that same hospital.

BEGIN;

-- FeeSchedule: province schedule has no hospitalId; hospital exception must name one.
ALTER TABLE "FeeSchedule"
  ADD CONSTRAINT "ck_fee_schedule_scope_columns"
  CHECK (
    ("scopeType" = 'PROVINCE' AND "hospitalId" IS NULL)
    OR ("scopeType" = 'HOSPITAL' AND "hospitalId" IS NOT NULL)
  );

-- ScheduleVersion: same explicit province-versus-hospital scope rule.
ALTER TABLE "ScheduleVersion"
  ADD CONSTRAINT "ck_schedule_version_scope_columns"
  CHECK (
    ("scopeType" = 'PROVINCE' AND "hospitalId" IS NULL)
    OR ("scopeType" = 'HOSPITAL' AND "hospitalId" IS NOT NULL)
  );

-- OutboxEvent: a hospital-scoped event must carry its owning hospital.
ALTER TABLE "OutboxEvent"
  ADD CONSTRAINT "ck_outbox_event_scope_columns"
  CHECK (
    ("scopeType" = 'PROVINCE' AND "hospitalId" IS NULL)
    OR ("scopeType" = 'HOSPITAL' AND "hospitalId" IS NOT NULL)
  );

-- AuditEvent: retain the source scope catalogue and require hospital context
-- whenever the event is explicitly classified as HOSPITAL scope. Other scopes
-- may still carry hospitalId as contextual information (for example, a patient
-- event initiated in a hospital).
ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "ck_audit_event_scope_columns"
  CHECK (
    "scopeType" IN ('PROVINCE', 'DISTRICT', 'HOSPITAL', 'PATIENT', 'SYSTEM')
    AND ("scopeType" <> 'HOSPITAL' OR "hospitalId" IS NOT NULL)
  );

-- A referenced version cannot silently change its scope/owner after an OT
-- session has been created against it. Publish a new version instead.
CREATE OR REPLACE FUNCTION "guard_schedule_version_scope_update"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (NEW."scopeType" IS DISTINCT FROM OLD."scopeType"
      OR NEW."hospitalId" IS DISTINCT FROM OLD."hospitalId")
     AND EXISTS (
       SELECT 1
       FROM "OtSession" s
       WHERE s."scheduleVersionId" = OLD."scheduleVersionId"
     ) THEN
    RAISE EXCEPTION
      'ScheduleVersion scope is immutable after an OT session references it; create a new version.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_schedule_version_scope_immutable_when_referenced"
  BEFORE UPDATE OF "scopeType", "hospitalId" ON "ScheduleVersion"
  FOR EACH ROW EXECUTE FUNCTION "guard_schedule_version_scope_update"();

-- For OT sessions, province-level schedule versions may be reused across
-- hospitals. A hospital-level schedule version must match the session hospital.
CREATE OR REPLACE FUNCTION "enforce_ot_session_schedule_version_scope"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_scope_type VARCHAR(16);
  v_hospital_id UUID;
BEGIN
  SELECT sv."scopeType", sv."hospitalId"
    INTO v_scope_type, v_hospital_id
  FROM "ScheduleVersion" sv
  WHERE sv."scheduleVersionId" = NEW."scheduleVersionId"
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced ScheduleVersion does not exist.'
      USING ERRCODE = '23503';
  END IF;

  IF v_scope_type = 'HOSPITAL' THEN
    IF v_hospital_id IS DISTINCT FROM NEW."hospitalId" THEN
      RAISE EXCEPTION 'Hospital-scoped ScheduleVersion must belong to the same hospital as OtSession.'
        USING ERRCODE = '23514';
    END IF;
  ELSIF v_scope_type <> 'PROVINCE' THEN
    RAISE EXCEPTION 'Unsupported ScheduleVersion scopeType: %', v_scope_type
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_ot_session_schedule_version_scope"
  BEFORE INSERT OR UPDATE OF "hospitalId", "scheduleVersionId" ON "OtSession"
  FOR EACH ROW EXECUTE FUNCTION "enforce_ot_session_schedule_version_scope"();

COMMIT;

-- Minimum negative/positive cases required before accepting this patch:
-- A. PROVINCE ScheduleVersion (hospitalId NULL) -> OtSession in Hospital A: allow.
-- B. HOSPITAL ScheduleVersion for Hospital A -> OtSession in Hospital A: allow.
-- C. HOSPITAL ScheduleVersion for Hospital B -> OtSession in Hospital A: reject.
-- D. HOSPITAL ScheduleVersion with NULL hospitalId: reject by CHECK.
-- E. PROVINCE ScheduleVersion with non-NULL hospitalId: reject by CHECK.
-- F. Changing scope/owner after an OtSession references the version: reject.
-- G. AuditEvent scopeType=HOSPITAL with NULL hospitalId: reject.
-- H. OutboxEvent/FeeSchedule wrong scopeType/hospitalId combinations: reject.
