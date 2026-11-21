"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { resetStaffMfa } from "@/modules/identity-access";
import { toActionResult } from "@/lib/action-result";
import { isUuidLike } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { ValidationError } from "@/shared/errors";

/** Removes a colleague's authenticator after they lost the device (C-8). They enrol a new one at their next sign-in, and their open sessions end. */
export async function resetMfaAction(fd: FormData): Promise<void> {
  await requireCommandCentre();
  const user = await requireUser();
  const correlationId = randomUUID();
  const userId = String(fd.get("userId") ?? "").trim();
  const r = await toActionResult(async () => {
    if (!isUuidLike(userId)) throw new ValidationError("User id is not valid", { field: "userId" });
    return resetStaffMfa(getCommandDeps(), requestContextFor(user, null, correlationId), { userId, scope: { type: "PROVINCE" }, reasonCode: "DEVICE_LOST" });
  }, { correlationId });
  redirect(`/command/users?mfa=${r.ok ? "reset" : "error"}`);
}
