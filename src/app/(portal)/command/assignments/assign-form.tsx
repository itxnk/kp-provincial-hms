"use client";
import { useActionState, useState } from "react";
import { assignRoleAction, type AssignState } from "./actions";

export function AssignForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<AssignState, FormData>(assignRoleAction, null);
  const [scope, setScope] = useState<"PROVINCE" | "HOSPITAL">("PROVINCE");
  const errors = state && !state.ok ? (state.error.fieldErrors ?? {}) : {};
  const err = (f: string) => errors[f]?.[0];
  const describe = (f: string) => (err(f) ? `${f}-err` : undefined);

  return (
    <form action={action} className="stack-form" noValidate>
      <input type="hidden" name="userId" value={userId} />

      {state && !state.ok && (
        <p className="form-error" role="alert">
          {state.error.message} <span className="ref">Reference {state.error.correlationId.slice(0, 8)}</span>
        </p>
      )}
      {state?.ok && (
        <p className="notice-ok" role="status">
          {state.data.created
            ? "Role assigned. This person's signed-in sessions have ended, so they must sign in again."
            : "This assignment already exists. Nothing was changed."}
        </p>
      )}

      <div className="f-row">
        <label htmlFor="roleCode">Role code</label>
        <input id="roleCode" name="roleCode" type="text" autoComplete="off" spellCheck={false} required aria-invalid={!!err("roleCode")} aria-describedby={describe("roleCode")} />
        <p className="f-hint">The exact code from the roles catalogue, for example HOSPITAL_ADMIN.</p>
        {err("roleCode") && <p id="roleCode-err" className="f-error">{err("roleCode")}</p>}
      </div>

      <fieldset className="f-row f-fieldset">
        <legend className="f-legend">Where it applies</legend>
        <label className="f-choice">
          <input type="radio" name="scopeType" value="PROVINCE" checked={scope === "PROVINCE"} onChange={() => setScope("PROVINCE")} /> Whole province
        </label>
        <label className="f-choice">
          <input type="radio" name="scopeType" value="HOSPITAL" checked={scope === "HOSPITAL"} onChange={() => setScope("HOSPITAL")} /> One hospital
        </label>
        {err("scopeType") && <p className="f-error">{err("scopeType")}</p>}
        {err("scope") && <p className="f-error">{err("scope")}</p>}
      </fieldset>

      {scope === "HOSPITAL" && (
        <div className="f-row">
          <label htmlFor="hospitalSlug">Hospital short name (slug)</label>
          <input id="hospitalSlug" name="hospitalSlug" type="text" autoComplete="off" spellCheck={false} required aria-invalid={!!err("hospitalSlug")} aria-describedby={describe("hospitalSlug")} />
          {err("hospitalSlug") && <p id="hospitalSlug-err" className="f-error">{err("hospitalSlug")}</p>}
        </div>
      )}

      <div className="f-two">
        <div className="f-row">
          <label htmlFor="validFrom">First day (optional)</label>
          <input id="validFrom" name="validFrom" type="date" aria-invalid={!!err("validFrom")} aria-describedby={describe("validFrom")} />
          <p className="f-hint">Empty means today.</p>
          {err("validFrom") && <p id="validFrom-err" className="f-error">{err("validFrom")}</p>}
        </div>
        <div className="f-row">
          <label htmlFor="validTo">Last day (optional)</label>
          <input id="validTo" name="validTo" type="date" aria-invalid={!!err("validTo")} aria-describedby={describe("validTo")} />
          <p className="f-hint">Included. Empty means no end. Pakistan time.</p>
          {err("validTo") && <p id="validTo-err" className="f-error">{err("validTo")}</p>}
        </div>
      </div>

      <div className="f-row">
        <label htmlFor="reasonCode">Reason code (optional)</label>
        <input id="reasonCode" name="reasonCode" type="text" autoComplete="off" spellCheck={false} aria-invalid={!!err("reasonCode")} aria-describedby={describe("reasonCode")} />
        <p className="f-hint">2 to 40 letters, digits, dots, hyphens or underscores. Recorded in the audit trail.</p>
        {err("reasonCode") && <p id="reasonCode-err" className="f-error">{err("reasonCode")}</p>}
      </div>

      <p className="f-note">Assigning a role ends every signed-in session of this person right away.</p>
      <div>
        <button type="submit" className="btn-action" disabled={pending}>
          {pending ? "Assigning…" : "Assign role"}
        </button>
      </div>
    </form>
  );
}
