import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/app/_components/logo";
import { loadPasswordPolicy } from "@/modules/identity-access";
import { ACTIVATED_NOTICE, RESET_DONE_NOTICE } from "@/lib/staff-forms";
import { Hero } from "./hero";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff Login | KP Provincial HMS" };

function passwordMinLength(): number | null {
  try {
    return loadPasswordPolicy().minLength;
  } catch {
    return null; // a missing production setting must not take the login page down; the command still enforces its own policy
  }
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <main className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <p className="portal-label">Hospital Staff Portal</p>
        <h1 className="panel-title">Staff Login</h1>
        <p className="portal-note">For doctors, nurses and other hospital staff only.</p>
        <LoginForm
          notice={reason === "ended" ? "Your session has ended. Please sign in again." : reason === "activated" ? ACTIVATED_NOTICE : reason === "reset" ? RESET_DONE_NOTICE : undefined}
          noticeTone={reason === "activated" || reason === "reset" ? "ok" : undefined}
          minLength={passwordMinLength()}
        />
        <p className="alt">
          Are you a patient?{" "}
          <Link href="/patient/login" className="link">
            Go to Patient Login
          </Link>
        </p>
      </section>
    </main>
  );
}
