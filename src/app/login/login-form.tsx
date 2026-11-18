"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { PasswordInput } from "@/app/_components/password-input";
import { FIRST_SIGN_IN_PROMPT } from "@/lib/staff-forms";
import { changePasswordAction, loginAction, type ChangePasswordState, type LoginState } from "./actions";

const initial: LoginState = { step: "signin", error: null, cnic: "" };

export function LoginForm({ notice, noticeTone, minLength }: { notice?: string; noticeTone?: "ok"; minLength: number | null }) {
  const [state, action, pending] = useActionState(loginAction, initial);
  // What was typed in the password box stays in this browser tab only, to be sent with the second step. It is never returned by the server.
  const typed = useRef("");
  const [backed, setBacked] = useState(false);

  if (state.step === "change" && !backed) {
    return <ChangeStep cnic={state.cnic} temporaryPassword={typed.current} minLength={minLength} onBack={() => setBacked(true)} />;
  }

  return (
    <form
      action={action}
      className="form"
      noValidate
      onSubmit={(e) => {
        typed.current = String(new FormData(e.currentTarget).get("password") ?? "");
        setBacked(false);
      }}
    >
      {notice && !state.error && (
        <p className={noticeTone === "ok" ? "form-ok" : "form-error"} role="status">
          {notice}
        </p>
      )}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="field">
        <label htmlFor="cnic">CNIC</label>
        <input id="cnic" name="cnic" type="text" inputMode="numeric" autoComplete="username" placeholder="13 digits, e.g. 17301-1234567-1" defaultValue={state.cnic} required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </div>
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Logging in…" : "Login"}
      </button>
      <p className="alt">
        <Link href="/forgot-password" className="link">
          Forgot your password?
        </Link>
      </p>
      <p className="alt">Accounts are created by your hospital administrator. A new account signs in with the temporary password it was given. Need help? Contact them.</p>
    </form>
  );
}

function ChangeStep({ cnic, temporaryPassword, minLength, onBack }: { cnic: string; temporaryPassword: string; minLength: number | null; onBack: () => void }) {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePasswordAction, { error: null, fieldErrors: {} });
  const err = (f: string) => state.fieldErrors[f]?.[0];
  const bad = (f: string) => (err(f) ? true : undefined);
  const describe = (f: string, hint?: string) => (err(f) ? `${f}-err` : hint);

  return (
    <form action={action} className="form" noValidate>
      <p className="form-ok" role="status">
        {FIRST_SIGN_IN_PROMPT}
      </p>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
          {state.reference && <span className="ref"> Reference {state.reference}</span>}
        </p>
      )}
      {/* The person typed these a moment ago; they are sent back so the command can check the temporary password again. */}
      <input type="hidden" name="cnic" value={cnic} />
      <input type="hidden" name="temporaryPassword" value={temporaryPassword} />

      <div className="field tight">
        <label htmlFor="newPassword">New password</label>
        <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" aria-invalid={bad("newPassword")} aria-describedby={describe("newPassword", "newPassword-hint")} />
      </div>
      {err("newPassword") ? (
        <p id="newPassword-err" className="field-error">{err("newPassword")}</p>
      ) : (
        <p id="newPassword-hint" className="field-hint">{minLength !== null ? `At least ${minLength} characters.` : "Choose a long password that you do not use elsewhere."}</p>
      )}

      <div className="field tight">
        <label htmlFor="confirmPassword">Confirm password</label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={bad("confirmPassword")} aria-describedby={describe("confirmPassword")} />
      </div>
      {err("confirmPassword") ? <p id="confirmPassword-err" className="field-error">{err("confirmPassword")}</p> : <div style={{ height: 18 }} />}

      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Saving…" : "Set password"}
      </button>
      <p className="alt">
        <button type="button" className="link" onClick={onBack}>
          Back to sign in
        </button>
      </p>
    </form>
  );
}
