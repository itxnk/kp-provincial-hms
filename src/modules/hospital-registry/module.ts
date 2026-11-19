import type { ModuleManifest } from "@/shared/module";
import { M02_PERMISSIONS } from "./permissions";

export const manifest: ModuleManifest = {
  id: "M02",
  slug: "hospital-registry",
  name: "Hospital Registry, Configuration and Onboarding",
  status: "IN_PROGRESS",
  dependsOn: ["M01"], // authorization is injected through the shared Authorizer that M01 implements
  ownedModels: ["District", "Hospital", "DepartmentTemplate", "HospitalDepartment"], // the last two are minimal (PD-4, D-71)
  permissions: M02_PERMISSIONS,
  publishedEvents: ["hospital.created", "hospital.suspended"],
};
