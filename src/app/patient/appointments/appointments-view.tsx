"use client";
import Link from "next/link";
import { useState } from "react";
import { fmtDate, fmtTime } from "@/lib/patient-portal-format";
import type { AppointmentView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../_portal/shell";
import { useRemote } from "../_portal/use-remote";
import { Empty, ErrorBox, FilterTabs, Loading, PageHead, Pager, StatusBadge } from "../_portal/ui";

const FILTERS = [{ value: "", label: "All" }, { value: "booked", label: "Booked" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }] as const;
type Filter = (typeof FILTERS)[number]["value"];

export const AppointmentsView = () => <PortalShell active="appointments" title="Appointments"><List /></PortalShell>;

function List() {
  const { call } = usePortal();
  const [status, setStatus] = useState<Filter>("");
  const [page, setPage] = useState(1);
  const { remote, reload } = useRemote(() => call<AppointmentView[]>("appointments", { query: { status, page, limit: 10 } }), `${status}|${page}`);
  return (
    <>
      <PageHead title="Your appointments" text="Visits you have booked, finished or cancelled." action={<Link href="/patient/appointments/new" className="pp-btn">Book an appointment</Link>} />
      <FilterTabs label="Filter by status" value={status} options={FILTERS} onChange={(v) => { setStatus(v); setPage(1); }} />
      {remote.state === "loading" && <Loading />}
      {remote.state === "done" && remote.result.kind !== "ok" && <ErrorBox failure={remote.result} onRetry={reload} />}
      {remote.state === "done" && remote.result.kind === "ok" && (
        remote.result.data.length === 0 ? (
          <Empty title={status ? "No appointments with this status" : "No appointments yet"} text="When you book a visit it will appear here." />
        ) : (
          <>
            <ul className="pp-list">
              {remote.result.data.map((a) => (
                <li key={a.id}>
                  <Link href={`/patient/appointments/${encodeURIComponent(a.id)}`} className="pp-row">
                    <div className="pd-visit-date"><strong>{new Date(a.scheduledAt).getDate()}</strong><span>{new Date(a.scheduledAt).toLocaleDateString("en-GB", { month: "short" })}</span></div>
                    <div className="pp-row-main">
                      <p className="pp-row-title">{a.doctor?.fullName ?? "Doctor to be confirmed"}</p>
                      <p className="pp-row-sub">{fmtDate(a.scheduledAt)} · {fmtTime(a.scheduledAt)}</p>
                      <p className="pp-row-sub">{[a.department?.name, a.hospital?.name].filter(Boolean).join(" · ") || "Hospital details to follow"}</p>
                    </div>
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
            <Pager meta={remote.result.meta} onPage={setPage} />
          </>
        )
      )}
    </>
  );
}
