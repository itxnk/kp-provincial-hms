import type { ModuleManifest } from "@/shared/module";

export const manifest: ModuleManifest = {
  id: "M12",
  slug: "pharmacy-stores",
  name: "Pharmacy and Stores",
  status: "IN_PROGRESS",
  dependsOn: [], // the patient's reads return ids only; the portal layer adds doctor and hospital names from M01 and M02's public queries
  ownedModels: ["Medicine", "MedicationOrder", "MedicationOrderLine"], // PD-6 (D-73): minimal tables and the patient's own released prescriptions. Dispensing, stock, formulary and the staff-side commands are NOT built
  permissions: [], // pharmacy.* codes arrive with the staff-side slice; the patient's own prescriptions are scoped by the session patient id and the release gate (G-7)
  publishedEvents: [],
};
