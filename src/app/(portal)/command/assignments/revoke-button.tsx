"use client";
import { useActionState, useState } from "react";
import { revokeAssignmentAction, type RevokeState } from "./actions";

export function RevokeButton({ assignmentId, roleName }: { assignmentId: string; roleName: string }) {
  const [state, action, pending] = useActionState<RevokeState, FormData>(revokeAssignmentAction, null);
  const [confirming, setConfirming] = useState(false);
  const errors = state && !state.ok ? (state.error.fieldErrors ?? {}) : {};

  if (state?.ok) {
    return (
      <p className="notice-ok notice-inline" role="status">
        {state.data.revoked ? "Revoked. Their sessions have ended." : "Already ended. Nothing changed."}
      </p>
    );
  }
  if (!confirming) {
    return (
      <button type="button" className="btn-link-danger" onClick={() => setConfirming(true)}>
        Revoke<span className="sr-only"> {roleName}</span>
      </button>
    );
  }
  return (
    <form action={action} className="confirm-box" noValidate>
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <p className="confirm-text" role="alert">
        Revoke <strong>{roleName}</strong>? This person's signed-in sessions end now and they will have to sign in again.
      </p>
      {state && !state.ok && <p className="f-error">{state.error.message}</p>}
      <label className="f-label-sm" htmlFor={`reason-${assignmentId}`}>Reason code (optional)</label>
      <input id={`reason-${assignmentId}`} name="reasonCode" type="text" autoComplete="off" spellCheck={false} aria-invalid={!!errors.reasonCode} />
      {errors.reasonCode && <p className="f-error">{errors.reasonCode[0]}</p>}
      <div className="confirm-actions">
        <button type="submit" className="btn-danger" disabled={pending}>
          {pending ? "Revoking…" : "Yes, revoke"}
        </button>
        <button type="button" className="btn-link" onClick={() => setConfirming(false)} disabled={pending}>
          Cancel
        </button>
      </div>
    </form>
  );
}
