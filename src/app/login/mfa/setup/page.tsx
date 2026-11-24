import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { Logo } from "@/app/_components/logo";
import { beginStaffMfaEnrolment } from "@/modules/identity-access";
import { readMfaChallenge } from "@/lib/mfa-challenge";
import { echoDevMfaCode, getClientKey, getStaffMfaDeps } from "@/lib/staff-auth";
import { Hero } from "../../hero";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up verification | KP Provincial HMS" };

export default async function MfaSetupPage() {
  const token = await readMfaChallenge();
  if (!token) redirect("/login");
  // Opening this page (re)starts set-up: a fresh secret replaces any unfinished one. Refusal looks the same as an ended session.
  const begun = await beginStaffMfaEnrolment(getStaffMfaDeps(), { challengeToken: token, clientKey: await getClientKey(), correlationId: randomUUID() });
  if (!begun.ok) redirect("/login?reason=ended");
  await echoDevMfaCode(token); // DEV only, off unless STAFF_MFA_DEV_ECHO=true
  const grouped = begun.secret.replace(/(.{4})/g, "$1 ").trim();
  return (
    <main className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <p className="portal-label">Hospital Staff Portal</p>
        <h1 className="panel-title">Set up verification</h1>
        <p className="portal-note">Your role needs a second step at sign-in. This takes about a minute and is done once.</p>
        <ol className="form" style={{ paddingLeft: 18, display: "grid", gap: 10 }}>
          <li>Install an authenticator app on your phone (for example Google Authenticator, Microsoft Authenticator or Authy).</li>
          <li>
            In the app choose <strong>Add account</strong> then <strong>Enter a setup key</strong>, and type this key (spaces do not matter):
            <p style={{ fontFamily: "monospace", fontSize: 18, letterSpacing: 1, margin: "8px 0", userSelect: "all" }} aria-label="Setup key">{grouped}</p>
            <a className="link" href={begun.otpauthUri}>On this phone? Tap here to add it automatically.</a>
          </li>
          <li>Type the 6-digit code the app shows now.</li>
        </ol>
        <SetupForm />
        <p className="alt">
          <Link href="/login" className="link">Cancel and go back</Link>
        </p>
      </section>
    </main>
  );
}
