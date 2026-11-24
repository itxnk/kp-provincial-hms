import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Logo } from "@/app/_components/logo";
import { Hero } from "@/app/login/hero";
import "./patient.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Same split layout as the staff /login page (hero left, form right). The signed-in dashboard is full screen and covers it. */
export default function PatientLayout({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <Hero />
      <section className="panel">
        <Logo />
        <p className="pt-portal">Patient Portal</p>
        <div className="pt-content">{children}</div>
      </section>
    </div>
  );
}
