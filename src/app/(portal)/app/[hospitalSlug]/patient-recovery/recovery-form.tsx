"use client";
import { useActionState, useState } from "react";
import { formatPakistanDateTime } from "@/lib/staff-forms";
import { issueRecoveryAction, type RecoveryState } from "./actions";

const REASONS: Array<[string, string]> = [
  ["PHONE_LOST", "Phone lost or stolen"],
  ["PHONE_CHANGED", "Number changed"],
  ["PHONE_NOT_RECEIVING", "Phone not receiving codes"],
  ["OTHER", "Other"],
];

export function RecoveryForm({ hospitalSlug }: { hospitalSlug: string }) {
  // A new key remounts the form, which clears the code from the screen.
  const [round, setRound] = useState(0);
  return <Inner key={round} hospitalSlug={hospitalSlug} onAnother={() => setRound((r) => r + 1)} />;
}

function Inner({ hospitalSlug, onAnother }: { hospitalSlug: string; onAnother: () => void }) {
  const [state, action, pending] = useActionState<RecoveryState, FormData>(issueRecoveryAction, null);
  const errors = state && !state.ok ? (state.error.fieldErrors ?? {}) : {};
  const err = (f: string) => errors[f]?.[0];

  if (state?.ok) {
    return (
      <div className="stack-form">
        <p className="notice-ok" role="status"><strong>Code issued.</strong> It works once and expires at {formatPakistanDateTime(state.data.expiresAt)}.</p>
        <dl className="facts">
          <dt>Recovery code</dt>
          <dd><code className="temp-pw" data-testid="recovery-code">{state.data.code}</code></dd>
        </dl>
        <p className="f-note">Give this code to the patient in person. It is shown only now and is not stored. The patient opens <strong>Forgot your password &rarr; My phone is not available</strong> on the patient portal, enters their CNIC and this code, then chooses a new password. A new code replaces this one.</p>
        <div className="confirm-actions"><button type="button" className="btn-link" onClick={onAnother}>Issue for another patient</button></div>
      </div>
    );
  }
  return (
    <form action={action} className="stack-form" noValidate>
      <input type="hidden" name="hospitalSlug" value={hospitalSlug} />
      {state && !state.ok && !state.error.fieldErrors && <p className="form-error" role="alert">{state.error.message}<span className="ref">Reference {state.error.correlationId.slice(0, 8)}</span></p>}
      <div className="f-row">
        <label htmlFor="cnic">Patient CNIC</label>
        <input id="cnic" name="cnic" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="12345-1234567-1" required aria-invalid={!!err("cnic")} />
        {err("cnic") && <p className="f-error">{err("cnic")}</p>}
      </div>
      <div className="f-row">
        <label htmlFor="reasonCode">Reason</label>
        <select id="reasonCode" name="reasonCode" required defaultValue="" aria-invalid={!!err("reasonCode")}>
          <option value="" disabled>Choose a reason</option>
          {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {err("reasonCode") && <p className="f-error">{err("reasonCode")}</p>}
      </div>
      <div className="f-row">
        <label className="f-choice"><input type="checkbox" name="identityChecked" value="yes" /> I checked the patient&rsquo;s original identity document in person.</label>
        {err("identityChecked") && <p className="f-error">{err("identityChecked")}</p>}
      </div>
      <p className="f-note">This action is recorded with your name, the hospital, the reason and the time.</p>
      <div><button type="submit" className="btn-action" disabled={pending}>{pending ? "Issuing…" : "Issue recovery code"}</button></div>
    </form>
  );
}
