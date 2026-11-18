"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { Failure } from "@/lib/patient-portal-client";
import { cancelWindowOpen, fmtDateTime } from "@/lib/patient-portal-format";
import type { AppointmentView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../../_portal/shell";
import { useRemote } from "../../_portal/use-remote";
import { ErrorBox, Loading, PageHead, StatusBadge } from "../../_portal/ui";

export const AppointmentDetail = () => <PortalShell active="appointments" title="Appointment"><Detail /></PortalShell>;

function Detail() {
  const { call } = usePortal();
  const raw = useParams<{ id: string }>().id;
  const id = Array.isArray(raw) ? raw[0] ?? "" : raw ?? "";
  const { remote, reload, setData } = useRemote(() => call<AppointmentView>(`appointments/${encodeURIComponent(id)}`), id);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function cancel(form: FormData) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const reason = String(form.get("reason") ?? "").trim();
    const r = await call<AppointmentView>(`appointments/${encodeURIComponent(id)}/cancel`, { method: "PATCH", ...(reason ? { body: { reason } } : {}) });
    setBusy(false);
    if (r.kind === "ok") { setData(r.data); setAsking(false); setDone("Your appointment was cancelled."); return; }
    if (r.kind !== "unauthenticated") setFailure(r);
  }

  if (remote.state === "loading") return <Loading />;
  if (remote.result.kind !== "ok") return <><ErrorBox failure={remote.result} onRetry={reload} /><p><Link href="/patient/appointments" className="pt-link">Back to appointments</Link></p></>;
  const a = remote.result.data;
  const open = cancelWindowOpen(a.scheduledAt);
  return (
    <>
      <PageHead title={a.doctor?.fullName ?? "Doctor to be confirmed"} text={fmtDateTime(a.scheduledAt)} action={<StatusBadge status={a.status} />} />
      {done && <p className="pt-ok" role="status">{done}</p>}
      <section className="pd-panel">
        <dl className="pp-facts">
          <div><dt>Department</dt><dd>{a.department?.name ?? "—"}</dd></div>
          <div><dt>Hospital</dt><dd>{a.hospital?.name ?? "—"}</dd></div>
          <div><dt>Reason for visit</dt><dd>{a.reason ?? "—"}</dd></div>
          <div><dt>Booked on</dt><dd>{fmtDateTime(a.createdAt)}</dd></div>
          {a.status === "cancelled" && <div><dt>Cancelled on</dt><dd>{fmtDateTime(a.cancelledAt)}</dd></div>}
          {a.status === "cancelled" && <div><dt>Cancellation reason</dt><dd>{a.cancelReason ?? "—"}</dd></div>}
        </dl>
      </section>
      {a.status === "booked" && (
        <section className="pd-panel">
          <div className="pd-panel-head"><h3>Cancel this appointment</h3></div>
          {!open && <p className="pp-note">Appointments can only be cancelled at least 24 hours before they start. Please contact the hospital.</p>}
          {failure && <ErrorBox failure={failure} />}
          {open && !asking && <button type="button" className="pp-btn pp-btn-danger" onClick={() => setAsking(true)}>Cancel appointment</button>}
          {open && asking && (
            <form className="pp-form" onSubmit={(e) => { e.preventDefault(); void cancel(new FormData(e.currentTarget)); }}>
              <label htmlFor="reason">Reason (optional)</label>
              <textarea id="reason" name="reason" maxLength={500} rows={3} />
              <div className="pp-actions">
                <button type="submit" className="pp-btn pp-btn-danger" disabled={busy}>{busy ? "Cancelling…" : "Yes, cancel it"}</button>
                <button type="button" className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => setAsking(false)}>Keep appointment</button>
              </div>
            </form>
          )}
        </section>
      )}
      <p><Link href="/patient/appointments" className="pt-link">Back to appointments</Link></p>
    </>
  );
}
