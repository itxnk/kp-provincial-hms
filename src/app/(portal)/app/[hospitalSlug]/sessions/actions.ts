"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { revokeSessions } from "@/modules/identity-access";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { isUuidLike } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { ValidationError } from "@/shared/errors";

export type State = ActionResult<unknown> | null;

/** Hospital scope: the hospital comes from the route slug, re-checked against the person's assignments; the command checks `session.revoke` there. */
export async function revokeHospitalSessionsAction(_p: State, fd: FormData): Promise<State> {
  const slug = String(fd.get("hospital") ?? "").trim();
  const hospital = await requireHospitalWorkspace(slug);
  const user = await requireUser();
  const correlationId = randomUUID();
  const userId = String(fd.get("userId") ?? "").trim();
  const reason = String(fd.get("reasonCode") ?? "").trim();
  const r = await toActionResult(async () => {
    if (!isUuidLike(userId)) throw new ValidationError("User id is not valid", { field: "userId" });
    return revokeSessions(getCommandDeps(), requestContextFor(user, hospital.hospitalId, correlationId), { userId, scope: { type: "HOSPITAL", hospitalId: hospital.hospitalId }, reasonCode: reason || null });
  }, { correlationId });
  if (r.ok) revalidatePath(`/app/${slug}/sessions`);
  return r;
}
