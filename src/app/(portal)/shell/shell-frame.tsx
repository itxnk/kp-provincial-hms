"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NAV, activeHref, workspaceNav, type NavGrants } from "./nav";
import { SessionNotice } from "./session-notice-client";
import { currentWorkspaceLabel, hospitalNav, hospitalSlugFromPath, hospitalStatusLabel, inCommandCentre, type WorkspaceMenu } from "./workspace";

const ICONS: Record<string, string> = {
  home: "M3 10.5 10 4l7 6.5V17a1 1 0 0 1-1 1h-3.5v-5h-5v5H4a1 1 0 0 1-1-1z",
  users: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5S13 14 13 17M14 4.5a2.5 2.5 0 0 1 0 5M15 12c2 .5 3.5 2.2 3.5 5",
  shield: "M10 2.5 16.5 5v4.5c0 4-2.7 6.7-6.5 8-3.8-1.3-6.5-4-6.5-8V5z",
  key: "M12.5 11a4.5 4.5 0 1 0-4.2-3L2.5 13.8V17H6v-1.8h1.8V13.5h1.7l.8-.8A4.5 4.5 0 0 0 12.5 11zM13 6.8h.01",
  badge: "M4 4h12v13H4zM7.5 8h5M7.5 11h5M7.5 14h3M8 2v3M12 2v3",
  lock: "M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9",
  building: "M4 17V4h8v13M12 9h4v8M2.5 17h15M7 7.5h2M7 10.5h2M7 13.5h2",
  grid: "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z",
  userplus: "M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.5-5 5.5-5S13 14 13 17M16 6v5M13.5 8.5h5",
  calendar: "M3.5 5h13v12h-13zM3.5 8.5h13M7 3v3M13 3v3",
  activity: "M2 10h3.5l2-5 4 10 2-5H18",
  cross: "M8 3h4v5h5v4h-5v5H8v-5H3V8h5z",
};
function NavIcon({ name }: { name?: string }) {
  return (
    <svg className="nav-icon" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name ?? "grid"] ?? ICONS.grid} />
    </svg>
  );
}

function Brand() {
  return (
    <Link href="/home" className="brand" aria-label="KP HMS home">
      <span className="brand-mark" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 20 20"><path d="M8 3h4v5h5v4h-5v5H8v-5H3V8h5z" fill="currentColor" /></svg>
      </span>
      <span className="brand-text">KP HMS<small>Staff Portal</small></span>
    </Link>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function ShellFrame({
  grants,
  workspaces,
  fullName,
  expiresAtMs,
  logoutAction,
  children,
}: {
  grants: NavGrants;
  workspaces: WorkspaceMenu;
  fullName: string;
  expiresAtMs: number;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const wsRef = useRef<HTMLDetailsElement>(null);
  // The hospital group only appears for a hospital the person can open (the server already refused any other).
  const slug = hospitalSlugFromPath(pathname);
  const nav = workspaceNav(NAV, pathname, grants);
  const fullNav = slug && workspaces.hospitals.some((h) => h.slug === slug) ? [...nav, hospitalNav(slug)] : nav;
  const active = activeHref(fullNav, pathname);
  const hasWorkspaces = workspaces.hospitals.length > 0 || workspaces.command;

  // Close the drawer and the account menu whenever the page changes.
  useEffect(() => {
    setOpen(false);
    if (menuRef.current) menuRef.current.open = false;
    if (wsRef.current) wsRef.current.open = false;
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="shell" data-nav-open={open}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside id="sidebar" className="sidebar" aria-label="Main navigation">
        <div className="sidebar-head">
          <Brand />
        </div>
        <nav>
          {fullNav.map((group) => (
            <section key={group.label} className="nav-group">
              <h2 className="nav-group-title">{group.label}</h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="nav-link" aria-current={item.href === active ? "page" : undefined}>
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="sidebar-foot">
          <strong><span className="live-dot" aria-hidden="true" />Secure session</strong>
          <p>Every action is checked on the server and recorded in the audit trail.</p>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="menu-btn"
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            aria-controls="sidebar"
            onClick={() => setOpen((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>

          <div className="top-date" suppressHydrationWarning>
            <small>{new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "Asia/Karachi" }).format(new Date())}</small>
            <strong>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date())}</strong>
          </div>

          {hasWorkspaces && (
            <details className="ws" ref={wsRef}>
              <summary className="ws-btn">
                <span className="ws-btn-ico"><NavIcon name="building" /></span>
                <span className="ws-label">{currentWorkspaceLabel(pathname, workspaces)}</span>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <ul className="ws-menu">
                {workspaces.command && (
                  <li>
                    <Link href="/command" className="ws-item" aria-current={inCommandCentre(pathname) ? "page" : undefined}>
                      Command centre
                    </Link>
                  </li>
                )}
                {workspaces.hospitals.map((h) => (
                  <li key={h.slug}>
                    <Link href={`/app/${h.slug}`} className="ws-item" aria-current={h.slug === slug ? "page" : undefined}>
                      <span>{h.name}</span>
                      <span className="ws-status">{hospitalStatusLabel(h.status)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <details className="account" ref={menuRef}>
            <summary className="account-btn">
              <span className="avatar" aria-hidden="true">
                {initials(fullName)}
              </span>
              <span className="account-name">{fullName}</span>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className="account-menu">
              <p className="account-menu-name">{fullName}</p>
              <Link href="/account" className="menu-item">
                Change password
              </Link>
              <form action={logoutAction}>
                <button type="submit" className="menu-item">
                  Log out
                </button>
              </form>
            </div>
          </details>
        </header>

        <main id="main" className="content" tabIndex={-1}>
          <SessionNotice expiresAtMs={expiresAtMs} />
          {children}
        </main>
      </div>
    </div>
  );
}
