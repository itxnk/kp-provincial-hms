// Staff side of C-6: the clinic times a hospital has published, for its admin. Needs `schedule.local.manage` at that hospital.
import type { Authorizer } from "@/shared/authorization";
import { ValidationError } from "@/shared/errors";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { localDayOf, type SlotPolicy } from "../domain/schedule-rules";
import { listHospitalSessions, type ClinicSessionRow } from "../repository/schedule-repository";
import { SCHEDULE_PERMISSION } from "../commands/set-doctor-schedule";

export type { ClinicSessionRow };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listClinicSchedules(deps: { db: TxRunner; authorizer: Authorizer; slotPolicy: SlotPolicy; now?: () => Date }, ctx: RequestContext, hospitalId: string): Promise<ClinicSessionRow[]> {
  if (!UUID.test(hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  await deps.authorizer.require(ctx, SCHEDULE_PERMISSION, { type: "HOSPITAL", hospitalId });
  const today = localDayOf((deps.now ?? (() => new Date()))(), deps.slotPolicy);
  return deps.db.transaction((tx) => listHospitalSessions(tx, hospitalId, today));
}
