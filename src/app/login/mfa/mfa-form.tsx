"use client";
import { useActionState } from "react";
import { verifyMfaAction, type MfaState } from "./actions";

export function MfaForm() {
  const [state, action, pending] = useActionState<MfaState, FormData>(verifyMfaAction, { error: null });
  return (
    <form action={action} className="form" noValidate>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="field">
        <label htmlFor="code">Code</label>
        <input id="code" name="code" type="text" inputMode="text" autoComplete="one-time-code" autoFocus required placeholder="123 456" aria-describedby="code-hint" />
      </div>
      <p id="code-hint" className="field-hint">Lost your phone? Enter one of your backup codes instead. Each backup code works once. Then ask your administrator for a reset.</p>
      <button type="submit" className="btn" disabled={pending}>{pending ? "Checking…" : "Verify"}</button>
    </form>
  );
}
