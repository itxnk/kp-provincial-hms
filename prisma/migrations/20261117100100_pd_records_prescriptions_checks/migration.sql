-- PD-6 (D-62, D-73): CHECK constraints for the records and prescriptions tables. New migration; earlier ones are not edited.
-- Every constraint is exercised by tests/pd-record-constraints.test.ts.

-- Canonical value lists (Data Dictionary: Encounter.encounterType, Encounter.status, MedicationOrder.status).
ALTER TABLE "Encounter"
  ADD CONSTRAINT "ck_encounter_type" CHECK ("encounterType" IN ('ER','OPD','IPD')),
  ADD CONSTRAINT "ck_encounter_status" CHECK ("status" IN ('OPEN','IN_PROGRESS','ADMITTED','REFERRED','DISPOSITIONED','CLOSED')),
  ADD CONSTRAINT "ck_encounter_closed_after_opened" CHECK ("closedAt" IS NULL OR "closedAt" >= "openedAt");

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "ck_medication_order_status" CHECK ("status" IN ('DRAFT','SIGNED','PARTIALLY_DISPENSED','DISPENSED','CANCELLED'));

-- PROPOSED (D-73): a signed-family order has a signing time, and only a signed order can be released to the patient (G-7).
ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "ck_medication_order_signed_at" CHECK ("status" NOT IN ('SIGNED','PARTIALLY_DISPENSED','DISPENSED') OR "signedAt" IS NOT NULL),
  ADD CONSTRAINT "ck_medication_order_release" CHECK ("releasedToPatientAt" IS NULL OR "signedAt" IS NOT NULL);

-- Data Dictionary: MedicationOrderLine.durationDays > 0, quantityPrescribed > 0.
ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "ck_medication_order_line_duration" CHECK ("durationDays" IS NULL OR "durationDays" > 0),
  ADD CONSTRAINT "ck_medication_order_line_quantity" CHECK ("quantityPrescribed" > 0);

-- PROPOSED (D-73): the record type is an upper-case code (the list of types is clinical policy and stays open, G-3); the content type looks like a
-- media type; the storage key is relative (no leading slash, no "..") so it can never name a path outside the store.
ALTER TABLE "PatientRecordFile"
  ADD CONSTRAINT "ck_patient_record_file_type" CHECK ("recordType" ~ '^[A-Z][A-Z0-9_]{1,29}$'),
  ADD CONSTRAINT "ck_patient_record_file_content_type" CHECK ("contentType" ~ '^[a-z0-9][a-z0-9.+-]*/[a-z0-9][a-z0-9.+-]*$'),
  ADD CONSTRAINT "ck_patient_record_file_storage_key" CHECK ("storageKey" <> '' AND "storageKey" !~ '^/' AND "storageKey" !~ '\.\.');
