"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";

type Action = (prev: ActionResult<unknown> | null, fd: FormData) => Promise<ActionResult<unknown> | null>;

/**
 * One form for every simple staff command. The server action does all validation and authorization; this only shows the result
 * (a form-level message, the per-field messages as a list, and a reference code) and clears the form after a success.
 */
export function ActionForm({
  action, submitLabel, pendingLabel, okMessage, resetOnSuccess = false, tone = "primary", children,
}: {
  action: Action; submitLabel: string; pendingLabel: string; okMessage: string; resetOnSuccess?: boolean; tone?: "primary" | "danger"; children: ReactNode;
}) {
  const [state, run, pending] = useActionState<ActionResult<unknown> | null, FormData>(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  const fields = state && !state.ok ? Object.entries(state.error.fieldErrors ?? {}) : [];
  return (
    <form ref={ref} action={run} className="stack-form wide" noValidate>
      {state && !state.ok && (
        <div className="form-error" role="alert">
          {state.error.message}
          {fields.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{fields.map(([f, m]) => <li key={f}><strong>{f}:</strong> {m[0]}</li>)}</ul>}
          <span className="ref">Reference {state.error.correlationId.slice(0, 8)}</span>
        </div>
      )}
      {state?.ok && <p className="notice-ok" role="status">{okMessage}</p>}
      {children}
      <div><button type="submit" className={tone === "danger" ? "btn-danger" : "btn-action"} disabled={pending}>{pending ? pendingLabel : submitLabel}</button></div>
    </form>
  );
}
