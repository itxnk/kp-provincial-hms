import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { validateAddress, validateHospitalCode, validateName, validateSlug, validateTier } from "../domain/hospital-rules";
import { HOSPITAL_CREATED } from "../events";
import { districtExists, findHospitalBySlug, insertHospital } from "../repository/hospital-repository";

export interface Deps {
  db: TxRunner;
  authorizer: Authorizer;
}

export interface CreateHospitalInput {
  hospitalCode: string;
  slug: string;
  name: string;
  tier: string;
  districtId: string;
  address?: Record<string, unknown> | null;
}

const isUniqueViolation = (e: unknown, constraint: string) => e instanceof Error && e.message.includes(constraint);

/** Registry record in DRAFT status. Province-level action: only roles holding hospital.registry.create at PROVINCE scope. */
export async function createHospital(deps: Deps, ctx: RequestContext, input: CreateHospitalInput): Promise<{ hospitalId: string }> {
  await deps.authorizer.require(ctx, "hospital.registry.create", { type: "PROVINCE" });

  const row = {
    hospitalId: randomUUID(),
    hospitalCode: validateHospitalCode(input.hospitalCode),
    slug: validateSlug(input.slug),
    name: validateName(input.name),
    tier: validateTier(input.tier),
    districtId: input.districtId,
    address: validateAddress(input.address),
    status: "DRAFT" as const,
  };

  try {
    return await deps.db.transaction(async (tx) => {
      if (!(await districtExists(tx, row.districtId))) throw new NotFoundError("District not found or inactive", { districtId: row.districtId });
      if (await findHospitalBySlug(tx, row.slug)) throw new ConflictError("A hospital with this slug already exists", { slug: row.slug });

      await insertHospital(tx, row);
      await recordCommandEffects(tx, ctx, {
        audit: {
          scopeType: "HOSPITAL",
          hospitalId: row.hospitalId,
          actionCode: "hospital.created",
          resourceType: "Hospital",
          resourceId: row.hospitalId,
          outcome: "SUCCESS",
          changeSummary: { slug: row.slug, hospitalCode: row.hospitalCode, tier: row.tier, districtId: row.districtId, status: row.status },
        },
        outbox: {
          scopeType: "HOSPITAL",
          hospitalId: row.hospitalId,
          aggregateType: "Hospital",
          aggregateId: row.hospitalId,
          eventType: HOSPITAL_CREATED,
          payload: { hospitalId: row.hospitalId, slug: row.slug, status: row.status },
        },
      });
      return { hospitalId: row.hospitalId };
    });
  } catch (e) {
    // A concurrent insert can still win the race after the pre-check; the DB unique indexes are the real guard.
    if (isUniqueViolation(e, "Hospital_slug_key")) throw new ConflictError("A hospital with this slug already exists", { slug: row.slug });
    if (isUniqueViolation(e, "Hospital_hospitalCode_key")) throw new ConflictError("A hospital with this code already exists", { hospitalCode: row.hospitalCode });
    throw e;
  }
}
