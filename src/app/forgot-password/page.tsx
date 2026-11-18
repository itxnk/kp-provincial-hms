import type { Metadata } from "next";
import { Logo } from "@/app/_components/logo";
import { Hero } from "../login/hero";
import { ForgotForm } from "./form";

export const metadata: Metadata = { title: "Forgot password | KP Provincial HMS" };

export default function ForgotPasswordPage() {
  return (
    <main className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <h1 className="panel-title">Reset Your Password</h1>
        <ForgotForm />
      </section>
    </main>
  );
}
