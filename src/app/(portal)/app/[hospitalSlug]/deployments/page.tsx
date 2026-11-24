import type { Metadata } from "next";
import { listHospitalStaff, listStaffDeployments } from "@/modules/identity-access";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { ActionForm } from "../../../_ui/action-form";
import { Empty, PageHeader, Pill, Stat, dayOnly, initials } from "../../../_ui/kit";
import { deployStaffAction } from "./actions";
import { StatusMenu } from "./status-menu";

export const metadata: Metadata = { title: "Staff deployments | KP Provincial HMS" };

export default async function DeploymentsPage({ params }: { params: Promise<{ hospitalSlug: string }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const me = await requireUser();
  const deps = getCommandDeps();
  const ctx = requestContextFor(me, hospital.hospitalId);
  const [rows, people] = await guardPage(() => Promise.all([listStaffDeployments(deps, ctx, hospital.hospitalId), listHospitalStaff(deps, ctx, hospital.hospitalId)]));
  const count = (...s: string[]) => rows.filter((r) => s.includes(r.employmentStatus)).length;

  return (
    <>
      <PageHeader title="Staff deployments" lead={`Who is posted to ${hospital.name}, in what job, and for how long.`} crumbs={[{ label: hospital.name, href: `/app/${hospital.slug}` }, { label: "Staff deployments" }]} />
      <div className="sx-stats">
        <Stat icon="badge" label="Postings" value={rows.length} />
        <Stat icon="activity" label="Active now" value={count("ACTIVE")} tone="teal" />
        <Stat icon="clock" label="On leave or suspended" value={count("ON_LEAVE", "SUSPENDED")} tone="amber" />
        <Stat icon="lock" label="Ended" value={count("ENDED")} tone="violet" />
      </div>
      <div className="sx-two">
        <section className="panel-card">
          <h2>Current and past postings</h2>
          {rows.length === 0 ? <Empty title="No one is posted here yet" text="Use the form to post the first person." /> : (
            <div className="table-wrap"><table className="data-table">
              <caption className="sr-only">Deployments at {hospital.name}</caption>
              <thead><tr><th scope="col">Person</th><th scope="col">Job</th><th scope="col">Period</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Change</span></th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.staffDeploymentId}>
                  <td><div className="cell-person"><span className="avatar" aria-hidden="true">{initials(r.fullName)}</span><div><strong>{r.fullName}</strong><span className="cell-sub">{r.email ?? ""}</span></div></div></td>
                  <td>{r.jobTitleCode}</td>
                  <td>{dayOnly(r.effectiveFrom)} → {dayOnly(r.effectiveTo)}</td>
                  <td><Pill status={r.employmentStatus} /></td>
                  <td><div className="cell-actions"><StatusMenu hospital={hospital.slug} id={r.staffDeploymentId} current={r.employmentStatus} /></div></td>
                </tr>))}
              </tbody></table></div>
          )}
        </section>
        <section className="panel-card">
          <h2>Post a person here</h2>
          {people.length === 0 ? <Empty title="No staff to post yet" text="A person needs a role at this hospital before they can be posted." /> : (
            <ActionForm action={deployStaffAction} submitLabel="Post to hospital" pendingLabel="Posting…" okMessage="Posted." resetOnSuccess>
              <input type="hidden" name="hospital" value={hospital.slug} />
              <div className="f-row"><label htmlFor="userId">Person</label>
                <select id="userId" name="userId" required defaultValue=""><option value="" disabled>Choose a person</option>{people.map((s) => <option key={s.userId} value={s.userId}>{s.fullName}{s.email ? ` (${s.email})` : ""}</option>)}</select></div>
              <div className="f-row"><label htmlFor="jobTitleCode">Job title code</label><input id="jobTitleCode" name="jobTitleCode" type="text" required maxLength={60} spellCheck={false} placeholder="for example MEDICAL_OFFICER" /></div>
              <div className="f-two">
                <div className="f-row"><label htmlFor="effectiveFrom">First day</label><input id="effectiveFrom" name="effectiveFrom" type="date" /><p className="f-hint">Empty means today.</p></div>
                <div className="f-row"><label htmlFor="effectiveTo">Last day</label><input id="effectiveTo" name="effectiveTo" type="date" /><p className="f-hint">Empty means no end.</p></div>
              </div>
            </ActionForm>
          )}
        </section>
      </div>
    </>
  );
}
