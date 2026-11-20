import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HOSPITAL_STATUSES, canMove, getHospitalBySlug, listDistricts, type HospitalStatus } from "@/modules/hospital-registry";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { ActionForm } from "../../../_ui/action-form";
import { PageHeader, Pill, Stat, titleCase } from "../../../_ui/kit";
import { changeStatusAction, updateHospitalAction } from "../actions";
import { ProfileFields } from "../hospital-fields";

export const metadata: Metadata = { title: "Manage hospital | KP Provincial HMS" };

export default async function ManageHospitalPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireCommandCentre();
  const me = await requireUser();
  const { slug } = await params;
  const deps = getCommandDeps();
  const [h, districts] = await guardPage(() => Promise.all([deps.db.transaction((tx) => getHospitalBySlug(tx, slug)), listDistricts(deps, requestContextFor(me))]));
  if (!h) notFound();
  // Activation is not a move here (it needs the go-live checklist and approval), so READY_FOR_APPROVAL -> ACTIVE never shows.
  const moves = HOSPITAL_STATUSES.filter((s) => canMove(h.status as HospitalStatus, s));
  const district = districts.find((d) => d.districtId === h.districtId)?.name ?? "—";

  return (
    <>
      <PageHeader title={h.name} lead={`/${h.slug}`} crumbs={[{ label: "Hospital registry", href: "/command/hospitals" }, { label: h.name }]} />
      <div className="sx-stats">
        <Stat icon="activity" label="Status" value={<Pill status={h.status} />} />
        <Stat icon="building" label="Tier" value={h.tier} tone="violet" />
        <Stat icon="map" label="District" value={district} tone="teal" />
      </div>
      <div className="sx-two">
        <section className="panel-card">
          <h2>Profile</h2>
          {h.status === "RETIRED" ? <p>A retired hospital's profile can't be edited.</p> : (
            <ActionForm action={updateHospitalAction} submitLabel="Save changes" pendingLabel="Saving…" okMessage="Saved.">
              <input type="hidden" name="slug" value={h.slug} />
              <ProfileFields districts={districts} v={{ name: h.name, tier: h.tier, districtId: h.districtId }} />
            </ActionForm>
          )}
        </section>
        <section className="panel-card">
          <h2>Move to the next stage</h2>
          {moves.length === 0 ? <p>No further moves are available from {titleCase(h.status)}.</p> : (
            <ActionForm action={changeStatusAction} submitLabel="Change status" pendingLabel="Changing…" okMessage="Status changed.">
              <input type="hidden" name="slug" value={h.slug} />
              <div className="f-row"><label htmlFor="to">New status</label>
                <select id="to" name="to" required>{moves.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select>
                <p className="f-hint">Suspending or retiring needs registry authority. Retiring cannot be undone.</p></div>
              <div className="f-row"><label htmlFor="reasonCode">Reason code (optional)</label><input id="reasonCode" name="reasonCode" type="text" maxLength={40} /></div>
            </ActionForm>
          )}
          <p className="f-note">Going live (Ready for approval → Active) happens through the go-live approval, which is not part of this screen yet.</p>
        </section>
      </div>
    </>
  );
}
