"use client";
import Link from "next/link";
import { useState } from "react";
import { callApi, describeFailure, type ApiFail } from "@/lib/patient-client";
import { digitsOnly, isCnic, isPkMobile } from "@/lib/patient-form";
import { ErrorText, Field, OtpStep, PasswordFields, useSubmit, type OtpTimes } from "../_ui";

type Step = "request" | "code" | "reset" | "done";
type OtpData = { otpValidSeconds?: number; resendCooldownSeconds?: number };
const timesOf = (d: OtpData): OtpTimes => ({ validSeconds: d.otpValidSeconds ?? 300, cooldownSeconds: d.resendCooldownSeconds ?? 60 });

/** Screens 5 and 6 of the PM report. The answer to "send a code" is the same whether or not the details match an account (D-58). */
export function ForgotFlow() {
  const [step, setStep] = useState<Step>("request");
  const [cnic, setCnic] = useState("");
  const [phone, setPhone] = useState("");
  const [times, setTimes] = useState<OtpTimes>({ validSeconds: 300, cooldownSeconds: 60 });
  const [resetToken, setResetToken] = useState("");
  const { pending, error, run } = useSubmit();

  return (
    <>
      {step === "request" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const c = digitsOnly(String(fd.get("cnic") ?? ""));
          const p = String(fd.get("phone") ?? "").trim();
          if (!isCnic(c)) return "Enter your 13-digit CNIC.";
          if (!isPkMobile(p)) return "Enter the mobile number on your account.";
          const r = await callApi<OtpData>("auth/forgot-password", { body: { cnic: c, phone: p } });
          if (!r.ok) return describeFailure(r);
          setCnic(c); setPhone(p); setTimes(timesOf(r.data)); setStep("code");
          return null;
        })}>
          <h1 className="pt-title">Forgot your password?</h1>
          <p className="pt-lead">Enter your CNIC and the mobile number on your account. If they match, we send you a code.</p>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC"><input id="cnic" name="cnic" inputMode="numeric" autoComplete="username" maxLength={15} required /></Field>
          <Field id="phone" label="Mobile number"><input id="phone" name="phone" type="tel" autoComplete="tel" required /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Sending…" : "Send code"}</button>
          <p className="pt-lead"><Link href="/patient/assisted-recovery">My phone is not available</Link></p>
        </form>
      )}

      {step === "code" && (
        <>
          <h1 className="pt-title">Enter the code</h1>
          <p className="pt-lead">If your details match an account, a code is on its way. It can take a moment.</p>
          <OtpStep
            times={times}
            onVerify={async (code): Promise<ApiFail | null> => {
              const r = await callApi<{ resetToken: string }>("auth/forgot-password/verify", { body: { cnic, code } });
              if (!r.ok) return r;
              setResetToken(r.data.resetToken);
              setStep("reset");
              return null;
            }}
            onResend={async () => {
              const r = await callApi<OtpData>("auth/forgot-password", { body: { cnic, phone } });
              return r.ok ? timesOf(r.data) : r;
            }}
          />
        </>
      )}

      {step === "reset" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const password = String(fd.get("password") ?? "");
          const confirmPassword = String(fd.get("confirmPassword") ?? "");
          if (!password) return "Choose a password.";
          if (password !== confirmPassword) return "The two passwords do not match.";
          const r = await callApi("auth/reset-password", { body: { resetToken, password, confirmPassword } });
          if (!r.ok) {
            if (r.code === "RESET_FAILED") { setResetToken(""); setStep("request"); }
            return r.code === "INVALID_PASSWORD" ? r.message : describeFailure(r);
          }
          setResetToken("");
          setStep("done");
          return null;
        })}>
          <h1 className="pt-title">Choose a new password</h1>
          <p className="pt-lead">You will be signed out on every device.</p>
          <ErrorText text={error} />
          <PasswordFields />
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Saving…" : "Reset password"}</button>
        </form>
      )}

      {step === "done" && (
        <div className="pt-form">
          <h1 className="pt-title">Password changed</h1>
          <p className="pt-ok" role="status">Your password was changed. Sign in with the new one.</p>
          <Link className="pt-btn" style={{ display: "grid", placeItems: "center", textDecoration: "none" }} href="/patient/login">Sign in</Link>
        </div>
      )}

      {step !== "done" && <div className="pt-links"><Link href="/patient/login">Back to sign in</Link></div>}
    </>
  );
}
