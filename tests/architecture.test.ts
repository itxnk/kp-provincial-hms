import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const MODULES_DIR = join(SRC, "modules");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const importsOf = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((m) => m[1]!);

const slugs = readdirSync(MODULES_DIR).filter((n) => statSync(join(MODULES_DIR, n)).isDirectory());
const manifestSrc = (slug: string) => readFileSync(join(MODULES_DIR, slug, "module.ts"), "utf8");
const field = (src: string, key: string) => src.match(new RegExp(`${key}:\\s*"([^"]+)"`))?.[1];
const arr = (src: string, key: string) =>
  [...(src.match(new RegExp(`${key}:\\s*\\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]!);

const idBySlug = Object.fromEntries(slugs.map((s) => [s, field(manifestSrc(s), "id")!]));
const slugById = Object.fromEntries(Object.entries(idBySlug).map(([s, i]) => [i, s]));

describe("modular monolith boundaries", () => {
  it("every module folder has module.ts, index.ts and README.md", () => {
    for (const s of slugs)
      for (const f of ["module.ts", "index.ts", "README.md"])
        expect(existsSync(join(MODULES_DIR, s, f)), `${s}/${f}`).toBe(true);
  });

  it("module ids are unique and match registry.ts", () => {
    const ids = Object.values(idBySlug);
    expect(new Set(ids).size).toBe(ids.length);
    const registry = readFileSync(join(MODULES_DIR, "registry.ts"), "utf8");
    for (const s of slugs) expect(registry, `${s} missing from registry.ts`).toContain(`./${s}/module`);
  });

  it("modules import other modules only through their public index and only if declared in dependsOn", () => {
    for (const s of slugs) {
      const deps = arr(manifestSrc(s), "dependsOn");
      for (const file of walk(join(MODULES_DIR, s))) {
        for (const imp of importsOf(file)) {
          const rel = relative(SRC, file).split(sep).join("/");
          const m = imp.match(/^@\/modules\/([^/]+)(\/.*)?$/);
          if (m && m[1] !== s && m[1] !== "registry") {
            expect(m[2], `${rel} deep-imports ${imp}`).toBeUndefined();
            expect(deps, `${rel} imports ${m[1]} but ${idBySlug[m[1]!]} not in dependsOn`).toContain(idBySlug[m[1]!]);
          }
          if (imp.startsWith(".")) {
            const target = join(file, "..", imp);
            expect(target.startsWith(join(MODULES_DIR, s)), `${rel} reaches outside its module via ${imp}`).toBe(true);
          }
        }
      }
    }
  });

  it("dependsOn refers to real modules and has no cycles", () => {
    const graph = Object.fromEntries(slugs.map((s) => [idBySlug[s]!, arr(manifestSrc(s), "dependsOn")]));
    for (const [id, deps] of Object.entries(graph)) for (const d of deps) expect(graph[d], `${id} -> ${d}`).toBeDefined();
    const state: Record<string, number> = {};
    const visit = (n: string) => {
      expect(state[n], `cycle at ${n}`).not.toBe(1);
      if (state[n]) return;
      state[n] = 1;
      graph[n]!.forEach(visit);
      state[n] = 2;
    };
    Object.keys(graph).forEach(visit);
  });

  it("shared code and app code never reach into module internals", () => {
    const files = [...walk(join(SRC, "shared")), ...(existsSync(join(SRC, "app")) ? walk(join(SRC, "app")) : [])];
    for (const file of files)
      for (const imp of importsOf(file)) {
        const m = imp.match(/^@\/modules\/([^/]+)(\/.*)?$/);
        if (!m) continue;
        const rel = relative(SRC, file).split(sep).join("/");
        expect(rel.startsWith("shared/"), `${rel} (shared) must not import modules`).toBe(false);
        if (m[1] !== "registry") expect(m[2], `${rel} deep-imports ${imp}`).toBeUndefined();
      }
  });

  it("every owned model exists in the Prisma schema and no model has two owners", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const seen = new Map<string, string>();
    for (const s of slugs)
      for (const model of arr(manifestSrc(s), "ownedModels")) {
        expect(schema, `${s} owns unknown model ${model}`).toMatch(new RegExp(`^model ${model} \\{`, "m"));
        expect(seen.get(model), `${model} owned by ${seen.get(model)} and ${s}`).toBeUndefined();
        seen.set(model, s);
      }
  });

  it("slugById sanity", () => expect(Object.keys(slugById).length).toBe(slugs.length));
});
