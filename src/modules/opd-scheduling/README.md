# M06 OPD Scheduling and Doctor Availability

Spec: `docs/modules/M06-opd-scheduling.md`. Status and next task: `docs/PROGRESS.md`.
Layout: domain/ commands/ queries/ repository/ events.ts permissions.ts module.ts index.ts (see docs/ARCHITECTURE.md).

Built so far: owns `OPDAppointment`. PD-4 (D-71): the patient's own list and get (`listOwnAppointments`, `getOwnAppointment`), scoped by the session patient id.
PD-5 (D-72, proposed defaults for G-1 and G-6): `bookOwnAppointment` (one winner per doctor and time, idempotent, audit + outbox + in-app notice in one commit) and `cancelOwnAppointment` (own, BOOKED only, 24-hour rule). This module imports no other module: the doctor lookup and the notice writer are passed in (`BookDeps`, `CancelDeps`).
C-6 (D-79, proposed): owns `DoctorSchedule` (weekly OPD sessions: doctor, weekday, local start and end time, effective dates). `listFreeSlots` (sessions cut into slots of `OPD_SLOT_MINUTES`, minus held and past ones), `checkOfferedSlot`, `listSchedulableDeployments`, and the pure rules in `domain/schedule-rules.ts`. `bookOwnAppointment` now refuses a time the doctor does not offer when `slotPolicy` is passed (a doctor with no schedule keeps the PD-5 behaviour unless `OPD_REQUIRE_SCHEDULE=true`).
NOT built: capacity (`DoctorCapacity`), queues, rescheduling, other staff-side commands.
D-82 (proposed): a clinic-times change that leaves booked appointments outside the new times is refused until the admin confirms the exact set (`ClinicTimesNeedConfirmationError`, `confirmOutside` fingerprint); nothing is cancelled. `listDoctorAppointments` adds `outsideClinicTimes` per row, derived from the current timetable. Pure rules: `domain/schedule-impact.ts`.
