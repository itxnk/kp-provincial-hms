"use client";
import { useState } from "react";
import type { Failure } from "@/lib/patient-portal-client";
import { fmtDateTime, titleCase } from "@/lib/patient-portal-format";
import type { NotificationView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../_portal/shell";
import { useRemote } from "../_portal/use-remote";
import { Empty, ErrorBox, FilterTabs, Loading, PageHead, Pager } from "../_portal/ui";

const FILTERS = [{ value: "", label: "All" }, { value: "false", label: "Unread" }] as const;
type Filter = (typeof FILTERS)[number]["value"];

export const NotificationsView = () => <PortalShell active="notifications" title="Notifications"><List /></PortalShell>;

function List() {
  const { call, unread, setUnread } = usePortal();
  const [filter, setFilter] = useState<Filter>("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { remote, reload, setData } = useRemote(() => call<NotificationView[]>("notifications", { query: { is_read: filter, page, limit: 10 } }), `${filter}|${page}`);

  async function markOne(n: NotificationView, items: NotificationView[]) {
    if (busy || n.isRead) return;
    setBusy(true);
    setFailure(null);
    const r = await call<NotificationView>(`notifications/${encodeURIComponent(n.id)}/read`, { method: "PATCH" });
    setBusy(false);
    if (r.kind === "ok") {
      setData(items.map((x) => (x.id === n.id ? { ...x, isRead: true, readAt: r.data.readAt } : x)));
      if (unread !== null) setUnread(Math.max(0, unread - 1));
    } else if (r.kind !== "unauthenticated") setFailure(r);
  }
  async function markAll() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const r = await call<{ updated?: number }>("notifications/read-all", { method: "PATCH" });
    setBusy(false);
    if (r.kind === "ok") { setUnread(0); reload(); } else if (r.kind !== "unauthenticated") setFailure(r);
  }

  const items = remote.state === "done" && remote.result.kind === "ok" ? remote.result.data : [];
  return (
    <>
      <PageHead title="Your notifications" text="Messages from your hospital about your visits and records."
        action={<button type="button" className="pp-btn pp-btn-ghost" disabled={busy || !unread} onClick={() => void markAll()}>Mark all as read</button>} />
      <FilterTabs label="Filter notifications" value={filter} options={FILTERS} onChange={(v) => { setFilter(v); setPage(1); }} />
      {failure && <ErrorBox failure={failure} />}
      {remote.state === "loading" && <Loading />}
      {remote.state === "done" && remote.result.kind !== "ok" && <ErrorBox failure={remote.result} onRetry={reload} />}
      {remote.state === "done" && remote.result.kind === "ok" && (
        items.length === 0 ? (
          <Empty title={filter ? "Nothing unread" : "No notifications yet"} text="New messages from your hospital will appear here." />
        ) : (
          <>
            <ul className="pp-list">
              {items.map((n) => (
                <li key={n.id} className={`pp-card pp-note-row${n.isRead ? "" : " is-unread"}`}>
                  <span className="pd-alert-dot pp-dot" aria-hidden="true" />
                  <div className="pp-row-main">
                    <p className="pp-row-title">{n.title ?? titleCase(n.templateCode)}</p>
                    {n.body && <p className="pp-row-sub">{n.body}</p>}
                    <p className="pp-row-sub">{fmtDateTime(n.createdAt)}</p>
                  </div>
                  {!n.isRead && <button type="button" className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => void markOne(n, items)}>Mark as read</button>}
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
