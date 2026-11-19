import type { Metadata } from "next";
import { Logo } from "@/app/_components/logo";
import { loadPasswordPolicy } from "@/modules/identity-access";
import { FORGOT_ACCEPTED_NOTICE } from "@/lib/staff-forms";
import { Hero } from "../login/hero";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "Choose a new password | KP Provincial HMS" };

function minLength(): number | null {
  try {
    return loadPasswordPolicy().minLength;
  } catch {
    return null;
  }
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  return (
    <main className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <h1 className="panel-title">Choose A New Password</h1>
        <ResetForm notice={sent ? FORGOT_ACCEPTED_NOTICE : undefined} minLength={minLength()} />
      </section>
    </main>
  );
}
