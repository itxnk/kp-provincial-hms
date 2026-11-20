"use client";
import Link from "next/link";
import { useState } from "react";
import { callApi, describeFailure } from "@/lib/patient-client";
import { digitsOnly, isCnic } from "@/lib/patient-form";
import { ErrorText, Field, PasswordFields, useSubmit } from "../_ui";

type Step = "code" | "reset" | "done";

/** C-4 (D-77). The code comes from a hospital staff member who checked the patient's identity in person. Then the normal reset step. */
export function AssistedFlow() {
  const [step, setStep] = useState<Step>("code");
  const [resetToken, setResetToken] = useState("");
  const { pending, error, run } = useSubmit();

  return (
    <>
      {step === "code" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const cnic = digitsOnly(String(fd.get("cnic") ?? ""));
          const code = digitsOnly(String(fd.get("code") ?? ""));
          if (!isCnic(cnic)) return "Enter your 13-digit CNIC.";
          if (!/^\d{8}$/.test(code)) return "Enter the 8-digit code the hospital gave you.";
          const r = await callApi<{ resetToken: string }>("auth/assisted-recovery/verify", { body: { cnic, code } });
          if (!r.ok) return describeFailure(r);
          setResetToken(r.data.resetToken);
          setStep("reset");
          return null;
        })}>
          <h1 className="pt-title">Recover with a hospital code</h1>
          <p className="pt-lead">Go to the registration desk of a hospital with your original CNIC. Staff will check it and give you an 8-digit code. Enter it here.</p>
          <ErrorText text={error} />
          <Field id="cnic" label="CNIC"><input id="cnic" name="cnic" inputMode="numeric" autoComplete="username" maxLength={15} required /></Field>
          <Field id="code" label="Hospital code"><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required /></Field>
          <button type="submit" className="pt-btn" disabled={pending}>{pending ? "Checking…" : "Continue"}</button>
        </form>
      )}

      {step === "reset" && (
        <form className="pt-form" noValidate onSubmit={(e) => run(e, async (fd) => {
          const password = String(fd.get("password") ?? "");
          const confirmPassword = String(fd.get("confirmPassword") ?? "");
          if (!password) return "Choose a password.";
          if (password !== confirmPassword) return "The two passwords do not match.";
          const r = await callApi("auth/reset-password", { body: { resetToken, password, confirmPassword } });
          if (!r.ok) {
            if (r.code === "RESET_FAILED") { setResetToken(""); setStep("code"); }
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

      {step !== "done" && <div className="pt-links"><Link href="/patient/forgot-password">Use my phone instead</Link> · <Link href="/patient/login">Back to sign in</Link></div>}
    </>
  );
}
