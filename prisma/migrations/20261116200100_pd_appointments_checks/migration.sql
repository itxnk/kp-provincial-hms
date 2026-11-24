-- PD-4 (D-62, D-64, D-71): CHECK constraints and the partial unique index for the appointment tables. New migration; earlier ones are not edited.
-- Prisma cannot express these. Every constraint is exercised by tests/pd-appointment-constraints.test.ts.

-- Canonical value lists (Data Dictionary: HospitalDepartment.status, OPDAppointment.selectionMode, OPDAppointment.status).
ALTER TABLE "HospitalDepartment"
  ADD CONSTRAINT "ck_hospital_department_status" CHECK ("status" IN ('PLANNED','ACTIVE','SUSPENDED','RETIRED'));

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "ck_opd_appointment_selection_mode" CHECK ("selectionMode" IN ('PATIENT_CHOICE','SYSTEM_RECOMMENDED','STAFF_ASSISTED','FOLLOW_UP')),
  ADD CONSTRAINT "ck_opd_appointment_status" CHECK ("status" IN ('BOOKED','CONFIRMED','ARRIVED','IN_CONSULTATION','COMPLETED','NO_SHOW','CANCELLED','RESCHEDULED'));

-- PROPOSED (D-71): the end is after the start.
ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "ck_opd_appointment_end_after_start" CHECK ("scheduledEndAt" IS NULL OR "scheduledEndAt" > "scheduledStartAt");

-- PROPOSED (D-71): V1.2 s.4 on success sets status cancelled and cancelled_at together; a cancellation reason only exists on a cancelled row.
ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "ck_opd_appointment_cancelled_at" CHECK (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL)),
  ADD CONSTRAINT "ck_opd_appointment_cancel_reason" CHECK ("cancelReason" IS NULL OR "status" = 'CANCELLED');

-- V1.2 s.3 (one doctor, one slot, one winner) and s.4 (a cancelled slot is available again) need ONE index that does both: unique among the rows that
-- still hold the slot. A plain unique index would keep a cancelled slot blocked forever. CANCELLED and RESCHEDULED rows no longer hold the slot (D-71).
CREATE UNIQUE INDEX "uq_opd_appointment_active_slot"
  ON "OPDAppointment" ("staffDeploymentId", "scheduledStartAt")
  WHERE "staffDeploymentId" IS NOT NULL AND "status" NOT IN ('CANCELLED','RESCHEDULED');
