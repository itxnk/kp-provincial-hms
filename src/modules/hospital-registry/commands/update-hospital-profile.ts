import { ConflictError, NotFoundError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import { validateAddress, validateName, validateTier } from "../domain/hospital-rules";
import { isProfileEditable } from "../domain/status";
import { districtExists, lockHospitalById, updateHospitalProfileFields } from "../repository/hospital-repository";
import type { Deps } from "./create-hospital";

export interface UpdateHospitalProfileInput {
  hospitalId: string;
  name?: string;
  tier?: string;
  districtId?: string;
  address?: Record<string, unknown> | null;
}

/** Edits name, tier, district and address. slug and hospitalCode are identity and are not changeable here (D-19). */
export async function updateHospitalProfile(deps: Deps, ctx: RequestContext, input: UpdateHospitalProfileInput): Promise<{ changed: string[] }> {
  await deps.authorizer.require(ctx, "hospital.registry.update", { type: "HOSPITAL", hospitalId: input.hospitalId });

  return deps.db.transaction(async (tx) => {
    const current = await lockHospitalById(tx, input.hospitalId);
    if (!current) throw new NotFoundError("Hospital not found", { hospitalId: input.hospitalId });
    if (!isProfileEditable(current.status)) throw new ConflictError("A retired hospital's profile cannot be edited", { status: current.status });

    const next = {
      name: input.name !== undefined ? validateName(input.name) : current.name,
      tier: input.tier !== undefined ? validateTier(input.tier) : current.tier,
      districtId: input.districtId ?? current.districtId,
      address: input.address !== undefined ? validateAddress(input.address) : current.address,
    };
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const k of ["name", "tier", "districtId"] as const) if (next[k] !== current[k]) changes[k] = { from: current[k], to: next[k] };
    if (JSON.stringify(next.address) !== JSON.stringify(current.address)) changes.address = { from: current.address, to: next.address };

    const changed = Object.keys(changes);
    if (changed.length === 0) return { changed };
    if (changes.districtId && !(await districtExists(tx, next.districtId))) throw new NotFoundError("District not found or inactive", { districtId: next.districtId });

    await updateHospitalProfileFields(tx, current.hospitalId, next);
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL",
        hospitalId: current.hospitalId,
        actionCode: "hospital.profile.updated",
        resourceType: "Hospital",
        resourceId: current.hospitalId,
        outcome: "SUCCESS",
        changeSummary: { changes },
      },
    });
    return { changed };
  });
}
