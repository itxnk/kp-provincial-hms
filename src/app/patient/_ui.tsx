"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { describeFailure, type ApiFail } from "@/lib/patient-client";
import { formatCountdown, isOtpCode } from "@/lib/patient-form";

/** Seconds left until `seconds` from now. Restarts whenever `restartKey` changes. Uses the clock, not the tick count, so it does not drift. */
export function useCountdown(seconds: number, restartKey: number): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [seconds, restartKey]);
  return left;
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="pt-row">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="pt-hint">{hint}</p>}
    </div>
  );
}

export const ErrorText = ({ text }: { text: string | null }) => (text ? <p className="pt-error" role="alert">{text}</p> : null);

/** Runs one submit at a time: the button is disabled while the request is in flight (report 6). */
export function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(e: FormEvent<HTMLFormElement> | null, fn: (form: FormData) => Promise<string | null>) {
    e?.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const msg = await fn(e ? new FormData(e.currentTarget) : new FormData());
    setError(msg);
    setPending(false);
  }
  return { pending, error, setError, run };
}

export interface OtpTimes {
  validSeconds: number;
  cooldownSeconds: number;
}

/**
 * Six-digit code entry with an expiry countdown and a resend timer. `onVerify` and `onResend` return an error sentence or null /
 * the new timer values. The code is read from the form when sent and is never kept in state or storage.
 */
export function OtpStep({ times, onVerify, onResend, submitLabel = "Verify code" }: {
  times: OtpTimes;
  onVerify: (code: string) => Promise<ApiFail | null>;
  onResend: () => Promise<OtpTimes | ApiFail>;
  submitLabel?: string;
}) {
  const [t, setT] = useState(times);
  const [round, setRound] = useState(0);
  const expiresIn = useCountdown(t.validSeconds, round);
  const resendIn = useCountdown(t.cooldownSeconds, round);
  const { pending, error, run } = useSubmit();
  const [sent, setSent] = useState(false);

  async function resend() {
    setSent(false);
    await run(null, async () => {
      const r = await onResend();
      if ("ok" in r) return describeFailure(r);
      setT(r);
      setRound((n) => n + 1);
      setSent(true);
      return null;
    });
  }
  return (
    <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
      const code = String(fd.get("code") ?? "").trim();
      if (!isOtpCode(code)) return "Enter the 6-digit code.";
      const f = await onVerify(code);
      return f ? describeFailure(f) : null;
    })}>
      <ErrorText text={error} />
      {sent && !error && <p className="pt-ok" role="status">A new code was sent.</p>}
      <Field id="code" label="6-digit code" hint="Sent to the mobile number on this account.">
        <input id="code" name="code" className="pt-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]*" required />
      </Field>
      <div className="pt-timers" aria-live="off">
        <span>{expiresIn > 0 ? `Code expires in ${formatCountdown(expiresIn)}` : "This code has expired. Request a new one."}</span>
        <button type="button" className="pt-link" onClick={resend} disabled={pending || resendIn > 0}>
          {resendIn > 0 ? `Resend in ${formatCountdown(resendIn)}` : "Resend code"}
        </button>
      </div>
      <button type="submit" className="pt-btn" disabled={pending || expiresIn === 0}>{pending ? "Checking…" : submitLabel}</button>
    </form>
  );
}


/**
 * Password box with an eye button that shows or hides what was typed. The value is still read from the form on submit (nothing is kept in state);
 * only the input type switches between "password" and "text". The button is not part of the form tab flow problems: it is a real button with a label.
 */
export function PasswordInput({ id, name, autoComplete, required = true }: { id: string; name: string; autoComplete: string; required?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pt-pw">
      <input id={id} name={name} type={shown ? "text" : "password"} autoComplete={autoComplete} required={required} />
      <button type="button" className="pt-eye" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} title={shown ? "Hide password" : "Show password"}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shown ? (<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></>) : (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>)}</svg>
      </button>
    </div>
  );
}

/** New password and confirmation. Values are read from the form on submit; nothing is held in state. */
export function PasswordFields() {
  return (
    <>
      <Field id="password" label="New password">
        <PasswordInput id="password" name="password" autoComplete="new-password" />
      </Field>
      <Field id="confirmPassword" label="Confirm new password">
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" />
      </Field>
    </>
  );
}
