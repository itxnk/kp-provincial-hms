import type { ModuleManifest } from "@/shared/module";

export const manifest: ModuleManifest = {
  id: "M04",
  slug: "patient-care",
  name: "Patient Care and Clinical Documentation",
  status: "IN_PROGRESS",
  dependsOn: [], // the patient's reads return ids only; the portal layer adds doctor and hospital names from M01 and M02's public queries
  ownedModels: ["Encounter", "PatientRecordFile"], // PD-6 (D-73): minimal Encounter; PatientRecordFile is PROPOSED (G-3). Clinical notes, discharge summaries and the staff-side commands are NOT built
  permissions: [], // clinical.* codes arrive with the staff-side slice; the patient's own records are scoped by the session patient id and the release gate (G-7)
  publishedEvents: [],
};
