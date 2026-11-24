import type { Metadata } from "next";
import Link from "next/link";
import { getNavGrants, requireCommandCentre } from "@/lib/workspaces";
import { Icon } from "../_ui/kit";
import { NAV, visibleNav } from "../shell/nav";

export const metadata: Metadata = { title: "Command centre | KP Provincial HMS" };

export default async function CommandCentre() {
  const command = await requireCommandCentre();
  const grants = await getNavGrants();
  // Tiles for every command-centre screen this person's roles allow (cosmetic: each screen checks again on the server).
  const tiles = visibleNav(NAV, new Set(grants.command ?? []))
    .flatMap((g) => g.items)
    .filter((i) => i.href.startsWith("/command/"));

  return (
    <>
      <section className="sx-banner">
        <div>
          <span className="sx-chip"><span className="live-dot" aria-hidden="true" />Province-wide workspace</span>
          <h1>Command centre</h1>
          <p>Manage staff, access and hospitals across Khyber Pakhtunkhwa.</p>
        </div>
        <dl className="sx-banner-facts">
          <div><dt>{command.roleNames.length === 1 ? "Your role" : "Your roles"}</dt><dd>{command.roleNames.join(", ")}</dd></div>
          <div><dt>Screens</dt><dd>{tiles.length}</dd></div>
        </dl>
      </section>

      <h2 className="section-title" id="screens-title">What you can do</h2>
      {tiles.length === 0 ? (
        <p className="empty">No screens are available for your roles yet. They appear here as they are released.</p>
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
