"use client";
import { useState } from "react";
import type { PortalResult } from "@/lib/patient-portal-client";
import { fmtDate, fmtDateTime, titleCase } from "@/lib/patient-portal-format";
import type { RecordDetail, RecordView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../_portal/shell";
import { useRemote } from "../_portal/use-remote";
import { Badge, Empty, ErrorBox, Loading, PageHead, Pager } from "../_portal/ui";

export const RecordsView = () => <PortalShell active="records" title="Medical records"><List /></PortalShell>;

function List() {
  const { call } = usePortal();
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ state: "loading" } | { state: "done"; result: PortalResult<RecordDetail> } | null>(null);
  const { remote, reload } = useRemote(() => call<RecordView[]>("records", { query: { page, limit: 10 } }), String(page));

  // The signed link is made fresh on every request and is valid for 15 minutes: it is held in memory only, never stored.
  async function view(id: string) {
    setOpenId(id);
    setDetail({ state: "loading" });
    const r = await call<RecordDetail>(`records/${encodeURIComponent(id)}`);
    setDetail({ state: "done", result: r });
  }

  return (
    <>
      <PageHead title="Your records" text="Reports and documents your hospital has released to you." />
      {remote.state === "loading" && <Loading />}
      {remote.state === "done" && remote.result.kind !== "ok" && <ErrorBox failure={remote.result} onRetry={reload} />}
      {remote.state === "done" && remote.result.kind === "ok" && (
        remote.result.data.length === 0 ? (
          <Empty title="No records yet" text="Records appear here once your hospital releases them to you." />
        ) : (
          <>
            <ul className="pp-list">
              {remote.result.data.map((r) => (
                <li key={r.id} className="pp-card">
                  <div className="pp-row-main">
                    <p className="pp-row-title">{titleCase(r.type)}</p>
                    <p className="pp-row-sub">{fmtDate(r.recordDate)} · {r.hospital?.name ?? "Hospital not listed"}{r.doctor ? ` · ${r.doctor.fullName}` : ""}</p>
                  </div>
                  <Badge tone="muted">{r.contentType.split("/")[1]?.toUpperCase() ?? "FILE"}</Badge>
                  <button type="button" className="pp-btn pp-btn-ghost" onClick={() => (openId === r.id ? setOpenId(null) : void view(r.id))} aria-expanded={openId === r.id}>{openId === r.id ? "Hide" : "View"}</button>
                  {openId === r.id && (
                    <div className="pp-detail">
                      {(!detail || detail.state === "loading") && <Loading label="Preparing your file…" />}
                      {detail?.state === "done" && detail.result.kind !== "ok" && <ErrorBox failure={detail.result} onRetry={() => void view(r.id)} />}
                      {detail?.state === "done" && detail.result.kind === "ok" && (
                        <>
                          <p>Recorded {fmtDateTime(detail.result.data.recordDate)}. This link works for 15 minutes (until {fmtDateTime(detail.result.data.file.expiresAt)}).</p>
                          <div className="pp-actions">
                            <a className="pp-btn" href={detail.result.data.file.url} target="_blank" rel="noopener noreferrer">Open file</a>
                            <button type="button" className="pp-btn pp-btn-ghost" onClick={() => void view(r.id)}>Get a new link</button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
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
