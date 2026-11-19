import type { ModuleManifest } from "@/shared/module";
import { PATIENT_CONTACT_UPDATED } from "./events";

export const manifest: ModuleManifest = {
  id: "M03",
  slug: "patient-identity",
  name: "Patient Identity, Registration and Guardian Access",
  status: "IN_PROGRESS",
  dependsOn: [], // authorization is injected through the shared Authorizer (M01 implements it); M03 never imports M01
  ownedModels: ["Patient", "PatientIdentity"],
  permissions: [], // patient.identity.* codes arrive with the staff-facing registry commands (not part of PA)
  publishedEvents: [PATIENT_CONTACT_UPDATED],
};
