#!/usr/bin/env node
// Usage: node scripts/new-module.mjs M02 hospital-registry "Hospital Registry, Configuration and Onboarding"
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";

const [id, slug, ...rest] = process.argv.slice(2);
const name = rest.join(" ");
if (!/^M\d\d$/.test(id ?? "") || !/^[a-z][a-z0-9-]+$/.test(slug ?? "") || !name) {
  console.error('Usage: node scripts/new-module.mjs M02 hospital-registry "Module name"');
  process.exit(1);
}
const dir = `src/modules/${slug}`;
if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(1); }
mkdirSync(dir, { recursive: true });
const camel = slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

writeFileSync(`${dir}/module.ts`, `import type { ModuleManifest } from "@/shared/module";

export const manifest: ModuleManifest = {
  id: "${id}",
  slug: "${slug}",
  name: ${JSON.stringify(name)},
  status: "IN_PROGRESS",
  dependsOn: [], // spec IDs whose public API this module calls, e.g. ["M01"]
  ownedModels: [], // Prisma models this module owns
  permissions: [],
  publishedEvents: [],
};
`);
writeFileSync(`${dir}/index.ts`, `/**
 * PUBLIC API of ${id} ${name}.
 * Only this file may be imported from outside the module. Export commands, queries and types here.
 */
export { manifest } from "./module";
`);
writeFileSync(`${dir}/README.md`, `# ${id} ${name}

Spec: \`docs/modules/${id}-*.md\`. Status and next task: \`docs/PROGRESS.md\`.
Layout: domain/ commands/ queries/ repository/ events.ts permissions.ts module.ts index.ts (see docs/ARCHITECTURE.md).
`);

const reg = "src/modules/registry.ts";
let s = readFileSync(reg, "utf8");
s = s.replace("// NEW-MODULE-IMPORT", `import { manifest as ${camel} } from "./${slug}/module";\n// NEW-MODULE-IMPORT`);
s = s.replace("  // NEW-MODULE-ENTRY", `  ${camel},\n  // NEW-MODULE-ENTRY`);
writeFileSync(reg, s);
console.log(`Created ${dir} and registered it. Next: update docs/PROGRESS.md, add models to prisma/schema.prisma, fill module.ts.`);
