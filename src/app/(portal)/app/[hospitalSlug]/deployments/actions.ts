"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { changeDeploymentStatus, deployStaff } from "@/modules/identity-access";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";

export type State = ActionResult<unknown> | null;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Today in Pakistan time as YYYY-MM-DD (the deployment day follows the province's clock). */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());

// The hospital comes from the route slug and is re-checked against the person's own assignments (requireHospitalWorkspace);
// the command then authorizes `staff.deployment.manage` at that hospital again.
export async function deployStaffAction(_p: State, fd: FormData): Promise<State> {
  const slug = str(fd, "hospital");
  const hospital = await requireHospitalWorkspace(slug);
  const user = await requireUser();
  const correlationId = randomUUID();
  const r = await toActionResult(
    () => deployStaff(getCommandDeps(), requestContextFor(user, hospital.hospitalId, correlationId), {
      hospitalId: hospital.hospitalId, userId: str(fd, "userId"), jobTitleCode: str(fd, "jobTitleCode"),
      effectiveFrom: str(fd, "effectiveFrom") || today(), effectiveTo: str(fd, "effectiveTo") || null,
    }),
    { correlationId },
  );
  if (r.ok) revalidatePath(`/app/${slug}/deployments`);
  return r;
}

export async function deploymentStatusAction(_p: State, fd: FormData): Promise<State> {
  const slug = str(fd, "hospital");
  const hospital = await requireHospitalWorkspace(slug);
  const user = await requireUser();
  const correlationId = randomUUID();
  const r = await toActionResult(
    () => changeDeploymentStatus(getCommandDeps(), requestContextFor(user, hospital.hospitalId, correlationId), {
      hospitalId: hospital.hospitalId, staffDeploymentId: str(fd, "id"), status: str(fd, "status"), today: today(),
    }),
    { correlationId },
  );
  if (r.ok) revalidatePath(`/app/${slug}/deployments`);
  return r;
}
