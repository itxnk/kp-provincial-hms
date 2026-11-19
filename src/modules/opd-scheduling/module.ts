import type { ModuleManifest } from "@/shared/module";

export const manifest: ModuleManifest = {
  id: "M06",
  slug: "opd-scheduling",
  name: "OPD Scheduling and Doctor Availability",
  status: "IN_PROGRESS",
  dependsOn: [], // the patient's reads return ids only; the portal layer adds doctor, department and hospital names from M01 and M02's public queries
  ownedModels: ["OPDAppointment"], // PD-4 (D-71); PD-5 adds the patient's book and cancel commands (D-72). DoctorSchedule, DoctorCapacity, Queue and the staff-side commands are NOT built
  permissions: [], // opd.* codes arrive with the staff-side slice; the patient's own appointments are scoped by the session patient id (D-65)
  publishedEvents: ["opd.appointment.booked", "opd.appointment.cancelled"], // PD-5 (D-72)
};
