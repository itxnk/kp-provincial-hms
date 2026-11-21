import type { Metadata } from "next";
import Link from "next/link";
import { STAFF_ACCOUNT_STATUSES, listStaffAccounts } from "@/modules/identity-access";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { resetMfaAction } from "./actions";
import { Empty, Icon, PageHeader, Pill, Stat, dateTime, initials } from "../../_ui/kit";

export const metadata: Metadata = { title: "Staff accounts | KP Provincial HMS" };
type SP = { q?: string | string[]; status?: string | string[]; mfa?: string | string[] };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function StaffAccountsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireCommandCentre();
  const me = await requireUser();
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 100);
  const status = (STAFF_ACCOUNT_STATUSES as readonly string[]).includes(one(sp.status)) ? one(sp.status) : "";
  const deps = getCommandDeps();
  const ctx = requestContextFor(me);
  const [rows, all] = await guardPage(() => Promise.all([listStaffAccounts(deps, ctx, { q, status }), listStaffAccounts(deps, ctx)]));
  const count = (s: string) => all.filter((r) => r.accountStatus === s).length;
  const href = (s: string) => `/command/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(s ? { status: s } : {}) })}`;

  return (
    <>
      <PageHeader
        title="Staff accounts"
        lead="Everyone who works in the system. Open a person's roles or security history from their row."
        action={<Link href="/command/users/new" className="btn-action"><Icon name="plus" size={16} />Add staff member</Link>}
      />
      <div className="sx-stats">
        <Stat icon="users" label="Total staff" value={all.length} />
        <Stat icon="activity" label="Active" value={count("ACTIVE")} tone="teal" />
        <Stat icon="clock" label="Invited, not yet signed in" value={count("INVITED")} tone="amber" />
        <Stat icon="lock" label="Suspended or locked" value={count("SUSPENDED") + count("LOCKED")} tone="rose" />
      </div>

      <section className="panel-card">
        {one(sp.mfa) === "reset" && <p className="form-ok" role="status">Verification was reset. The person will set up a new authenticator at their next sign-in and was signed out everywhere.</p>}
        {one(sp.mfa) === "error" && <p className="form-error" role="alert">Verification could not be reset. You may not have the authority for this person (a privileged role needs a province-level administrator).</p>}
        <form method="get" action="/command/users" className="sx-toolbar" role="search">
          <div className="sx-search">
            <Icon name="search" size={16} />
            <input type="search" name="q" defaultValue={q} placeholder="Search by name or email" aria-label="Search staff" />
          </div>
          {status && <input type="hidden" name="status" value={status} />}
          <button type="submit" className="btn-secondary">Search</button>
          <div className="sx-pills" role="group" aria-label="Filter by status">
            <Link href={href("")} className="sx-pill" aria-current={status === ""}>All</Link>
            {STAFF_ACCOUNT_STATUSES.map((s) => <Link key={s} href={href(s)} className="sx-pill" aria-current={status === s}>{s.charAt(0) + s.slice(1).toLowerCase()}</Link>)}
          </div>
        </form>

        {rows.length === 0 ? (
          <Empty title="No staff found" text={q || status ? "Try a different search or filter." : "Add the first staff member to get started."} />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <caption className="sr-only">Staff accounts</caption>
              <thead><tr><th scope="col">Person</th><th scope="col">Status</th><th scope="col">Open roles</th><th scope="col">Last sign-in</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.userId}>
                    <td><div className="cell-person"><span className="avatar" aria-hidden="true">{initials(r.fullName)}</span><div><strong>{r.fullName}</strong><span className="cell-sub">{r.email ?? "No email"}</span></div></div></td>
                    <td><Pill status={r.accountStatus} /></td>
                    <td>{r.openAssignments}</td>
                    <td>{dateTime(r.lastLoginAt)}</td>
                    <td><div className="cell-actions">
                      <Link className="btn-secondary btn-sm" href={`/command/assignments?user=${r.userId}`}>Roles</Link>
                      <Link className="btn-secondary btn-sm" href={`/command/sessions?user=${r.userId}`}>Security</Link>
                      <details>
                        <summary className="btn-secondary btn-sm">Reset MFA</summary>
                        <form action={resetMfaAction}>
                          <input type="hidden" name="userId" value={r.userId} />
                          <p className="cell-sub">Removes their authenticator and backup codes and signs them out. Do this only after confirming who they are in person.</p>
                          <button type="submit" className="btn-secondary btn-sm">Yes, reset</button>
                        </form>
                      </details>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
