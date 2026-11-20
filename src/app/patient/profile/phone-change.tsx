"use client";
import { useState } from "react";
import type { Failure } from "@/lib/patient-portal-client";
import { formatCountdown, isOtpCode } from "@/lib/patient-form";
import { phoneChangeProblem, readOtpTimes, type PhoneOtpTimes } from "@/lib/patient-phone-change";
import type { ProfileView } from "@/lib/patient-portal-types";
import { usePortal } from "../_portal/shell";
import { ErrorBox } from "../_portal/ui";
import { useCountdown } from "../_ui";

type Step = { at: "enter" } | { at: "verify"; phone: string; times: PhoneOtpTimes; round: number };
const fieldOf = (f: Failure | null, name: string) => (f?.kind === "invalid" ? f.errors.find((e) => e.field === name)?.message : undefined);
const SEND_FAILED: Failure = { kind: "error", status: 0, message: "We could not start the number change. Try again later." };

/**
 * Change the mobile number in two steps: type the new number, then the 6-digit code that was sent to THAT number. The old number is not
 * touched until the code is right (the server also sends a notice to the old one). The code is read from the form on submit and is never
 * kept in state or storage. Contract: docs/progress/C5-phone-change-contract.md (PROPOSED).
 */
export function PhoneChange({ current, onChanged }: { current: string | null; onChanged: (p: ProfileView) => void }) {
  const { call } = usePortal();
  const [step, setStep] = useState<Step>({ at: "enter" });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [resent, setResent] = useState(false);

  async function requestCode(phone: string, round: number): Promise<boolean> {
    setBusy(true);
    const r = await call<unknown>("profile/phone/request", { method: "POST", body: { phone } });
    setBusy(false);
    if (r.kind === "unauthenticated") return false;
    if (r.kind !== "ok") { setFailure(r); return false; }
    const times = readOtpTimes(r.data);
    if (!times) { setFailure(SEND_FAILED); return false; }
    setStep({ at: "verify", phone, times, round });
    return true;
  }

  async function submitNumber(form: FormData) {
    if (busy) return;
    setDone(false); setFailure(null); setLocal(null); setResent(false);
    const phone = String(form.get("newPhone") ?? "").trim();
    const problem = phoneChangeProblem(phone, current);
    if (problem) return setLocal(problem);
    await requestCode(phone, 0);
  }

  async function resend() {
    if (busy || step.at !== "verify") return;
    setFailure(null); setResent(false);
    if (await requestCode(step.phone, step.round + 1)) setResent(true);
  }

  async function submitCode(form: FormData) {
    if (busy || step.at !== "verify") return;
    setFailure(null); setLocal(null);
    const code = String(form.get("phoneCode") ?? "").trim();
    if (!isOtpCode(code)) return setLocal("Enter the 6-digit code.");
    setBusy(true);
    const r = await call<ProfileView>("profile/phone/verify", { method: "POST", body: { code } });
    setBusy(false);
    if (r.kind === "ok") { onChanged(r.data); setStep({ at: "enter" }); setDone(true); return; }
    if (r.kind !== "unauthenticated") setFailure(r);
  }

  return (
    <section className="pd-panel">
      <div className="pd-panel-head"><h3>Mobile number</h3></div>
      <p className="pp-note">Your number now: <strong>{current ?? "not set"}</strong>. Login codes and hospital messages go to it.</p>
      {done && <p className="pt-ok" role="status">Your mobile number was changed. A notice was sent to your old number.</p>}
      {failure && !(failure.kind === "invalid" && (fieldOf(failure, "phone") || fieldOf(failure, "code"))) && <ErrorBox failure={failure} />}
      {step.at === "enter" ? (
        <form className="pp-form" noValidate onSubmit={(e) => { e.preventDefault(); void submitNumber(new FormData(e.currentTarget)); }}>
          <div className="pt-row">
            <label htmlFor="newPhone">New mobile number</label>
            <input id="newPhone" name="newPhone" type="tel" inputMode="tel" autoComplete="tel" />
            <p className="pt-hint">We send a 6-digit code to the new number. Your number does not change until you enter it.</p>
            {(local || fieldOf(failure, "phone")) && <p className="pt-error" role="alert">{local ?? fieldOf(failure, "phone")}</p>}
          </div>
          <div className="pp-actions"><button type="submit" className="pp-btn" disabled={busy}>{busy ? "Sending…" : "Send code"}</button></div>
        </form>
      ) : (
        <VerifyStep key={step.round} step={step} busy={busy} local={local} codeError={fieldOf(failure, "code")} resent={resent} onSubmit={submitCode} onResend={resend}
          onCancel={() => { setStep({ at: "enter" }); setFailure(null); setLocal(null); setResent(false); }} />
      )}
    </section>
  );
}

function VerifyStep({ step, busy, local, codeError, resent, onSubmit, onResend, onCancel }: {
  step: Extract<Step, { at: "verify" }>; busy: boolean; local: string | null; codeError?: string; resent: boolean;
  onSubmit: (f: FormData) => void; onResend: () => void; onCancel: () => void;
}) {
  const expiresIn = useCountdown(step.times.validSeconds, step.round);
  const resendIn = useCountdown(step.times.cooldownSeconds, step.round);
  return (
    <form className="pp-form" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}>
      {resent && <p className="pt-ok" role="status">A new code was sent.</p>}
      <div className="pt-row">
        <label htmlFor="phoneCode">6-digit code</label>
        <input id="phoneCode" name="phoneCode" className="pt-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]*" />
        <p className="pt-hint">Sent to {step.phone}.</p>
        {(local || codeError) && <p className="pt-error" role="alert">{local ?? codeError}</p>}
      </div>
      <div className="pt-timers" aria-live="off">
        <span>{expiresIn > 0 ? `Code expires in ${formatCountdown(expiresIn)}` : "This code has expired. Request a new one."}</span>
        <button type="button" className="pt-link" onClick={onResend} disabled={busy || resendIn > 0}>{resendIn > 0 ? `Resend in ${formatCountdown(resendIn)}` : "Resend code"}</button>
      </div>
      <div className="pp-actions">
        <button type="submit" className="pp-btn" disabled={busy || expiresIn === 0}>{busy ? "Checking…" : "Confirm new number"}</button>
        <button type="button" className="pp-btn pp-btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}
