"use client";
import Link from "next/link";
import { useActionState } from "react";
import { PasswordInput } from "@/app/_components/password-input";
import { resetPasswordAction, type ResetState } from "./actions";

export function ResetForm({ notice, minLength }: { notice?: string; minLength: number | null }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPasswordAction, { error: null, fieldErrors: {} });
  const err = (f: string) => state.fieldErrors[f]?.[0];
  const bad = (f: string) => (err(f) ? true : undefined);
  const describe = (f: string) => (err(f) ? `${f}-err` : undefined);
  const row = (f: string) => (err(f) ? <p id={`${f}-err`} className="field-error">{err(f)}</p> : <div style={{ height: 18 }} />);
  return (
    <form action={action} className="form" noValidate>
      {notice && !state.error && (
        <p className="form-ok" role="status">
          {notice}
        </p>
      )}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
          {state.reference && <span className="ref"> Reference {state.reference}</span>}
        </p>
      )}
      <div className="field tight">
        <label htmlFor="cnic">CNIC</label>
        <input id="cnic" name="cnic" type="text" inputMode="numeric" autoComplete="username" required aria-invalid={bad("cnic")} aria-describedby={describe("cnic")} />
      </div>
      {row("cnic")}
      <div className="field tight">
        <label htmlFor="code">Code from your email</label>
        <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="8 digits" required aria-invalid={bad("code")} aria-describedby={describe("code")} />
      </div>
      {row("code")}
      <div className="field tight">
        <label htmlFor="newPassword">New password</label>
        <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" aria-invalid={bad("newPassword")} aria-describedby={describe("newPassword")} />
      </div>
      {err("newPassword") ? row("newPassword") : <p className="field-hint">{minLength !== null ? `At least ${minLength} characters.` : "Choose a long password that you do not use elsewhere."}</p>}
      <div className="field tight">
        <label htmlFor="confirmPassword">Confirm password</label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={bad("confirmPassword")} aria-describedby={describe("confirmPassword")} />
      </div>
      {row("confirmPassword")}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
      <p className="alt">
        <Link href="/forgot-password" className="link">
          Send a new code
        </Link>
        {" · "}
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
