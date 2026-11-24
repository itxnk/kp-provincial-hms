"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi, describeFailure, type ApiFail } from "@/lib/patient-client";
import { digitsOnly, isCnic } from "@/lib/patient-form";
import { rememberAccessToken } from "@/lib/patient-session-store";
import { ErrorText, Field, OtpStep, PasswordInput, useSubmit, type OtpTimes } from "../_ui";

type Mode = "password" | "otp";
type OtpData = { otpValidSeconds?: number; resendCooldownSeconds?: number };
const timesOf = (d: OtpData): OtpTimes => ({ validSeconds: d.otpValidSeconds ?? 300, cooldownSeconds: d.resendCooldownSeconds ?? 60 });

/** Screen 4 of the PM report: CNIC and password, or CNIC and a one-time code. The session itself is the HttpOnly refresh cookie. */
export function LoginFlow() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("password");
  const [otpCnic, setOtpCnic] = useState<string | null>(null);
  const [times, setTimes] = useState<OtpTimes>({ validSeconds: 300, cooldownSeconds: 60 });
  const { pending, error, setError, run } = useSubmit();
  const pick = (m: Mode) => { setMode(m); setOtpCnic(null); setError(null); };
  // Hand the fresh access token to the dashboard in memory; without it the dashboard would have to renew from the cookie at once.
  const enter = (data: { accessToken?: unknown }) => {
    if (typeof data.accessToken === "string") rememberAccessToken(data.accessToken);
    router.push("/patient/home");
  };

  return (
    <>
      <h1 className="pt-title">Patient Login</h1>
      <p className="pt-lead">Welcome back. Sign in to your patient account.</p>
      <div className="pt-tabs" role="tablist" aria-label="Sign-in method">
        <button type="button" role="tab" className="pt-tab" aria-selected={mode === "password"} onClick={() => pick("password")}>Password</button>
        <button type="button" role="tab" className="pt-tab" aria-selected={mode === "otp"} onClick={() => pick("otp")}>One-time code</button>
      </div>

      {mode === "password" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const cnic = String(fd.get("cnic") ?? "");
          const password = String(fd.get("password") ?? "");
          if (!isCnic(cnic)) return "Enter your 13-digit CNIC.";
          if (!password) return "Enter your password.";
          const r = await callApi<{ accessToken?: string }>("auth/login", { body: { cnic: digitsOnly(cnic), password } });
          if (!r.ok) return describeFailure(r);
          enter(r.data);
          return null;
        })}>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC"><input id="cnic" name="cnic" inputMode="numeric" autoComplete="username" maxLength={15} required /></Field>
          <Field id="password" label="Password"><PasswordInput id="password" name="password" autoComplete="current-password" /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        </form>
      )}

      {mode === "otp" && !otpCnic && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const cnic = digitsOnly(String(fd.get("cnic") ?? ""));
          if (!isCnic(cnic)) return "Enter your 13-digit CNIC.";
          const r = await callApi<OtpData>("auth/login/otp/request", { body: { cnic } });
          if (!r.ok) return describeFailure(r);
          setTimes(timesOf(r.data));
          setOtpCnic(cnic);
          return null;
        })}>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC" hint="If this CNIC has an account, we send a code to its mobile number."><input id="cnic" name="cnic" inputMode="numeric" autoComplete="username" maxLength={15} required /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Sending…" : "Send code"}</button>
        </form>
      )}

      {mode === "otp" && otpCnic && (
        <OtpStep
          times={times}
          submitLabel="Sign in"
          onVerify={async (code): Promise<ApiFail | null> => {
            const r = await callApi<{ accessToken?: string }>("auth/login/otp/verify", { body: { cnic: otpCnic, code } });
            if (!r.ok) return r;
            enter(r.data);
            return null;
          }}
          onResend={async () => {
            const r = await callApi<OtpData>("auth/login/otp/request", { body: { cnic: otpCnic } });
            return r.ok ? timesOf(r.data) : r;
          }}
        />
      )}

      <div className="pt-links">
        <Link href="/patient/forgot-password">Forgot password?</Link>
        <Link href="/patient/register">Create an account</Link>
      </div>
      <p className="pt-lead" style={{ marginTop: 20, marginBottom: 0 }}>Visited a hospital before? <Link href="/patient/claim" className="pt-link">Claim your account</Link></p>
      <p className="pt-lead" style={{ marginTop: 28, marginBottom: 0 }}>
        Hospital staff? <Link href="/login" className="pt-link">Go to Staff Login</Link>
      </p>
    </>
  );
}
