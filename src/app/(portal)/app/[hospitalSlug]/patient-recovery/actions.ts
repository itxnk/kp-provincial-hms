"use server";
import { randomUUID } from "node:crypto";
import { issueAssistedRecovery, loadPatientAuthPolicy, isAssistedRecoveryReason } from "@/modules/identity-access";
import { loadPatientProtectionKeys } from "@/modules/patient-identity";
import { ValidationError } from "@/shared/errors";
import { toActionFailure, toActionResult, type ActionResult } from "@/lib/action-result";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { getRateLimiter } from "@/lib/staff-auth";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";

export type RecoveryIssued = { code: string; expiresAt: string };
export type RecoveryState = ActionResult<RecoveryIssued> | null;

/**
 * Thin wrapper (CLAUDE.md). The hospital comes from the route slug through the workspace guard, never from a form value the person can edit freely;
 * permission, eligibility, limits and audit are all in the M01 command. The code is shown once and is not kept anywhere on this side.
 */
export async function issueRecoveryAction(_prev: RecoveryState, formData: FormData): Promise<RecoveryState> {
  const user = await requireUser();
  const correlationId = randomUUID();
  const slug = String(formData.get("hospitalSlug") ?? "");
  const hospital = await requireHospitalWorkspace(slug);
  const reasonCode = String(formData.get("reasonCode") ?? "");
  const fieldErrors: Record<string, string[]> = {};
  if (!isAssistedRecoveryReason(reasonCode)) fieldErrors.reasonCode = ["Choose a reason."];
  if (formData.get("identityChecked") !== "yes") fieldErrors.identityChecked = ["Confirm that you checked the original identity document."];
  if (Object.keys(fieldErrors).length) return { ok: false, error: toActionFailure(new ValidationError("Check the form", { fieldErrors }), { correlationId }) };

  const deps = getCommandDeps();
  const result = await toActionResult(
    async () => {
      const r = await issueAssistedRecovery(
        { ...deps, keys: loadPatientProtectionKeys(), policy: loadPatientAuthPolicy(), limiter: getRateLimiter() },
        requestContextFor(user, hospital.hospitalId, correlationId),
        { cnic: formData.get("cnic"), reasonCode, identityChecked: true },
      );
      if (!r.ok) {
        // NOT_ELIGIBLE is told to the (authorized, in-person) staff member in plain words; it names no one.
        throw new ValidationError("No active portal account", {
          fieldErrors: { cnic: [r.code === "RATE_LIMITED" ? "Too many codes issued. Try again later." : "This CNIC has no active patient portal account with a password. A patient without an account uses \"Claim your account\"."] },
        });
      }
      return { code: r.code, expiresAt: r.expiresAt.toISOString() };
    },
    { correlationId },
  );
  return result;
}
