"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { assignRole, revokeRoleAssignment, type AssignRoleResult, type RevokeRoleAssignmentResult } from "@/modules/identity-access";
import { getHospitalBySlug } from "@/modules/hospital-registry";
import { ValidationError } from "@/shared/errors";
import { toActionFailure, toActionResult, type ActionResult } from "@/lib/action-result";
import { isUuidLike, parseAssignForm } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";

export type AssignState = ActionResult<AssignRoleResult> | null;
export type RevokeState = ActionResult<RevokeRoleAssignmentResult> | null;

const PATH = "/command/assignments";

const invalid = (fieldErrors: Record<string, string[]>, correlationId: string) =>
  ({ ok: false, error: toActionFailure(new ValidationError("Check the form", { fieldErrors }), { correlationId }) }) as const;

/** Thin wrapper (CLAUDE.md): shape checks here, every rule and every permission check inside the M01 command. */
export async function assignRoleAction(_prev: AssignState, formData: FormData): Promise<AssignState> {
  const user = await requireUser();
  const correlationId = randomUUID();
  const parsed = parseAssignForm(formData);
  if (!parsed.ok) return invalid(parsed.fieldErrors, correlationId);
  const v = parsed.value;

  const deps = getCommandDeps();
  const ctx = requestContextFor(user, null, correlationId);
  const result = await toActionResult(
    async () => {
      let scope: { type: "PROVINCE" } | { type: "HOSPITAL"; hospitalId: string } = { type: "PROVINCE" };
      if (v.scopeType === "HOSPITAL") {
        // The slug is looked up only for someone who manages assignments province-wide, so this form cannot be used to
        // probe which hospitals exist. assignRole then authorizes again at the hospital itself.
        await deps.authorizer.require(ctx, "role.assignment.manage", { type: "PROVINCE" });
        const hospital = await deps.db.transaction((tx) => getHospitalBySlug(tx, v.hospitalSlug!));
        if (!hospital || hospital.status === "RETIRED") throw new ValidationError("Hospital not found", { field: "hospitalSlug" });
        scope = { type: "HOSPITAL", hospitalId: hospital.hospitalId };
      }
      return assignRole(deps, ctx, { userId: v.userId, roleCode: v.roleCode, scope, validFrom: v.validFrom, validTo: v.validTo, reasonCode: v.reasonCode });
    },
    { correlationId },
  );
  if (result.ok) revalidatePath(PATH);
  return result;
}

export async function revokeAssignmentAction(_prev: RevokeState, formData: FormData): Promise<RevokeState> {
  const user = await requireUser();
  const correlationId = randomUUID();
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  if (!isUuidLike(assignmentId)) return invalid({ assignmentId: ["This assignment could not be identified. Refresh the page."] }, correlationId);
  const reason = String(formData.get("reasonCode") ?? "").trim();

  const result = await toActionResult(
    () => revokeRoleAssignment(getCommandDeps(), requestContextFor(user, null, correlationId), { assignmentId, reasonCode: reason || null }),
    { correlationId },
  );
  if (result.ok) revalidatePath(PATH);
  return result;
}
