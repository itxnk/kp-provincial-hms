// The appointment statuses (Data Dictionary OPDAppointment.status) and how the patient API names them.
// V1.2 s.4 writes the statuses in lower case (booked, cancelled); the database keeps the canonical upper-case code.
export const APPOINTMENT_STATUSES = ["BOOKED", "CONFIRMED", "ARRIVED", "IN_CONSULTATION", "COMPLETED", "NO_SHOW", "CANCELLED", "RESCHEDULED"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const toApiStatus = (s: string): string => s.toLowerCase();
/** The API value back to the database code, or null when it is not a status. */
export function fromApiStatus(v: string): AppointmentStatus | null {
  const up = v.toUpperCase();
  return v === v.toLowerCase() && (APPOINTMENT_STATUSES as readonly string[]).includes(up) ? (up as AppointmentStatus) : null;
}
