"use server";
import { randomUUID } from "node:crypto";
import { createArgon2Hasher, createStaffAccount, loadInvitePolicy, loadStaffIdentityKeys, type CreateStaffAccountResult } from "@/modules/identity-access";
import { ValidationError } from "@/shared/errors";
import { toActionFailure, toActionResult, type ActionResult } from "@/lib/action-result";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { parseCreateStaffForm } from "@/lib/staff-forms";

export type CreateStaffState = ActionResult<CreateStaffAccountResult> | null;

const hasher = createArgon2Hasher();

/**
 * Thin wrapper (CLAUDE.md): shape checks here; the permission check, the duplicate email and CNIC rules, the CNIC encryption, the
 * temporary password and the audit row all happen inside the M01 command (D-44). The scope is fixed to PROVINCE because this
 * screen lives in the command centre; hospital scope waits for D-40. The result carries the temporary password once; it goes to
 * the admin's screen and nowhere else (no log, no audit, no outbox).
 */
export async function createStaffAccountAction(_prev: CreateStaffState, formData: FormData): Promise<CreateStaffState> {
  const user = await requireUser();
  const correlationId = randomUUID();

  const parsed = parseCreateStaffForm(formData);
  if (!parsed.ok) return { ok: false, error: toActionFailure(new ValidationError("Check the form", { fieldErrors: parsed.fieldErrors }), { correlationId }) };

  return toActionResult(
    () =>
      createStaffAccount(
        { ...getCommandDeps(), hasher, identityKeys: loadStaffIdentityKeys(), policy: loadInvitePolicy() },
        requestContextFor(user, null, correlationId),
        { fullName: parsed.value.fullName, email: parsed.value.email, cnic: parsed.value.cnic, scope: { type: "PROVINCE" } },
      ),
    { correlationId },
  );
}
