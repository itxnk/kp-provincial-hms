# M06 OPD Scheduling and Doctor Availability

Spec: `docs/modules/M06-opd-scheduling.md`. Status and next task: `docs/PROGRESS.md`.
Layout: domain/ commands/ queries/ repository/ events.ts permissions.ts module.ts index.ts (see docs/ARCHITECTURE.md).

Built so far: owns `OPDAppointment`. PD-4 (D-71): the patient's own list and get (`listOwnAppointments`, `getOwnAppointment`), scoped by the session patient id.
PD-5 (D-72, proposed defaults for G-1 and G-6): `bookOwnAppointment` (one winner per doctor and time, idempotent, audit + outbox + in-app notice in one commit) and `cancelOwnAppointment` (own, BOOKED only, 24-hour rule). This module imports no other module: the doctor lookup and the notice writer are passed in (`BookDeps`, `CancelDeps`).
NOT built: doctor schedules and free-slot discovery, capacity, queues, staff-side commands.
