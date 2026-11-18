import type { Metadata } from "next";
import { getAuthorizer, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { CreateStaffForm } from "./create-form";

export const metadata: Metadata = { title: "Add staff member | KP Provincial HMS" };

export default async function NewStaffPage() {
  await requireCommandCentre();
  const me = await requireUser();
  // Same check the command makes. A person without the permission is sent to the access-denied page instead of seeing a form
  // that can only fail. The menu hides this page for them as well, but only the server decides.
  await guardPage(() => getAuthorizer().require(requestContextFor(me), "user.account.manage", { type: "PROVINCE" }));

  return (
    <>
      <h1 className="page-title">Add staff member</h1>
      <p className="page-lead">
        Create an account with the person&rsquo;s name, email and CNIC. The system generates a temporary password for you to give them. They choose their own password the first time they sign in.
      </p>
      <section className="panel-card" aria-labelledby="new-title">
        <h2 id="new-title">Account details</h2>
        <CreateStaffForm />
      </section>
    </>
  );
}
