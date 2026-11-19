"use client";
import { useState } from "react";
import { fmtDate, titleCase } from "@/lib/patient-portal-format";
import type { PrescriptionView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../_portal/shell";
import { useRemote } from "../_portal/use-remote";
import { Empty, ErrorBox, Loading, PageHead, Pager, StatusBadge } from "../_portal/ui";

export const PrescriptionsView = () => <PortalShell active="prescriptions" title="Prescriptions"><List /></PortalShell>;

function List() {
  const { call } = usePortal();
  const [page, setPage] = useState(1);
  const { remote, reload } = useRemote(() => call<PrescriptionView[]>("prescriptions", { query: { page, limit: 10 } }), String(page));
  return (
    <>
      <PageHead title="Your prescriptions" text="Medicines your doctors have prescribed and your hospital has released to you." />
      {remote.state === "loading" && <Loading />}
      {remote.state === "done" && remote.result.kind !== "ok" && <ErrorBox failure={remote.result} onRetry={reload} />}
      {remote.state === "done" && remote.result.kind === "ok" && (
        remote.result.data.length === 0 ? (
          <Empty title="No prescriptions yet" text="Prescriptions appear here once your hospital releases them to you." />
        ) : (
          <>
            <ul className="pp-list">
              {remote.result.data.map((p) => (
                <li key={p.id} className="pp-card pp-card-col">
                  <div className="pp-card-head">
                    <div className="pp-row-main">
                      <p className="pp-row-title">Issued {fmtDate(p.issuedAt)}</p>
                      <p className="pp-row-sub">{p.doctor?.fullName ?? "Doctor not listed"} · {p.hospital?.name ?? "Hospital not listed"}</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                  <div className="pp-table-wrap">
                    <table className="pp-table">
                      <thead><tr><th>Medicine</th><th>Dose</th><th>How often</th><th>Days</th><th>Qty</th></tr></thead>
                      <tbody>
                        {p.medicines.map((m, i) => (
                          <tr key={`${p.id}-${i}`}>
                            <td><strong>{m.name}</strong><small>{[m.strength, m.dosageForm].filter(Boolean).join(" · ")}</small></td>
                            <td>{m.dose}<small>{titleCase(m.route)}</small></td>
                            <td>{titleCase(m.frequency)}</td>
                            <td>{m.durationDays ?? "—"}</td>
                            <td>{m.quantity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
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
