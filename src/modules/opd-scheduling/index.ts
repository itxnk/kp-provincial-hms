/**
 * PUBLIC API of M06 OPD Scheduling and Doctor Availability.
 * Only this file may be imported from outside the module. Export commands, queries and types here.
 * Built so far (PD-4, D-71; PD-5, D-72): the OPDAppointment table, the patient's own reads, and the patient's book and cancel commands.
 * Doctor schedules, capacity, queues and staff-side commands are NOT built.
 */
export { manifest } from "./module";
export { listOwnAppointments, getOwnAppointment } from "./queries/own-appointments";
export type { OwnAppointment, OwnAppointmentsQuery } from "./queries/own-appointments";
export { APPOINTMENT_STATUSES, fromApiStatus, toApiStatus } from "./domain/appointment-status";
export type { AppointmentStatus } from "./domain/appointment-status";
export type { AppointmentSortField } from "./repository/appointment-repository";
export { bookOwnAppointment } from "./commands/book-own-appointment";
export type { BookDeps, BookInput, BookResult, BookingTarget, TargetResolution, NotifyFn } from "./commands/book-own-appointment";
export { cancelOwnAppointment } from "./commands/cancel-own-appointment";
export type { CancelDeps, CancelInput, CancelResult } from "./commands/cancel-own-appointment";
export { validateBooking, validateCancel, cancellationWindowOpen, CANCEL_MIN_LEAD_MS, SLOT_TAKEN_MESSAGE, APPOINTMENT_BOOKED_TEMPLATE, APPOINTMENT_CANCELLED_TEMPLATE } from "./domain/booking-rules";
export { OPD_APPOINTMENT_BOOKED, OPD_APPOINTMENT_CANCELLED } from "./events";
