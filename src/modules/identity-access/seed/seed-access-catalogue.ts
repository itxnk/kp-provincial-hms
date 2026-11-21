import { createHash } from "node:crypto";
import type { SqlTx } from "@/shared/audit-outbox";
import { PERMISSIONS, ROLES, ROLE_GRANTS } from "./catalogue.data";

/**
 * Name-based UUID so every environment seeds the same ids: SHA-256 of a fixed namespace plus the name, first 16 bytes, laid out as a
 * version-8 (custom, RFC 9562) UUID. It replaces the earlier version-5 / SHA-1 form (SonarQube issue 001). The ids are identifiers only:
 * not a secret, token or credential. Changing the namespace, the hash or the layout changes EVERY id (roles, permissions, grants,
 * hospitals, districts, idempotency keys): do it only on an empty database that is re-seeded afterwards.
 */
const NAMESPACE = "6f1d3a52-8c47-4e0b-9a13-5b2e7c9d4a10";
export function deterministicUuid(name: string): string {
  const ns = Buffer.from(NAMESPACE.replace(/-/g, ""), "hex");
  const h = createHash("sha256").update(ns).update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x80; // version 8
  h[8] = (h[8]! & 0x3f) | 0x80; // RFC variant
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export interface SeedResult {
  roles: number;
  permissions: number;
  grants: number;
}

/**
 * Idempotent, deterministic upsert of the Role / Permission / RolePermission catalogue (synthetic dev data).
 * Safe to re-run. Never deletes: a role/permission/grant removed from the matrix must be retired by a reviewed
 * migration, not by a seed. Grants are matrix v0.1 CANDIDATES only (D-15, D-16); production grants need owner approval.
 */
export async function seedAccessCatalogue(tx: SqlTx): Promise<SeedResult> {
  for (const r of ROLES) {
    await tx.$executeRawUnsafe(
      `INSERT INTO "Role"("roleId","roleCode","name","description","isReadOnly","updatedAt")
       VALUES ($1::uuid,$2,$3,$4,$5::boolean,now())
       ON CONFLICT ("roleCode") DO UPDATE
         SET "name"=EXCLUDED."name","description"=EXCLUDED."description","isReadOnly"=EXCLUDED."isReadOnly","updatedAt"=now()`,
      deterministicUuid(`role:${r.roleCode}`),
      r.roleCode,
      r.name,
      r.description,
      r.isReadOnly,
    );
  }
  for (const p of PERMISSIONS) {
    await tx.$executeRawUnsafe(
      `INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt")
       VALUES ($1::uuid,$2,$3,$4,$5,now())
       ON CONFLICT ("permissionCode") DO UPDATE
         SET "resourceCode"=EXCLUDED."resourceCode","actionCode"=EXCLUDED."actionCode","description"=EXCLUDED."description","updatedAt"=now()`,
      deterministicUuid(`permission:${p.permissionCode}`),
      p.permissionCode,
      p.resourceCode,
      p.actionCode,
      p.description,
    );
  }
  for (const g of ROLE_GRANTS) {
    const n = await tx.$executeRawUnsafe(
      `INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt")
       SELECT $1::uuid, r."roleId", p."permissionId", 'ALLOW', now()
       FROM "Role" r, "Permission" p WHERE r."roleCode"=$2 AND p."permissionCode"=$3
       ON CONFLICT ("roleId","permissionId") DO UPDATE SET "effect"=EXCLUDED."effect","updatedAt"=now()`,
      deterministicUuid(`grant:${g.roleCode}:${g.permissionCode}`),
      g.roleCode,
      g.permissionCode,
    );
    if (n !== 1) throw new Error(`seed grant ${g.roleCode} -> ${g.permissionCode} matched no role/permission`);
  }
  return { roles: ROLES.length, permissions: PERMISSIONS.length, grants: ROLE_GRANTS.length };
}
