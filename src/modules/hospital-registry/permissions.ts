import type { PermissionDef } from "@/shared/module";

/**
 * Codes from docs/source/roles-permissions.md section 9. The spec also names `hospital.configuration.manage`, which the
 * matrix does not define (see D-20); `hospital.activation.approve` joins with the activation slice.
 */
export const M02_PERMISSIONS: PermissionDef[] = [
  { code: "hospital.registry.create", description: "Create a hospital registry record." },
  { code: "hospital.registry.update", description: "Update hospital registry/configuration status." },
  { code: "hospital.onboarding.manage", description: "Manage assigned hospital onboarding configuration/checklists." },
];
