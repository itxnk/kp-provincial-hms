import type { Metadata } from "next";
import Link from "next/link";
import { listHospitals } from "@/modules/hospital-registry";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { Empty, Icon, PageHeader, Pill, Stat } from "../../_ui/kit";

export const metadata: Metadata = { title: "Hospital registry | KP Provincial HMS" };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function HospitalRegistryPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; tier?: string | string[] }> }) {
  await requireCommandCentre();
  const me = await requireUser();
  const sp = await searchParams;
  const q = one(sp.q).trim().toLowerCase().slice(0, 100);
  const tier = one(sp.tier);
  const all = await guardPage(() => listHospitals(getCommandDeps(), requestContextFor(me)));
  const rows = all.filter((h) => (!tier || h.tier === tier) && (!q || `${h.name} ${h.slug} ${h.hospitalCode} ${h.districtName}`.toLowerCase().includes(q)));
  const n = (s: string) => all.filter((h) => h.status === s).length;
  const href = (t: string) => `/command/hospitals?${new URLSearchParams({ ...(q ? { q } : {}), ...(t ? { tier: t } : {}) })}`;

  return (
    <>
      <PageHeader title="Hospital registry" lead="Every hospital on the platform and where it is in set-up."
        action={<Link href="/command/hospitals/new" className="btn-action"><Icon name="plus" size={16} />Register hospital</Link>} />
      <div className="sx-stats">
        <Stat icon="building" label="Hospitals" value={all.length} />
        <Stat icon="activity" label="Active" value={n("ACTIVE")} tone="teal" />
        <Stat icon="clock" label="In set-up" value={n("DRAFT") + n("CONFIGURING") + n("TESTING") + n("READY_FOR_APPROVAL")} tone="amber" />
        <Stat icon="lock" label="Suspended or retired" value={n("SUSPENDED") + n("RETIRED")} tone="rose" />
      </div>
      <section className="panel-card">
        <form method="get" action="/command/hospitals" className="sx-toolbar" role="search">
          <div className="sx-search"><Icon name="search" size={16} /><input type="search" name="q" defaultValue={q} placeholder="Search name, code, slug or district" aria-label="Search hospitals" /></div>
          {tier && <input type="hidden" name="tier" value={tier} />}
          <button type="submit" className="btn-secondary">Search</button>
          <div className="sx-pills" role="group" aria-label="Filter by tier">
            {["", "TERTIARY", "DHQ", "THQ"].map((t) => <Link key={t} href={href(t)} className="sx-pill" aria-current={tier === t}>{t || "All tiers"}</Link>)}
          </div>
        </form>
        {rows.length === 0 ? <Empty title="No hospitals found" text={all.length ? "Try a different search." : "Register the first hospital to begin."} /> : (
          <div className="table-wrap"><table className="data-table">
            <caption className="sr-only">Hospitals</caption>
            <thead><tr><th scope="col">Hospital</th><th scope="col">Tier</th><th scope="col">District</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{rows.map((h) => (
              <tr key={h.hospitalId}>
                <td><strong>{h.name}</strong><span className="cell-sub">{h.hospitalCode} · /{h.slug}</span></td>
                <td>{h.tier}</td><td>{h.districtName}</td><td><Pill status={h.status} /></td>
                <td><div className="cell-actions"><Link className="btn-secondary btn-sm" href={`/command/hospitals/${h.slug}`}>Manage</Link></div></td>
              </tr>))}
            </tbody></table></div>
        )}
      </section>
    </>
  );
}
