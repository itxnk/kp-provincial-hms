import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "My account | KP Provincial HMS" };

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <>
      <h1 className="page-title">My account</h1>
      <p className="page-lead">{me.fullName}</p>
      <section className="panel-card" aria-labelledby="pw-title">
        <h2 id="pw-title">Change password</h2>
        <p className="page-lead">Enter your current password, then choose a new one. You stay signed in here; other devices are signed out.</p>
        <ChangePasswordForm />
      </section>
    </>
  );
}
