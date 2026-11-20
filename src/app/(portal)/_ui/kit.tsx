import Link from "next/link";
import type { ReactNode } from "react";

const P: Record<string, string> = {
  building: "M4 17V4h8v13M12 9h4v8M2.5 17h15M7 7.5h2M7 10.5h2M7 13.5h2",
  users: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5S13 14 13 17M14 4.5a2.5 2.5 0 0 1 0 5M15 12c2 .5 3.5 2.2 3.5 5",
  userplus: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5S13 14 13 17M16 6v5M13.5 8.5h5",
  shield: "M10 2.5 16.5 5v4.5c0 4-2.7 6.7-6.5 8-3.8-1.3-6.5-4-6.5-8V5z",
  key: "M12.5 11a4.5 4.5 0 1 0-4.2-3L2.5 13.8V17H6v-1.8h1.8V13.5h1.7l.8-.8A4.5 4.5 0 0 0 12.5 11zM13 6.8h.01",
  badge: "M4 4h12v13H4zM7.5 8h5M7.5 11h5M7.5 14h3M8 2v3M12 2v3",
  lock: "M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9",
  activity: "M2 10h3.5l2-5 4 10 2-5H18",
  clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4.5l3 1.5",
  search: "M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM17 17l-3.5-3.5",
  arrow: "M7 4l6 6-6 6",
  plus: "M10 4v12M4 10h12",
  map: "M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10zM10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
};
export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.building} />
    </svg>
  );
}

export function PageHeader({ title, lead, crumbs, action }: { title: string; lead?: string; crumbs?: { label: string; href?: string }[]; action?: ReactNode }) {
  return (
    <>
      {crumbs && (
        <nav className="crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <span key={c.label}>{c.href ? <Link href={c.href}>{c.label}</Link> : c.label}{i < crumbs.length - 1 && " / "}</span>
          ))}
        </nav>
      )}
      <div className="page-head">
        <div>
          <h1 className="page-title">{title}</h1>
          {lead && <p className="page-lead">{lead}</p>}
        </div>
        {action}
      </div>
    </>
  );
}

export function Stat({ icon, label, value, note, tone, href }: { icon: string; label: string; value: ReactNode; note?: string; tone?: "amber" | "teal" | "violet" | "rose"; href?: string }) {
  const body = (
    <>
      <span className="sx-ico"><Icon name={icon} /></span>
      <div><p className="stat-label">{label}</p><p className="stat-value">{value}</p>{note && <p className="stat-note">{note}</p>}</div>
    </>
  );
  const cls = `sx-stat${tone ? ` tone-${tone}` : ""}`;
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="sx-empty"><strong>{title}</strong>{text && <span>{text}</span>}{action}</div>;
}

export const initials = (name: string): string => {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? (p[p.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
};

export const dateTime = (d: Date | string | null): string =>
  d ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(new Date(d)) : "Never";
export const dayOnly = (d: string | null): string =>
  d ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)) : "Open";

type Tone = "ok" | "wait" | "off" | "bad" | "info";
export const statusTone = (s: string): Tone =>
  (({ ACTIVE: "ok", INVITED: "info", ON_LEAVE: "wait", SUSPENDED: "bad", LOCKED: "bad", DISABLED: "off", ENDED: "off", DRAFT: "off", CONFIGURING: "wait", TESTING: "wait", READY_FOR_APPROVAL: "info", RETIRED: "off" }) as Record<string, Tone>)[s] ?? "off";
export const titleCase = (s: string): string => s.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const Pill = ({ status }: { status: string }) => <span className={`status status-${statusTone(status)}`}>{titleCase(status)}</span>;
