"use client";
import { useActionState } from "react";
import { deploymentStatusAction, type State } from "./actions";

const LABEL: Record<string, string> = { ACTIVE: "Return to active", ON_LEAVE: "Mark on leave", SUSPENDED: "Suspend", ENDED: "End posting" };

export function StatusMenu({ hospital, id, current }: { hospital: string; id: string; current: string }) {
  const [state, run, pending] = useActionState<State, FormData>(deploymentStatusAction, null);
  if (current === "ENDED") return null;
  const options = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "ENDED"].filter((s) => s !== current);
  return (
    <form action={run} style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <input type="hidden" name="hospital" value={hospital} /><input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`st-${id}`}>Change status</label>
      <select id={`st-${id}`} name="status" className="sx-pill" style={{ height: 36 }} defaultValue={options[0]}>{options.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select>
      <button type="submit" className="btn-secondary btn-sm" disabled={pending}>{pending ? "…" : "Apply"}</button>
      {state && !state.ok && <span className="f-error" role="alert">{state.error.message}</span>}
    </form>
  );
}
