import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { RequestContext } from "@/shared/request-context";
import { canMove, isActivation, isHospitalStatus, permissionForMove, type HospitalStatus } from "../domain/status";
import { HOSPITAL_SUSPENDED } from "../events";
import { lockHospitalById, setHospitalStatus } from "../repository/hospital-repository";
import type { Deps } from "./create-hospital";

export interface ChangeHospitalStatusInput {
  hospitalId: string;
  to: string;
  reasonCode?: string;
}

/**
 * Moves a hospital along the lifecycle. Activation (READY_FOR_APPROVAL -> ACTIVE) is refused here: it needs the go-live
 * checklist, evidence and an authorized approver, which arrive with approveHospitalActivation.
 */
export async function changeHospitalStatus(deps: Deps, ctx: RequestContext, input: ChangeHospitalStatusInput): Promise<{ from: HospitalStatus; to: HospitalStatus }> {
  if (!isHospitalStatus(input.to)) throw new ValidationError("Unknown hospital status", { to: input.to });
  const to = input.to;
  await deps.authorizer.require(ctx, permissionForMove(to), { type: "HOSPITAL", hospitalId: input.hospitalId });

  return deps.db.transaction(async (tx) => {
    const current = await lockHospitalById(tx, input.hospitalId);
    if (!current) throw new NotFoundError("Hospital not found", { hospitalId: input.hospitalId });
    const from = current.status;

    if (isActivation(from, to))
      throw new ConflictError("Activation requires the go-live checklist and approval (approveHospitalActivation)", { from, to });
    if (!canMove(from, to)) throw new ConflictError(`Cannot move a hospital from ${from} to ${to}`, { from, to });

    await setHospitalStatus(tx, current.hospitalId, to);
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL",
        hospitalId: current.hospitalId,
        actionCode: "hospital.status.changed",
        resourceType: "Hospital",
        resourceId: current.hospitalId,
        outcome: "SUCCESS",
        reasonCode: input.reasonCode ?? null,
        changeSummary: { from, to },
      },
      outbox:
        to === "SUSPENDED"
          ? {
              scopeType: "HOSPITAL",
              hospitalId: current.hospitalId,
              aggregateType: "Hospital",
              aggregateId: current.hospitalId,
              eventType: HOSPITAL_SUSPENDED,
              payload: { hospitalId: current.hospitalId, slug: current.slug, from },
            }
          : undefined,
    });
    return { from, to };
  });
}
