"use client";
import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "./actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { error: null, notice: null, fieldErrors: {} });
  const err = state.fieldErrors.cnic?.[0];
  return (
    <form action={action} className="form" noValidate>
      <p className="alt">Enter your CNIC. If an account matches, we send a code to the email address on file.</p>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
          {state.reference && <span className="ref"> Reference {state.reference}</span>}
        </p>
      )}
      <div className="field tight">
        <label htmlFor="cnic">CNIC</label>
        <input id="cnic" name="cnic" type="text" inputMode="numeric" autoComplete="username" placeholder="13 digits, e.g. 17301-1234567-1" required aria-invalid={err ? true : undefined} aria-describedby={err ? "cnic-err" : undefined} />
      </div>
      {err ? <p id="cnic-err" className="field-error">{err}</p> : <div style={{ height: 18 }} />}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Sending…" : "Send code"}
      </button>
      <p className="alt">
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
