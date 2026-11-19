// PD-5 (D-72, G-1): finds where a patient's booking for one doctor lands. Composition only, no rule of its own beyond "exactly one": M01 says which of the
// doctor's deployments count on that UTC day (D-34), M02 says which of their departments are open for booking. One match is the target; none or several
// is refused (several would force a guess about the hospital, so it fails closed). The UTC day is the one of the appointment time (D-34: the hospital's
// own time zone is still an open decision).
import type { listActiveDeploymentsForUser } from "@/modules/identity-access";
import type { listBookableDepartmentIds } from "@/modules/hospital-registry";
import type { TargetResolution } from "@/modules/opd-scheduling";
import type { SqlDb } from "@/shared/sql";

export interface BookingTargetDeps {
  listActiveDeploymentsForUser: typeof listActiveDeploymentsForUser;
  listBookableDepartmentIds: typeof listBookableDepartmentIds;
}

export function createTargetResolver(deps: BookingTargetDeps) {
  return async (tx: SqlDb, doctorUserId: string, at: Date): Promise<TargetResolution> => {
    const day = at.toISOString().slice(0, 10);
    const active = await deps.listActiveDeploymentsForUser(tx, doctorUserId, day);
    if (active.length === 0) return { kind: "none" };
    const open = new Set(await deps.listBookableDepartmentIds(tx, active.map((d) => d.hospitalDepartmentId)));
    const usable = active.filter((d) => open.has(d.hospitalDepartmentId));
    if (usable.length === 0) return { kind: "none" };
    if (usable.length > 1) return { kind: "ambiguous" };
    const d = usable[0]!;
    return { kind: "ok", target: { hospitalId: d.hospitalId, hospitalDepartmentId: d.hospitalDepartmentId, staffDeploymentId: d.staffDeploymentId } };
  };
}
