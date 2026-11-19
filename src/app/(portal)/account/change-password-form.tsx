"use client";
import { useActionState } from "react";
import { PasswordInput } from "@/app/_components/password-input";
import { changeMyPasswordAction, type ChangeMyPasswordState } from "./actions";

const initial: ChangeMyPasswordState = { error: null, fieldErrors: {}, done: false };

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changeMyPasswordAction, initial);
  const err = (f: string) => state.fieldErrors[f];
  const bad = (f: string) => (err(f) ? true : undefined);
  return (
    <form action={action} className="form" noValidate key={state.done ? "done" : "form"}>
      {state.done && <p className="form-ok" role="status">Your password was changed. Other devices were signed out.</p>}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="field tight">
        <label htmlFor="currentPassword">Current password</label>
        <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" aria-invalid={bad("currentPassword")} aria-describedby={err("currentPassword") ? "currentPassword-err" : undefined} />
      </div>
      {err("currentPassword") && <p id="currentPassword-err" className="field-error">{err("currentPassword")}</p>}
      <div className="field tight">
        <label htmlFor="newPassword">New password</label>
        <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" aria-invalid={bad("newPassword")} aria-describedby={err("newPassword") ? "newPassword-err" : undefined} />
      </div>
      {err("newPassword") && <p id="newPassword-err" className="field-error">{err("newPassword")}</p>}
      <div className="field tight">
        <label htmlFor="confirmPassword">Confirm new password</label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={bad("confirmPassword")} aria-describedby={err("confirmPassword") ? "confirmPassword-err" : undefined} />
      </div>
      {err("confirmPassword") && <p id="confirmPassword-err" className="field-error">{err("confirmPassword")}</p>}
      <button type="submit" className="btn-action" disabled={pending}>{pending ? "Saving…" : "Change password"}</button>
    </form>
  );
}
