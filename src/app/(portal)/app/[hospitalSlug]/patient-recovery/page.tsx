import type { Metadata } from "next";
import { ASSISTED_RECOVERY_PERMISSION } from "@/modules/identity-access";
import { getAuthorizer, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { PageHeader } from "../../../_ui/kit";
import { RecoveryForm } from "./recovery-form";

export const metadata: Metadata = { title: "Patient account recovery | KP Provincial HMS" };

// Every page under /app/[hospitalSlug] must call requireHospitalWorkspace itself (layouts do not re-run on navigation).
export default async function PatientRecoveryPage({ params }: { params: Promise<{ hospitalSlug: string }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const me = await requireUser();
  await guardPage(() => getAuthorizer().require(requestContextFor(me, hospital.hospitalId), ASSISTED_RECOVERY_PERMISSION, { type: "HOSPITAL", hospitalId: hospital.hospitalId }));
  return (
    <>
      <PageHeader
        title="Patient account recovery"
        lead="For a patient who cannot receive codes on the phone registered to their portal account. Check their original identity document first, then issue a one-time code."
        crumbs={[{ label: hospital.name, href: `/app/${hospital.slug}` }, { label: "Patient account recovery" }]}
      />
      <section className="panel-card" aria-labelledby="rec-title" style={{ maxWidth: 760 }}>
        <h2 id="rec-title">Issue a recovery code</h2>
        <RecoveryForm hospitalSlug={hospital.slug} />
      </section>
    </>
  );
}
