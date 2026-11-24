"use client";
import Link from "next/link";
import { useState } from "react";
import { callApi, describeFailure, type ApiFail } from "@/lib/patient-client";
import { digitsOnly, isCnic, isPastIsoDate, isPkMobile } from "@/lib/patient-form";
import { ErrorText, Field, OtpStep, PasswordFields, useSubmit, type OtpTimes } from "../_ui";

type Step = "cnic" | "details" | "otp" | "password" | "done";
const STEPS: Step[] = ["cnic", "details", "otp", "password"];
const timesOf = (d: { otpValidSeconds?: number; resendCooldownSeconds?: number }): OtpTimes => ({ validSeconds: d.otpValidSeconds ?? 300, cooldownSeconds: d.resendCooldownSeconds ?? 60 });

/** Screens 1 to 3 of the PM report (registration, code check, first password) as steps of one page. State stays in memory only. */
export function RegisterFlow() {
  const [step, setStep] = useState<Step>("cnic");
  const [cnic, setCnic] = useState("");
  const [times, setTimes] = useState<OtpTimes>({ validSeconds: 300, cooldownSeconds: 60 });
  const [setupToken, setSetupToken] = useState("");
  const { pending, error, setError, run } = useSubmit();
  const restart = () => { setStep("cnic"); setSetupToken(""); setError(null); };

  return (
    <>
      {step !== "done" && <p className="pt-steps">Step {STEPS.indexOf(step) + 1} of {STEPS.length}</p>}

      {step === "cnic" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const v = String(fd.get("cnic") ?? "");
          if (!isCnic(v)) return "Enter your 13-digit CNIC.";
          const r = await callApi("patients/lookup", { body: { cnic: digitsOnly(v) } });
          if (!r.ok) return describeFailure(r);
          setCnic(digitsOnly(v));
          setStep("details");
          return null;
        })}>
          <h1 className="pt-title">Create your account</h1>
          <p className="pt-lead">Start with your CNIC. We will send a code to your mobile number to confirm it is you.</p>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC" hint="13 digits. Dashes are fine.">
            <input id="cnic" name="cnic" inputMode="numeric" autoComplete="off" maxLength={15} required />
          </Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Checking…" : "Continue"}</button>
        </form>
      )}

      {step === "details" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const fullName = String(fd.get("fullName") ?? "").trim();
          const phone = String(fd.get("phone") ?? "").trim();
          const dateOfBirth = String(fd.get("dateOfBirth") ?? "");
          const genderCode = String(fd.get("genderCode") ?? "");
          const address = String(fd.get("address") ?? "").trim();
          if (fullName.length < 2) return "Enter your full name.";
          if (!isPkMobile(phone)) return "Enter a mobile number such as 0300 1234567.";
          if (!isPastIsoDate(dateOfBirth)) return "Enter your date of birth.";
          if (!genderCode) return "Choose a gender.";
          const r = await callApi<{ otpValidSeconds?: number; resendCooldownSeconds?: number }>("patients/register", { body: { cnic, fullName, phone, dateOfBirth, genderCode, ...(address ? { address } : {}) } });
          if (!r.ok) {
            // The CNIC turned out to belong to an existing account: send the person back to the first step with the reason, so nothing is half done.
            if (r.code === "CNIC_ALREADY_REGISTERED") setStep("cnic");
            return describeFailure(r);
          }
          setTimes(timesOf(r.data));
          setStep("otp");
          return null;
        })}>
          <h1 className="pt-title">Your details</h1>
          <p className="pt-lead">Use the mobile number you can receive messages on.</p>
          <ErrorText text={error} />
          <Field id="fullName" label="Full name"><input id="fullName" name="fullName" autoComplete="name" required /></Field>
          <Field id="phone" label="Mobile number" hint="For example 0300 1234567."><input id="phone" name="phone" type="tel" autoComplete="tel" required /></Field>
          <Field id="dateOfBirth" label="Date of birth"><input id="dateOfBirth" name="dateOfBirth" type="date" autoComplete="bday" required /></Field>
          <Field id="genderCode" label="Gender">
            <select id="genderCode" name="genderCode" defaultValue="" required>
              <option value="" disabled>Choose…</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </Field>
          <Field id="address" label="Address (optional)"><input id="address" name="address" autoComplete="street-address" /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Sending code…" : "Send code"}</button>
          <button type="button" className="pt-link" onClick={restart}>Change CNIC</button>
        </form>
      )}

      {step === "otp" && (
        <>
          <h1 className="pt-title">Enter the code</h1>
          <p className="pt-lead">We sent a 6-digit code to the mobile number you gave.</p>
          <OtpStep
            times={times}
            onVerify={async (code): Promise<ApiFail | null> => {
              const r = await callApi<{ setupToken: string }>("otp/verify", { body: { cnic, code } });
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
            if (r.code === "SETUP_FAILED") { setSetupToken(""); setStep("cnic"); }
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
          <p className="pt-ok" role="status">Your account is ready.</p>
          <Link className="pt-btn" style={{ display: "grid", placeItems: "center", textDecoration: "none" }} href="/patient/login">Sign in</Link>
        </div>
      )}

      {step !== "done" && <div className="pt-links"><span>Already registered?</span><Link href="/patient/login">Sign in</Link></div>}
      {step === "cnic" && <div className="pt-links"><span>Visited a hospital before?</span><Link href="/patient/claim">Claim your account</Link></div>}
    </>
  );
}
