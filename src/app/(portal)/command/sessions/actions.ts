"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { revokeSessions } from "@/modules/identity-access";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { isUuidLike } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { ValidationError } from "@/shared/errors";

export type State = ActionResult<unknown> | null;

export async function revokeSessionsAction(_p: State, fd: FormData): Promise<State> {
  await requireCommandCentre();
  const user = await requireUser();
  const correlationId = randomUUID();
  const userId = String(fd.get("userId") ?? "").trim();
  const reason = String(fd.get("reasonCode") ?? "").trim();
  const r = await toActionResult(async () => {
    if (!isUuidLike(userId)) throw new ValidationError("User id is not valid", { field: "userId" });
    return revokeSessions(getCommandDeps(), requestContextFor(user, null, correlationId), { userId, scope: { type: "PROVINCE" }, reasonCode: reason || null });
  }, { correlationId });
  if (r.ok) revalidatePath("/command/sessions");
  return r;
}
