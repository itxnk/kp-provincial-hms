import type { Metadata } from "next";
import { listDistricts } from "@/modules/hospital-registry";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { ActionForm } from "../../../_ui/action-form";
import { PageHeader } from "../../../_ui/kit";
import { createHospitalAction } from "../actions";
import { ProfileFields } from "../hospital-fields";

export const metadata: Metadata = { title: "Register hospital | KP Provincial HMS" };

export default async function NewHospitalPage() {
  await requireCommandCentre();
  const me = await requireUser();
  const districts = await guardPage(() => listDistricts(getCommandDeps(), requestContextFor(me)));
  return (
    <>
      <PageHeader title="Register hospital" lead="The hospital starts as a draft. You move it through set-up from its page." crumbs={[{ label: "Hospital registry", href: "/command/hospitals" }, { label: "Register" }]} />
      <section className="panel-card">
        <h2>Hospital details</h2>
        <ActionForm action={createHospitalAction} submitLabel="Register hospital" pendingLabel="Registering…" okMessage="Hospital registered as a draft. Find it in the registry." resetOnSuccess>
          <div className="f-two">
            <div className="f-row"><label htmlFor="hospitalCode">Hospital code</label><input id="hospitalCode" name="hospitalCode" type="text" required maxLength={40} /><p className="f-hint">No spaces.</p></div>
            <div className="f-row"><label htmlFor="slug">Short name (slug)</label><input id="slug" name="slug" type="text" required maxLength={80} spellCheck={false} /><p className="f-hint">Lowercase letters, digits and hyphens. Used in the web address.</p></div>
          </div>
          <ProfileFields districts={districts} />
        </ActionForm>
      </section>
    </>
  );
}
