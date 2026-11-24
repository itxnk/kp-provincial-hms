"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getAccessToken, getMe, portalFetch, signOut, type CallOptions, type Me, type PortalResult } from "@/lib/patient-portal-client";
import "../portal.css";

type NavKey = "home" | "appointments" | "records" | "prescriptions" | "notifications" | "profile";

interface PortalApi {
  /** One call to /api/patient/<path>; a 401 (after the automatic renew) sends the person to the sign-in page. */
  call: <T>(path: string, opts?: CallOptions) => Promise<PortalResult<T>>;
  me: Me | null;
  unread: number | null;
  setUnread: (n: number) => void;
}
const Ctx = createContext<PortalApi | null>(null);
export function usePortal(): PortalApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePortal must be used inside PortalShell");
  return v;
}

const Ico = ({ children }: { children: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const ICONS: Record<NavKey, ReactNode> = {
  home: <Ico><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></Ico>,
  appointments: <Ico><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></Ico>,
  records: <Ico><path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" /><path d="M14 3.5V8h4M9 13h6M9 16.5h4" /></Ico>,
  prescriptions: <Ico><rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)" /><path d="M9.2 7.8l6.6 8.4" /></Ico>,
  notifications: <Ico><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></Ico>,
  profile: <Ico><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></Ico>,
};
const NAV: { key: NavKey; label: string; href: string }[] = [
  { key: "home", label: "Overview", href: "/patient/home" },
  { key: "appointments", label: "Appointments", href: "/patient/appointments" },
  { key: "records", label: "Medical records", href: "/patient/records" },
  { key: "prescriptions", label: "Prescriptions", href: "/patient/prescriptions" },
  { key: "notifications", label: "Notifications", href: "/patient/notifications" },
  { key: "profile", label: "My profile", href: "/patient/profile" },
];

/**
 * The signed-in frame of every patient screen: sidebar, top bar, sign out. The session is checked by the server (refresh cookie, then `auth/me`);
 * a page with no valid session is sent to /patient/login. Nothing is stored in the browser: the token lives in module memory (patient-portal-client).
 */
export function PortalShell({ active, title, kicker, children }: { active: NavKey; title: string; kicker?: string; children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    const start = async () => {
      const t = await getAccessToken();
      if (!live) return;
      if (!t) return router.replace("/patient/login");
      setReady(true);
      const who = await getMe();
      if (live) setMe(who);
      const r = await portalFetch<unknown[]>("notifications", { query: { is_read: "false", limit: 1 } });
      if (live && r.kind === "ok" && r.meta) setUnread(r.meta.total);
    };
    // If the session check itself fails, treat it as "no session": send the person to sign in instead of leaving "Checking your session…" up for ever.
    // A failure after the page is already shown (name or unread count) is not fatal: those parts simply stay empty.
    start().catch(() => { if (live) router.replace("/patient/login"); });
    return () => { live = false; };
  }, [router]);

  const call = useCallback(async <T,>(path: string, opts?: CallOptions): Promise<PortalResult<T>> => {
    const r = await portalFetch<T>(path, opts);
    if (r.kind === "unauthenticated") router.replace("/patient/login");
    return r;
  }, [router]);

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    await signOut();
    router.replace("/patient/login");
  }

  if (!ready) {
    return <div className="pd-root"><div className="pd-loading" role="status"><span className="pd-spinner" aria-hidden="true" />Checking your session…</div></div>;
  }
  const shortId = me?.patientId ? me.patientId.slice(0, 8).toUpperCase() : "—";
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <Ctx.Provider value={{ call, me, unread, setUnread }}>
      <div className="pd-root">
        <aside className="pd-side" aria-label="Patient portal navigation">
          <div className="pd-brand">
            <svg width="34" height="34" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23" fill="none" stroke="#fff" strokeWidth="5" /><path d="M22 13h8v9h9v8h-9v9h-8v-9h-9v-8h9z" fill="#fff" /></svg>
            <span>KP HMS<em>Patient Portal</em></span>
          </div>
          <nav className="pd-nav">
            {NAV.map((n) => (
              <Link key={n.key} href={n.href} className={`pd-nav-item${n.key === active ? " is-active" : ""}`} aria-current={n.key === active ? "page" : undefined}>
                {ICONS[n.key]}<span>{n.label}</span>
                {n.key === "notifications" && unread !== null && unread > 0 && <b className="pp-nav-count">{unread > 99 ? "99+" : unread}</b>}
              </Link>
            ))}
          </nav>
          <div className="pd-side-card"><p>Your data stays private. Only you can see this page.</p></div>
        </aside>
        <div className="pd-body">
          <header className="pd-bar">
            <div><p className="pd-date">{kicker ?? today}</p><h1>{title}</h1></div>
            <div className="pd-bar-actions">
              <Link href="/patient/notifications" className="pd-bell" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
                {ICONS.notifications}{unread !== null && unread > 0 && <b>{unread > 9 ? "9+" : unread}</b>}
              </Link>
              <div className="pd-user">
                <button type="button" className="pd-user-btn" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                  <span className="pd-avatar" aria-hidden="true">{ICONS.profile}</span>
                  <span className="pd-user-text"><strong>Patient</strong><small>ID {shortId}</small></span>
                </button>
                {menu && (
                  <div className="pd-menu" role="menu">
                    <Link href="/patient/profile" role="menuitem" className="pp-menu-link" onClick={() => setMenu(false)}>My profile</Link>
                    <button type="button" role="menuitem" onClick={leave} disabled={leaving}>{leaving ? "Signing out…" : "Sign out"}</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <main className="pd-main">{children}</main>
        </div>
      </div>
    </Ctx.Provider>
  );
}
