"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { listPatientSummaries } from "@/modules/patient-identity";
import { ClinicTimesNeedConfirmationError, setDoctorWeeklySchedule } from "@/modules/opd-scheduling";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { describeOutside, sessionsFromForm, OUTSIDE_LIST_LIMIT, type OutsideWarning } from "@/lib/clinic-schedule";
import { getScheduleDeps } from "@/lib/clinic-schedule-server";
import { requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { ValidationError } from "@/shared/errors";

export type ClinicTimesOutcome = { status: "saved"; sessions: number; flagged: number } | OutsideWarning;
export type State = ActionResult<ClinicTimesOutcome> | null;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

// The hospital comes from the route slug and is re-checked against the person's own assignments; the command authorizes `schedule.local.manage` there again.
export async function saveClinicTimesAction(_p: State, fd: FormData): Promise<State> {
  const slug = str(fd, "hospital");
  const hospital = await requireHospitalWorkspace(slug);
  const user = await requireUser();
  const correlationId = randomUUID();
  const { sessions, errors } = sessionsFromForm((n) => str(fd, n));
  const r = await toActionResult(
    async () => {
      if (Object.keys(errors).length > 0) throw new ValidationError("Some times are incomplete", { fieldErrors: errors });
      const deps = getScheduleDeps();
      try {
        const done = await setDoctorWeeklySchedule(deps, requestContextFor(user, hospital.hospitalId, correlationId), {
          hospitalId: hospital.hospitalId, staffDeploymentId: str(fd, "deployment"), effectiveFrom: str(fd, "effectiveFrom") || null, sessions, confirmOutside: str(fd, "confirmOutside") || null,
        });
        return { status: "saved", sessions: done.sessions, flagged: done.flaggedAppointments } as ClinicTimesOutcome;
      } catch (e) {
        if (!(e instanceof ClinicTimesNeedConfirmationError)) throw e;
        // Nothing was saved. Show who is affected; patient names (name only) are added here because M06 imports no other module.
        const top = e.affected.slice(0, OUTSIDE_LIST_LIMIT);
        const names = new Map((await deps.db.transaction((tx) => listPatientSummaries(tx, top.map((a) => a.patientId)))).map((p) => [p.patientId, p.fullName]));
        return describeOutside(e.affected, e.digest, (id) => names.get(id), deps.slotPolicy.utcOffsetMinutes) as ClinicTimesOutcome;
      }
    },
    { correlationId },
  );
  if (r.ok) { revalidatePath(`/app/${slug}/clinic-schedule`); revalidatePath(`/app/${slug}/clinic-schedule/${str(fd, "deployment")}`); }
  return r;
}
