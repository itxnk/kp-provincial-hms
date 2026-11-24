"use client";
import Link from "next/link";
import { useState } from "react";
import { callApi, describeFailure, type ApiFail } from "@/lib/patient-client";
import { digitsOnly, isCnic, isPastIsoDate } from "@/lib/patient-form";
import { ErrorText, Field, OtpStep, PasswordFields, useSubmit, type OtpTimes } from "../_ui";

type Step = "details" | "otp" | "password" | "done";
const STEPS: Step[] = ["details", "otp", "password"];
const timesOf = (d: { otpValidSeconds?: number; resendCooldownSeconds?: number }): OtpTimes => ({ validSeconds: d.otpValidSeconds ?? 300, cooldownSeconds: d.resendCooldownSeconds ?? 60 });

/**
 * For a person the hospital already has on file (created at the hospital, no online account yet). CNIC and date of birth must match the hospital record;
 * the code goes to the mobile number the hospital has on file (never to a number typed here). Then the same code check and password step as registration.
 * The answer to the first step is the same whether or not a record matched, so this screen cannot be used to find out who is a patient.
 */
export function ClaimFlow() {
  const [step, setStep] = useState<Step>("details");
  const [cnic, setCnic] = useState("");
  const [times, setTimes] = useState<OtpTimes>({ validSeconds: 300, cooldownSeconds: 60 });
  const [setupToken, setSetupToken] = useState("");
  const { pending, error, setError, run } = useSubmit();

  return (
    <>
      {step !== "done" && <p className="pt-steps">Step {STEPS.indexOf(step) + 1} of {STEPS.length}</p>}

      {step === "details" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const v = String(fd.get("cnic") ?? "");
          const dateOfBirth = String(fd.get("dateOfBirth") ?? "");
          if (!isCnic(v)) return "Enter your 13-digit CNIC.";
          if (!isPastIsoDate(dateOfBirth)) return "Enter your date of birth.";
          const r = await callApi<{ otpValidSeconds?: number; resendCooldownSeconds?: number }>("patients/claim/request", { body: { cnic: digitsOnly(v), dateOfBirth } });
          if (!r.ok) return describeFailure(r);
          setCnic(digitsOnly(v));
          setTimes(timesOf(r.data));
          setStep("otp");
          return null;
        })}>
          <h1 className="pt-title">Claim your account</h1>
          <p className="pt-lead">If you have been treated at a hospital, set up your online access here. If your details match the hospital record, we send a code to the mobile number the hospital has on file.</p>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC" hint="13 digits. Dashes are fine."><input id="cnic" name="cnic" inputMode="numeric" autoComplete="off" maxLength={15} required /></Field>
          <Field id="dateOfBirth" label="Date of birth"><input id="dateOfBirth" name="dateOfBirth" type="date" autoComplete="bday" required /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Checking…" : "Send code"}</button>
        </form>
      )}

      {step === "otp" && (
        <>
          <h1 className="pt-title">Enter the code</h1>
          <p className="pt-lead">If your details matched, a 6-digit code was sent to the mobile number the hospital has on file. No code? Your details may differ from the hospital record, or the hospital has no mobile number for you. Visit the registration desk to update them.</p>
          <OtpStep
            times={times}
            onVerify={async (code): Promise<ApiFail | null> => {
              const r = await callApi<{ setupToken: string }>("patients/claim/verify", { body: { cnic, code } });
              if (!r.ok) return r;
              setSetupToken(r.data.setupToken);
              setStep("password");
              return null;
            }}
            onResend={async () => {
              const r = await callApi<{ otpValidSeconds?: number; resendCooldownSeconds?: number }>("otp/resend", { body: { cnic } });
              return r.ok ? timesOf(r.data) : r;
            }}
          />
          <button type="button" className="pt-link" onClick={() => { setStep("details"); setError(null); }}>Change CNIC or date of birth</button>
        </>
      )}

      {step === "password" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const password = String(fd.get("password") ?? "");
          const confirmPassword = String(fd.get("confirmPassword") ?? "");
          if (!password) return "Choose a password.";
          if (password !== confirmPassword) return "The two passwords do not match.";
          const r = await callApi("auth/set-password", { body: { setupToken, password, confirmPassword } });
          if (!r.ok) {
            if (r.code === "SETUP_FAILED") { setSetupToken(""); setStep("details"); }
            return r.code === "INVALID_PASSWORD" ? r.message : describeFailure(r);
          }
          setSetupToken("");
          setStep("done");
          return null;
        })}>
          <h1 className="pt-title">Choose a password</h1>
          <p className="pt-lead">You will use it with your CNIC to sign in.</p>
          <ErrorText text={error} />
          <PasswordFields />
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
        </form>
      )}

      {step === "done" && (
        <div className="pt-form">
          <h1 className="pt-title">You're all set</h1>
          <p className="pt-ok" role="status">Your online account is ready, linked to your hospital record.</p>
          <Link className="pt-btn" style={{ display: "grid", placeItems: "center", textDecoration: "none" }} href="/patient/login">Sign in</Link>
        </div>
      )}

      {step !== "done" && <div className="pt-links"><span>New to the hospital?</span><Link href="/patient/register">Create an account</Link></div>}
    </>
  );
}
