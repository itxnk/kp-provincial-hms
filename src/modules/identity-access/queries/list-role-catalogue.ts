import type { Authorizer } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";

export interface RoleCatalogueEntry {
  roleCode: string;
  name: string;
  description: string;
  isReadOnly: boolean;
  isActive: boolean;
  permissions: { code: string; effect: string }[];
}

/** Read-only view of the global role/permission catalogue. Needs `role.catalogue.manage` at PROVINCE scope. */
export async function listRoleCatalogue(deps: { db: TxRunner; authorizer: Authorizer }, ctx: RequestContext): Promise<RoleCatalogueEntry[]> {
  await deps.authorizer.require(ctx, "role.catalogue.manage", { type: "PROVINCE" });
  const rows = await deps.db.transaction((tx) =>
    tx.$queryRawUnsafe<{ roleCode: string; name: string; description: string; isReadOnly: boolean; isActive: boolean; permissionCode: string | null; effect: string | null }[]>(
      `SELECT r."roleCode", r."name", r."description", r."isReadOnly", r."isActive", p."permissionCode", rp."effect"
         FROM "Role" r
         LEFT JOIN "RolePermission" rp ON rp."roleId" = r."roleId"
         LEFT JOIN "Permission" p ON p."permissionId" = rp."permissionId"
        ORDER BY r."name" ASC, p."permissionCode" ASC`,
    ),
  );
  const out = new Map<string, RoleCatalogueEntry>();
  for (const r of rows) {
    let e = out.get(r.roleCode);
    if (!e) out.set(r.roleCode, (e = { roleCode: r.roleCode, name: r.name, description: r.description, isReadOnly: r.isReadOnly, isActive: r.isActive, permissions: [] }));
    if (r.permissionCode && r.effect) e.permissions.push({ code: r.permissionCode, effect: r.effect });
  }
  return [...out.values()];
}
