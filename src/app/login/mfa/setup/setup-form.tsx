"use client";
import Link from "next/link";
import { useActionState } from "react";
import { confirmEnrolAction, type EnrolState } from "../actions";

export function SetupForm() {
  const [state, action, pending] = useActionState<EnrolState, FormData>(confirmEnrolAction, { error: null, backupCodes: null });

  if (state.backupCodes) {
    return (
      <div className="form">
        <p className="form-ok" role="status">Verification is on and you are signed in.</p>
        <p>
          <strong>Save these backup codes now.</strong> They are shown only once. Each works one time if you lose your phone. Keep them somewhere safe and private, not in
          this system and not on the same phone.
        </p>
        <ul style={{ fontFamily: "monospace", fontSize: 17, columns: 2, listStyle: "none", padding: 0, margin: "8px 0 16px", userSelect: "all" }}>
          {state.backupCodes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <Link href="/" className="btn" style={{ textAlign: "center" }}>I have saved them. Continue</Link>
      </div>
    );
  }
  return (
    <form action={action} className="form" noValidate>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="field">
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus required placeholder="123456" />
      </div>
      <button type="submit" className="btn" disabled={pending}>{pending ? "Checking…" : "Turn on verification"}</button>
    </form>
  );
}
