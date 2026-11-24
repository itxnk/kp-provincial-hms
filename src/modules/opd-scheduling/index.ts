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
// C-6 (D-79, PROPOSED): doctor schedules (weekly OPD sessions) and the free-slot reads. Publishing a schedule (staff side) is NOT built.
export { listFreeSlots, checkOfferedSlot, listSchedulableDeployments } from "./queries/doctor-availability";
export type { FreeSlot, SchedulableDeployment } from "./queries/doctor-availability";
export {
  DEFAULT_SLOT_POLICY, MAX_SLOT_RANGE_DAYS, NOT_OFFERED_MESSAGE, loadSlotPolicy, parseSlotRange, slotStartsForDay, slotStartsBetween, isSlotStart,
  isCalendarDay, addDays, localDayOf, localToUtc, isoDayOfWeek,
} from "./domain/schedule-rules";
export type { SlotPolicy, ScheduleSession, SlotRange } from "./domain/schedule-rules";
// Staff side of C-6: a hospital admin publishes a doctor's weekly clinic times (`schedule.local.manage`).
export { setDoctorWeeklySchedule, ClinicTimesNeedConfirmationError, SCHEDULE_PERMISSION } from "./commands/set-doctor-schedule";
export type { SetScheduleDeps, SetScheduleInput, FindClinicDeployment } from "./commands/set-doctor-schedule";
export { listClinicSchedules } from "./queries/list-clinic-schedules";
export type { ClinicSessionRow } from "./queries/list-clinic-schedules";
export { validateSessions, validateEffectiveFrom, MAX_SESSIONS } from "./domain/schedule-edit-rules";
export type { SessionInput } from "./domain/schedule-edit-rules";
export { OPD_SCHEDULE_UPDATED } from "./events";
// Staff side: a doctor's own appointment list (`encounter.read_assigned`).
export { listDoctorAppointments, DOCTOR_APPOINTMENTS_PERMISSION, DOCTOR_APPOINTMENT_LIMIT } from "./queries/list-doctor-appointments";
export type { DoctorAppointmentsDeps, DoctorAppointmentsResult, DoctorAppointmentRow, FindOwnDeployments } from "./queries/list-doctor-appointments";
export { parseDoctorDayRange, MAX_DOCTOR_RANGE_DAYS } from "./domain/doctor-day-range";
// Clinic-times change that leaves booked appointments outside the new times: warn, confirm, flag (D-81, PROPOSED). Nothing is cancelled.
export { timetableAfterEdit, isWithinClinicTimes, appointmentsLeftOutside, outsideDigest, UPCOMING_STATUSES } from "./domain/schedule-impact";
export type { UpcomingAppointment } from "./repository/appointment-repository";
