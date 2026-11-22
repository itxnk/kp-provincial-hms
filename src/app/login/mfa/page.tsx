import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/app/_components/logo";
import { readMfaChallenge } from "@/lib/mfa-challenge";
import { echoDevMfaCode } from "@/lib/staff-auth";
import { Hero } from "../hero";
import { MfaForm } from "./mfa-form";

export const metadata: Metadata = { title: "Verification | KP Provincial HMS" };

export default async function MfaPage() {
  const token = await readMfaChallenge();
  if (!token) redirect("/login");
  await echoDevMfaCode(token); // DEV only, off unless STAFF_MFA_DEV_ECHO=true
  return (
    <main className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <p className="portal-label">Hospital Staff Portal</p>
        <h1 className="panel-title">Verification code</h1>
        <p className="portal-note">Open your authenticator app and enter the 6-digit code for KP HMS.</p>
        <MfaForm />
        <p className="alt">
          <Link href="/login" className="link">Back to sign in</Link>
        </p>
      </section>
    </main>
  );
}
