import type { Metadata } from "next";
import { listRoleCatalogue } from "@/modules/identity-access";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { Empty, PageHeader, Stat } from "../../_ui/kit";

export const metadata: Metadata = { title: "Roles and permissions | KP Provincial HMS" };

export default async function RolesPage() {
  await requireCommandCentre();
  const me = await requireUser();
  const roles = await guardPage(() => listRoleCatalogue(getCommandDeps(), requestContextFor(me)));
  const perms = new Set(roles.flatMap((r) => r.permissions.map((p) => p.code)));

  return (
    <>
      <PageHeader title="Roles and permissions" lead="The global catalogue of roles and what each one allows. This view is read-only; give a role to a person from Role assignments." />
      <div className="sx-stats">
        <Stat icon="shield" label="Roles" value={roles.length} />
        <Stat icon="key" label="Permissions in use" value={perms.size} tone="violet" />
        <Stat icon="lock" label="Read-only roles" value={roles.filter((r) => r.isReadOnly).length} tone="amber" />
      </div>
      {roles.length === 0 ? (
        <section className="panel-card"><Empty title="The catalogue is empty" text="Run the access catalogue seed (npm run db:seed)." /></section>
      ) : (
        <div className="sx-role-grid">
          {roles.map((r) => (
            <article key={r.roleCode} className="sx-role">
              <div className="panel-head" style={{ margin: 0 }}>
                <h3>{r.name}</h3>
                <span className={`status ${r.isActive ? "status-ok" : "status-off"}`}>{r.isActive ? "Active" : "Inactive"}</span>
              </div>
              <span className="sx-code">{r.roleCode}</span>
              <p>{r.description}</p>
              <details>
                <summary>{r.permissions.length} permission{r.permissions.length === 1 ? "" : "s"}{r.isReadOnly ? " · read-only role" : ""}</summary>
                <ul className="sx-chips">
                  {r.permissions.map((p) => <li key={p.code}><span className="sx-code" style={p.effect === "DENY" ? { background: "#fee2e2", color: "#991b1b" } : undefined}>{p.effect === "DENY" ? "deny " : ""}{p.code}</span></li>)}
                </ul>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
