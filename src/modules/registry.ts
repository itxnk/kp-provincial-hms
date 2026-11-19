import type { ModuleManifest } from "@/shared/module";
import { manifest as identityAccess } from "./identity-access/module";
import { manifest as hospitalRegistry } from "./hospital-registry/module";
import { manifest as patientIdentity } from "./patient-identity/module";
import { manifest as integrationsOutbox } from "./integrations-outbox/module";
import { manifest as opdScheduling } from "./opd-scheduling/module";
import { manifest as patientCare } from "./patient-care/module";
import { manifest as pharmacyStores } from "./pharmacy-stores/module";
// NEW-MODULE-IMPORT (scripts/new-module.mjs inserts above this line)

/** Every module in the app. Dependencies are declared in each manifest. */
export const modules: ModuleManifest[] = [
  identityAccess,
  hospitalRegistry,
  patientIdentity,
  integrationsOutbox,
  opdScheduling,
  patientCare,
  pharmacyStores,
  // NEW-MODULE-ENTRY (scripts/new-module.mjs inserts above this line)
];
