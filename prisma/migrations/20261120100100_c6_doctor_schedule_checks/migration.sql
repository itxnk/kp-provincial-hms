-- C-6 (D-79): CHECK constraints for DoctorSchedule. New migration; earlier ones are not edited.
-- Prisma cannot express these. Every constraint is exercised by tests/c6-doctor-schedule.test.ts.

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "ck_doctor_schedule_type" CHECK ("scheduleType" IN ('OPD','OT','ON_CALL','OTHER')),
  ADD CONSTRAINT "ck_doctor_schedule_day" CHECK ("dayOfWeek" BETWEEN 1 AND 7),
  -- A session lies inside one local day: it ends after it starts (no session across midnight).
  ADD CONSTRAINT "ck_doctor_schedule_times" CHECK ("endTime" > "startTime"),
  ADD CONSTRAINT "ck_doctor_schedule_dates" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"),
  ADD CONSTRAINT "ck_doctor_schedule_version" CHECK ("scheduleVersion" >= 1);
