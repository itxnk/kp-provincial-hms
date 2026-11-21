import type { Metadata } from "next";
import Link from "next/link";
import { getNavGrants, requireHospitalWorkspace } from "@/lib/workspaces";
import { Icon, Pill, Stat } from "../../_ui/kit";
import { NAV, workspaceNav } from "../../shell/nav";

export const metadata: Metadata = { title: "Hospital | KP Provincial HMS" };

// Every page under /app/[hospitalSlug] must call requireHospitalWorkspace itself (layouts do not re-run on navigation).
export default async function HospitalOverview({ params }: { params: Promise<{ hospitalSlug: string }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const grants = await getNavGrants();
  // Tiles for the hospital screens this person's roles allow (cosmetic: each screen checks again on the server).
  const tiles = workspaceNav(NAV, `/app/${hospital.slug}`, grants).flatMap((g) => g.items).filter((i) => i.href.startsWith(`/app/${hospital.slug}/`));
  return (
    <>
      <section className="sx-banner">
        <div>
          <span className="sx-chip"><span className="live-dot" aria-hidden="true" />Hospital workspace</span>
          <h1>{hospital.name}</h1>
          <p>Your tools for this hospital appear in the menu as they are released for your roles.</p>
        </div>
        <dl className="sx-banner-facts">
          <div><dt>Tier</dt><dd>{hospital.tier}</dd></div>
          <div><dt>{hospital.roleNames.length === 1 ? "Your role" : "Your roles"}</dt><dd>{hospital.roleNames.join(", ")}</dd></div>
        </dl>
      </section>
      <div className="sx-stats">
        <Stat icon="activity" label="Hospital status" value={<Pill status={hospital.status} />} />
        <Stat icon="shield" label="Roles you hold here" value={hospital.roleNames.length} tone="violet" />
      </div>
      <h2 className="section-title" id="screens-title">What you can do here</h2>
      {tiles.length === 0 ? (
        <p className="empty">No screens are available for your roles here yet. Clinical and operational screens (OPD, wards, pharmacy and others) will appear as each module is released.</p>
      ) : (
        <ul className="sx-actions" aria-labelledby="screens-title">
          {tiles.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="sx-action">
                <span className="sx-ico"><Icon name={t.icon ?? "building"} /></span>
                <div><strong>{t.label}</strong><small>{t.blurb}</small></div>
                <span className="sx-arrow"><Icon name="arrow" size={16} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
