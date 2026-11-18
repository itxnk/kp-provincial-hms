"use client";
import type { ReactNode } from "react";
import type { Failure, PortalMeta } from "@/lib/patient-portal-client";
import { statusTone, titleCase, waitText, type Tone } from "@/lib/patient-portal-format";
import { useCountdown } from "../_ui";

export function PageHead({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="pp-head">
      <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
      {action}
    </div>
  );
}

export const Loading = ({ label = "Loading…" }: { label?: string }) => (
  <div className="pp-loading" role="status"><span className="pd-spinner" aria-hidden="true" />{label}</div>
);

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="pd-empty pp-empty">
      <p className="pd-empty-title">{title}</p>
      {text && <p className="pd-empty-text">{text}</p>}
      {action}
    </div>
  );
}

/** A 429 shows how long to wait (the server's Retry-After) and enables "Try again" only when that time has passed. */
export function RateLimited({ seconds, onRetry }: { seconds: number; onRetry?: () => void }) {
  const left = useCountdown(seconds, 0);
  return (
    <div className="pp-alert pp-alert-warn" role="alert">
      <p>Too many requests. {left > 0 ? `Please wait about ${waitText(left)} and try again.` : "You can try again now."}</p>
      {onRetry && <button type="button" className="pp-btn pp-btn-ghost" disabled={left > 0} onClick={onRetry}>Try again</button>}
    </div>
  );
}

/** What went wrong, in a fixed sentence. A 401 shows nothing: the shell is already sending the person to the sign-in page. */
export function ErrorBox({ failure, onRetry }: { failure: Failure; onRetry?: () => void }) {
  if (failure.kind === "unauthenticated") return null;
  if (failure.kind === "rate_limited") return <RateLimited seconds={failure.retryAfter} onRetry={onRetry} />;
  const message = failure.kind === "not_found" ? "We couldn't find that." : failure.message;
  return (
    <div className="pp-alert pp-alert-bad" role="alert">
      <p>{message}</p>
      {failure.kind === "invalid" && failure.errors.length > 0 && <ul>{failure.errors.map((e, i) => <li key={`${e.field}-${i}`}>{e.message}</li>)}</ul>}
      {onRetry && failure.kind === "error" && <button type="button" className="pp-btn pp-btn-ghost" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`pp-badge pp-badge-${tone}`}>{children}</span>;
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={statusTone(status)}>{titleCase(status)}</Badge>;

export function Pager({ meta, onPage }: { meta: PortalMeta | undefined; onPage: (page: number) => void }) {
  if (!meta || meta.pages <= 1) return meta ? <p className="pp-count">{meta.total} in total</p> : null;
  return (
    <nav className="pp-pager" aria-label="Pages">
      <button type="button" className="pp-btn pp-btn-ghost" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</button>
      <span>Page {meta.page} of {meta.pages} · {meta.total} in total</span>
      <button type="button" className="pp-btn pp-btn-ghost" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}>Next</button>
    </nav>
  );
}

export function FilterTabs<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="pp-tabs" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="pp-tab" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
