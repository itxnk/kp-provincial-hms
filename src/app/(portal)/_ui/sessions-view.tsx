import { listHospitalStaff, listSecurityEvents, listStaffAccounts } from "@/modules/identity-access";
import { isUuidLike } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { ActionForm } from "./action-form";
import { Empty, PageHeader, Pill, dateTime, initials } from "./kit";

const LABEL: Record<string, string> = {
  "iam.staff.login": "Signed in", "iam.staff.logout": "Signed out", "iam.session.revoke": "Signed out everywhere", "iam.credential.locked": "Account locked after failed sign-ins",
  "iam.role.assign": "Role given", "iam.role.revoke": "Role ended", "iam.password.reset": "Password reset", "iam.password.reset.request": "Password reset requested",
  "iam.password.change": "Password changed", "iam.account.create": "Account created", "iam.account.activate": "Account activated",
  "iam.deployment.created": "Posted to a hospital", "iam.deployment.status": "Posting changed",
};
const label = (code: string) => LABEL[code] ?? code.replace(/^iam\./, "").replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

type Action = Parameters<typeof ActionForm>[0]["action"];
export interface SessionsScope {
  basePath: string;
  hospital: { hospitalId: string; slug: string; name: string } | null; // null = province scope (command centre)
  action: Action;
}

/** Shared by /command/sessions (PROVINCE scope) and /app/[slug]/sessions (HOSPITAL scope). Every read and the sign-out re-check `session.revoke` at that scope. */
export async function SessionsView({ scope, rawUser }: { scope: SessionsScope; rawUser: string }) {
  const me = await requireUser();
  const raw = rawUser.trim();
  const valid = isUuidLike(raw);
  const deps = getCommandDeps();
  const ctx = requestContextFor(me, scope.hospital?.hospitalId ?? null);
  const h = scope.hospital;
  const people: { userId: string; fullName: string; email: string | null; accountStatus?: string; lastLoginAt?: Date | null }[] | null = h
    ? await listHospitalStaff(deps, ctx, h.hospitalId).catch(() => null)
    : await listStaffAccounts(deps, ctx).catch(() => null);
  const person = valid ? people?.find((s) => s.userId.toLowerCase() === raw.toLowerCase()) : undefined;
  const events = valid ? await guardPage(() => listSecurityEvents(deps, ctx, raw, h ? { type: "HOSPITAL", hospitalId: h.hospitalId } : { type: "PROVINCE" })) : null;
  const isSelf = valid && raw.toLowerCase() === me.userId.toLowerCase();

  return (
    <>
      <PageHeader
        title="Sessions and security"
        lead={`Review a person's recent sign-in and access activity${h ? ` at ${h.name}` : ""}, and sign them out of every device if something looks wrong.`}
        crumbs={h ? [{ label: h.name, href: `/app/${h.slug}` }, { label: "Sessions and security" }] : undefined}
      />
      <section className="panel-card">
        <form method="get" action={scope.basePath} className="sx-toolbar">
          <div className="f-row" style={{ minWidth: 300, flex: "1 1 300px", maxWidth: 520 }}>
            <label htmlFor="user">Person</label>
            {people ? <select id="user" name="user" defaultValue={valid ? raw : ""}><option value="">Choose a person</option>{people.map((s) => <option key={s.userId} value={s.userId}>{s.fullName}{s.email ? ` (${s.email})` : ""}</option>)}</select>
              : <input id="user" name="user" type="text" defaultValue={raw} spellCheck={false} placeholder="User id (UUID)" />}
          </div>
          <button type="submit" className="btn-action" style={{ alignSelf: "flex-end" }}>Show activity</button>
        </form>
        {raw !== "" && !valid && <p className="f-error" role="alert">That is not a valid user id.</p>}
      </section>

      {events && (
        <div className="sx-two">
          <section className="panel-card">
            <div className="panel-head"><h2>Recent activity</h2>{person?.accountStatus && <Pill status={person.accountStatus} />}</div>
            {person && <div className="cell-person" style={{ marginBottom: 18 }}><span className="avatar" aria-hidden="true">{initials(person.fullName)}</span><div><strong>{person.fullName}</strong>{person.lastLoginAt !== undefined && <span className="cell-sub">Last sign-in {dateTime(person.lastLoginAt)}</span>}</div></div>}
            {events.length === 0 ? <Empty title="No activity recorded" text="Nothing has been recorded for this person yet." /> : (
              <ol className="sx-timeline">
                {events.map((e) => (
                  <li key={e.auditEventId} className={e.outcome !== "SUCCESS" ? "is-bad" : undefined}>
                    <strong>{label(e.actionCode)}{e.outcome !== "SUCCESS" ? ` (${e.outcome.toLowerCase()})` : ""}</strong>
                    <small>{dateTime(e.occurredAt)}{e.reasonCode ? ` · ${e.reasonCode}` : ""}</small>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="panel-card">
            <h2>Sign out everywhere</h2>
            {isSelf ? <p>This is your own account. Use Log out from the account menu instead.</p> : (
              <>
                <p>Ends every signed-in session of this person right away. They can sign in again afterwards. Recorded in the audit trail.</p>
                <ActionForm action={scope.action} submitLabel="Sign them out everywhere" pendingLabel="Signing out…" okMessage="Done. Their sessions have ended." tone="danger">
                  <input type="hidden" name="userId" value={raw} />
                  {h && <input type="hidden" name="hospital" value={h.slug} />}
                  <div className="f-row"><label htmlFor="reasonCode">Reason code (optional)</label><input id="reasonCode" name="reasonCode" type="text" maxLength={40} spellCheck={false} /><p className="f-hint">2 to 40 letters, digits, dots, hyphens or underscores.</p></div>
                </ActionForm>
              </>
            )}
          </section>
        </div>
      )}
      {!events && <section className="panel-card"><Empty title="Choose a person" text="Their recent activity and the sign-out control appear here." /></section>}
    </>
  );
}
