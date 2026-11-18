"use client";
import Link from "next/link";
import { useRemote } from "../_portal/use-remote";
import { PortalShell, usePortal } from "../_portal/shell";
import { daysUntil, formatVisit, greeting, parseSummary, type DashboardSummary } from "@/lib/patient-dashboard";
import type { ReactNode } from "react";

const Ico = ({ children }: { children: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const I = {
  cal: <Ico><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></Ico>,
  file: <Ico><path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" /><path d="M14 3.5V8h4M9 13h6M9 16.5h4" /></Ico>,
  pill: <Ico><rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)" /><path d="M9.2 7.8l6.6 8.4" /></Ico>,
  bell: <Ico><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></Ico>,
  user: <Ico><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></Ico>,
  pin: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>,
};

function Stat({ label, value, icon, tone, note, href }: { label: string; value: number | null; icon: ReactNode; tone: string; note: string; href: string }) {
  return (
    <Link href={href} className={`pd-stat pd-tone-${tone}`}>
      <span className="pd-stat-ico">{icon}</span>
      <div>
        <p className="pd-stat-label">{label}</p>
        <p className="pd-stat-value" aria-label={value === null ? `${label}: not available yet` : `${label}: ${value}`}>{value === null ? "—" : value}</p>
        <p className="pd-stat-note">{value === null ? "Not available yet" : note}</p>
      </div>
    </Link>
  );
}

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="pd-empty">
      <span className="pd-empty-ico">{icon}</span>
      <p className="pd-empty-title">{title}</p>
      <p className="pd-empty-text">{text}</p>
    </div>
  );
}

const when = (iso: string | null): string => {
  const t = iso ? new Date(iso) : null;
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
};

/** The patient dashboard home. The frame, the session and the sign-out live in PortalShell; the figures come from the summary route (PD-7) and show "—" until it answers. */
export function AccountPanel() {
  return <PortalShell active="home" title={greeting(new Date().getHours())}><Home /></PortalShell>;
}

function Home() {
  const { call, me } = usePortal();
  const { remote } = useRemote(() => call<unknown>("dashboard/summary"), "summary");
  const loaded = remote.state === "done";
  const data: DashboardSummary | null = remote.state === "done" && remote.result.kind === "ok" ? parseSummary(remote.result.data) : null;
  const stats = data?.stats ?? { upcomingAppointments: null, unreadNotifications: null, records: null, prescriptions: null };
  const visit = data?.nextVisit ?? null;
  const away = visit ? daysUntil(visit.scheduledAt) : null;
  const awayText = away === null ? "" : away < 0 ? "Past" : away === 0 ? "Today" : away === 1 ? "Tomorrow" : `In ${away} days`;
  const method = me?.authMethod === "otp" ? "One-time code" : me?.authMethod === "password" ? "Password" : (me?.authMethod ?? "—");
  const shortId = me?.patientId ? me.patientId.slice(0, 8).toUpperCase() : "—";

  return (
    <>
      <section className="pd-banner">
        <div>
          <p className="pd-chip"><span className="pd-dot" aria-hidden="true" />Signed in securely</p>
          <h2>Your health, in one place</h2>
          <p>Track visits, records and prescriptions, and stay on top of messages from your hospital.</p>
        </div>
        <dl className="pd-facts">
          <div><dt>Patient ID</dt><dd>{shortId}</dd></div>
          <div><dt>Signed in with</dt><dd>{method}</dd></div>
        </dl>
      </section>

      {loaded && !data && <p className="pd-note" role="status">Your summary is not available right now. Figures will appear here as soon as it is.</p>}

      <section className="pd-stats" aria-label="At a glance">
        <Stat label="Upcoming appointments" value={stats.upcomingAppointments} icon={I.cal} tone="blue" note="Booked visits ahead" href="/patient/appointments" />
        <Stat label="Unread notifications" value={stats.unreadNotifications} icon={I.bell} tone="amber" note="Messages waiting for you" href="/patient/notifications" />
        <Stat label="Medical records" value={stats.records} icon={I.file} tone="teal" note="Released to you" href="/patient/records" />
        <Stat label="Prescriptions" value={stats.prescriptions} icon={I.pill} tone="violet" note="On your account" href="/patient/prescriptions" />
      </section>

      <div className="pd-cols">
        <section className="pd-panel pd-next" aria-labelledby="pd-next-h">
          <div className="pd-panel-head"><h3 id="pd-next-h">Next visit</h3>{visit && <span className="pd-badge">{awayText}</span>}</div>
          {visit ? (
            <Link href={`/patient/appointments/${encodeURIComponent(visit.id)}`} className="pd-visit pp-link-block">
              <div className="pd-visit-date"><strong>{new Date(visit.scheduledAt).getDate()}</strong><span>{new Date(visit.scheduledAt).toLocaleDateString("en-GB", { month: "short" })}</span></div>
              <div className="pd-visit-info">
                <p className="pd-visit-when">{formatVisit(visit.scheduledAt)}</p>
                <p className="pd-visit-who">{visit.doctorName ?? "Doctor to be confirmed"}</p>
                <p className="pd-visit-where">{I.pin}{[visit.departmentName, visit.hospitalName].filter(Boolean).join(" · ") || "Hospital details to follow"}</p>
              </div>
            </Link>
          ) : (
            <Empty icon={I.cal} title="No upcoming visit" text={data ? "When you book an appointment, it will show up here." : "Your next appointment will appear here."} />
          )}
        </section>

        <section className="pd-panel" aria-labelledby="pd-alerts-h">
          <div className="pd-panel-head"><h3 id="pd-alerts-h">Recent alerts</h3></div>
          {data && data.alerts.length > 0 ? (
            <ul className="pd-alerts">
              {data.alerts.map((a) => (
                <li key={a.id}>
                  <span className="pd-alert-dot" aria-hidden="true" />
                  <div><p className="pd-alert-title">{a.title ?? "New notification"}</p>{a.body && <p className="pd-alert-body">{a.body}</p>}</div>
                  <time>{when(a.createdAt)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={I.bell} title="You are all caught up" text="New alerts from your hospital will appear here." />
          )}
        </section>
      </div>

      <section className="pd-panel" aria-labelledby="pd-quick-h">
        <div className="pd-panel-head"><h3 id="pd-quick-h">Quick actions</h3></div>
        <div className="pd-quick">
          <Link href="/patient/appointments/new" className="pd-quick-btn pp-quick-on">{I.cal}<span>Book an appointment</span></Link>
          <Link href="/patient/records" className="pd-quick-btn pp-quick-on">{I.file}<span>View records</span></Link>
          <Link href="/patient/prescriptions" className="pd-quick-btn pp-quick-on">{I.pill}<span>My prescriptions</span></Link>
          <Link href="/patient/profile" className="pd-quick-btn pp-quick-on">{I.user}<span>Update my contact details</span></Link>
        </div>
      </section>

      <p className="pd-foot">Need urgent care? Please contact your hospital directly or call the emergency number.</p>
    </>
  );
}
