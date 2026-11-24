import type { PermissionDef } from "@/shared/module";

/**
 * Permission codes M01 declares. Codes come from docs/source/roles-permissions.md section 9 (the Roles Matrix wins over the
 * [PROPOSED] iam.* names in the module spec; see D-17). Checked against the generated catalogue by tests/m01-catalogue.test.ts.
 */
export const M01_PERMISSIONS: PermissionDef[] = [
  { code: "user.account.manage", description: "Create/invite/suspend/revoke eligible staff accounts." },
  { code: "role.catalogue.manage", description: "Create/change the global role/permission catalogue." },
  { code: "role.assignment.manage", description: "Create/change/revoke scoped user-role assignments." },
  { code: "staff.deployment.manage", description: "Add/update staff deployment at one hospital." },
  { code: "session.revoke", description: "Revoke or invalidate sessions after role/scope/account changes." },
  { code: "patient.portal.recover", description: "Verify a patient in person and issue a one-time code so the patient can reset the portal password (PROPOSED, D-77)." },
];
