/**
 * The contract every module must satisfy. A module is an ownership boundary inside ONE deployable app
 * (modular monolith), not a separate service. See docs/ARCHITECTURE.md.
 */
export type ModuleStatus = "NOT_STARTED" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

export interface PermissionDef {
  /** Canonical code, e.g. "iam.role.assignment.manage". Must match docs/source/roles-permissions.md. */
  code: string;
  description: string;
}

export interface ModuleManifest {
  /** Spec ID, e.g. "M01". */
  id: string;
  /** Folder name under src/modules, e.g. "identity-access". */
  slug: string;
  name: string;
  status: ModuleStatus;
  /** Spec IDs of modules whose PUBLIC API this module calls. Checked by tests/architecture.test.ts. */
  dependsOn: string[];
  /** Prisma models this module owns (single write path). Checked against prisma/schema.prisma. */
  ownedModels: string[];
  permissions: PermissionDef[];
  /** Domain events this module publishes, e.g. "role.assignment.changed". */
  publishedEvents: string[];
}
