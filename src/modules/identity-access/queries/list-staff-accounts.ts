import type { Authorizer } from "@/shared/authorization";
import { ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";

export interface StaffAccountView {
  userId: string;
  fullName: string;
  email: string | null;
  accountStatus: string;
  lastLoginAt: Date | null;
  createdAt: Date;
  openAssignments: number;
}

export const STAFF_ACCOUNT_STATUSES = ["INVITED", "ACTIVE", "SUSPENDED", "LOCKED", "DISABLED"] as const;
export const MAX_STAFF_LIST = 100;

/**
 * Staff directory for the command centre: people who have a staff identity or at least one role assignment (patients are not
 * staff). Needs `user.account.manage` at PROVINCE scope. Search matches name or email. Never returns identity, phone or credentials.
 */
export async function listStaffAccounts(
  deps: { db: TxRunner; authorizer: Authorizer },
  ctx: RequestContext,
  opts: { q?: string; status?: string; limit?: number } = {},
): Promise<StaffAccountView[]> {
  await deps.authorizer.require(ctx, "user.account.manage", { type: "PROVINCE" });
  const limit = opts.limit ?? MAX_STAFF_LIST;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_STAFF_LIST) throw new ValidationError("Limit is not valid", { field: "limit" });
  if (opts.status && !(STAFF_ACCOUNT_STATUSES as readonly string[]).includes(opts.status)) throw new ValidationError("Status is not valid", { field: "status" });
  const q = (opts.q ?? "").trim().slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`);
  return deps.db.transaction((tx) =>
    tx.$queryRawUnsafe<StaffAccountView[]>(
      `SELECT u."userId", u."fullName", u."email", u."accountStatus", u."lastLoginAt", u."createdAt",
              (SELECT count(*)::int FROM "UserRoleAssignment" a WHERE a."userId"=u."userId" AND a."status" IN ('ACTIVE','PENDING')
                  AND (a."validTo" IS NULL OR a."validTo" > now())) AS "openAssignments"
         FROM "GlobalUser" u
        WHERE (u."staffIdentityLookupHash" IS NOT NULL OR EXISTS (SELECT 1 FROM "UserRoleAssignment" a WHERE a."userId"=u."userId"))
          AND ($1 = '' OR u."fullName" ILIKE '%' || $1 || '%' OR u."email" ILIKE '%' || $1 || '%')
          AND ($2::text IS NULL OR u."accountStatus" = $2)
        ORDER BY u."fullName" ASC
        LIMIT $3`,
      q,
      opts.status || null,
      limit,
    ),
  );
}
