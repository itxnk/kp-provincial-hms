import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getWorkspaces } from "@/lib/workspaces";
import { hospitalStatusLabel } from "../shell/workspace";

export const metadata: Metadata = { title: "Home | KP Provincial HMS" };

const TZ = "Asia/Karachi";
const tone = (s: string) => (s === "ACTIVE" ? "ok" : s === "SUSPENDED" || s === "RETIRED" ? "off" : "wait");
const Building = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 17V4h8v13M12 9h4v8M2.5 17h15M7 7.5h2M7 10.5h2M7 13.5h2" />
  </svg>
);

export default async function HomePage() {
  const user = await requireUser();
  const { hospitals, command } = await getWorkspaces();
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now)) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(now);
  const endsAt = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: TZ }).format(user.expiresAt);
  const roles = new Set([...(command?.roleNames ?? []), ...hospitals.flatMap((h) => h.roleNames)]);
  const count = hospitals.length + (command ? 1 : 0);

  return (
    <>
      <h1 className="page-title">{greeting}, {user.fullName.split(" ")[0]}</h1>
      <p className="page-lead">{today}</p>

      <div className="stat-row">
        <div className="stat"><p className="stat-label">Workspaces</p><p className="stat-value">{count}</p></div>
        <div className="stat"><p className="stat-label">Roles held</p><p className="stat-value">{roles.size}</p></div>
        <div className="stat"><p className="stat-label">Session ends</p><p className="stat-value">{endsAt}</p></div>
      </div>

      <h2 className="section-title" id="ws-title">Your workspaces</h2>
      {count > 0 ? (
        <ul className="ws-grid" aria-labelledby="ws-title">
          {command && (
            <li>
              <Link href="/command" className="ws-card">
                <div className="ws-card-top"><span className="ws-card-icon"><Building /></span><span className="status status-ok">Province-wide</span></div>
                <div><p className="ws-card-name">Command centre</p><p className="ws-card-meta">{command.roleNames.join(", ")}</p></div>
              </Link>
            </li>
          )}
          {hospitals.map((h) => (
            <li key={h.hospitalId}>
              <Link href={`/app/${h.slug}`} className="ws-card">
                <div className="ws-card-top"><span className="ws-card-icon"><Building /></span><span className={`status status-${tone(h.status)}`}>{hospitalStatusLabel(h.status)}</span></div>
                <div><p className="ws-card-name">{h.name}</p><p className="ws-card-meta">{h.roleNames.join(", ")}</p></div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">You don't have a workspace yet. Ask your hospital administrator to assign you a role.</p>
      )}
    </>
  );
}
