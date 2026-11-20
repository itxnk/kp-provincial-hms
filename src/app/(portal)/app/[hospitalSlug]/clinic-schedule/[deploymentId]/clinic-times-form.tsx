"use client";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";
import type { ClinicTimesOutcome } from "../actions";
import { dayOnly } from "../../../../_ui/kit";

type Action = (prev: ActionResult<ClinicTimesOutcome> | null, fd: FormData) => Promise<ActionResult<ClinicTimesOutcome> | null>;

/**
 * The clinic-times form. When a change would leave booked appointments outside the new times, the server saves nothing and returns the list; this shows it and
 * offers "Save anyway". The server checks the confirmation against the exact set of appointments, so a stale or edited form cannot confirm something it never showed.
 * It submits with onSubmit (not the form `action` prop) so React does not reset the typed times while the warning is on screen.
 */
export function ClinicTimesForm({ action, children }: { action: Action; children: ReactNode }) {
  const [state, run, pending] = useActionState<ActionResult<ClinicTimesOutcome> | null, FormData>(action, null);
  const [stale, setStale] = useState(false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setStale(false);
    startTransition(() => run(data));
  };
  const fields = state && !state.ok ? Object.entries(state.error.fieldErrors ?? {}) : [];
  const warning = state?.ok && state.data.status === "needs_confirmation" && !stale ? state.data : null;
  const saved = state?.ok && state.data.status === "saved" ? state.data : null;
  return (
    <form onSubmit={submit} onChange={() => setStale(true)} className="stack-form wide" noValidate>
      {state && !state.ok && (
        <div className="form-error" role="alert">
          {state.error.message}
          {fields.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{fields.map(([f, m]) => <li key={f}><strong>{f}:</strong> {m[0]}</li>)}</ul>}
          <span className="ref">Reference {state.error.correlationId.slice(0, 8)}</span>
        </div>
      )}
      {saved && (
        <p className="notice-ok" role="status">
          Saved. Patients can now book these times.
          {saved.flagged > 0 && ` ${saved.flagged} booked appointment${saved.flagged === 1 ? " is" : "s are"} outside the new times and flagged on the doctor's My appointments screen.`}
        </p>
      )}
      {children}
      {warning && (
        <div className="notice-warn" role="alert">
          <strong>{warning.count} booked appointment{warning.count === 1 ? "" : "s"} fall{warning.count === 1 ? "s" : ""} outside the new times:</strong>
          <ul>
            {warning.shown.map((a, i) => <li key={i}>{dayOnly(a.day)}, {a.time}: {a.patient}</li>)}
            {warning.more > 0 && <li>and {warning.more} more</li>}
          </ul>
          <p style={{ margin: "0 0 10px" }}>Saving does not cancel anything and patients are not told automatically. These appointments stay booked and are flagged on the doctor&apos;s My appointments screen.</p>
          <button type="submit" name="confirmOutside" value={warning.digest} className="btn-danger" disabled={pending}>{pending ? "Saving…" : `Save anyway and flag ${warning.count}`}</button>
        </div>
      )}
      <div><button type="submit" className="btn-action" disabled={pending}>{pending ? "Saving…" : "Save clinic times"}</button></div>
    </form>
  );
}
