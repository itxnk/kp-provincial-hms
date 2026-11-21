import type { Metadata } from "next";
import Link from "next/link";
import { listClinicDeployments } from "@/modules/identity-access";
import { getPlaceNames } from "@/modules/hospital-registry";
import { listClinicSchedules } from "@/modules/opd-scheduling";
import { requestContextFor } from "@/lib/identity";
import { currentTimetable, summarizeTimetable } from "@/lib/clinic-schedule";
import { getScheduleDeps, localToday } from "@/lib/clinic-schedule-server";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { Empty, PageHeader, Stat, initials } from "../../../_ui/kit";

export const metadata: Metadata = { title: "Clinic times | KP Provincial HMS" };

export default async function ClinicSchedulePage({ params }: { params: Promise<{ hospitalSlug: string }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const me = await requireUser();
  const deps = getScheduleDeps();
  const ctx = requestContextFor(me, hospital.hospitalId);
  const today = localToday();
  const { rows, doctors, departments } = await guardPage(async () => {
    const rows = await listClinicSchedules(deps, ctx, hospital.hospitalId); // authorizes schedule.local.manage at this hospital
    const doctors = await deps.db.transaction((tx) => listClinicDeployments(tx, hospital.hospitalId, today));
    const places = await deps.db.transaction((tx) => getPlaceNames(tx, { hospitalIds: [hospital.hospitalId], departmentIds: doctors.map((d) => d.hospitalDepartmentId) }));
    return { rows, doctors, departments: new Map(places.departments.map((d) => [d.hospitalDepartmentId, d.name])) };
  });
  const withTimes = doctors.filter((d) => rows.some((r) => r.staffDeploymentId === d.staffDeploymentId)).length;

  return (
    <>
      <PageHeader title="Clinic times" lead={`When each doctor at ${hospital.name} sees patients. Patients can only book the times set here.`} crumbs={[{ label: hospital.name, href: `/app/${hospital.slug}` }, { label: "Clinic times" }]} />
      <div className="sx-stats">
        <Stat icon="badge" label="Staff who can have clinic times" value={doctors.length} />
        <Stat icon="calendar" label="With clinic times" value={withTimes} tone="teal" />
        <Stat icon="clock" label="Without clinic times" value={doctors.length - withTimes} tone="amber" />
      </div>
      <section className="panel-card">
        <h2>Doctors</h2>
        {doctors.length === 0 ? <Empty title="No one can be given clinic times yet" text="Post a person to a department of this hospital first (Staff deployments)." /> : (
          <div className="table-wrap"><table className="data-table">
            <caption className="sr-only">Clinic times at {hospital.name}</caption>
            <thead><tr><th scope="col">Doctor</th><th scope="col">Department</th><th scope="col">Weekly clinic times</th><th scope="col"><span className="sr-only">Change</span></th></tr></thead>
            <tbody>{doctors.map((d) => {
              const mine = currentTimetable(rows.filter((r) => r.staffDeploymentId === d.staffDeploymentId), today);
              return (
                <tr key={d.staffDeploymentId}>
                  <td><div className="cell-person"><span className="avatar" aria-hidden="true">{initials(d.fullName)}</span><div><strong>{d.fullName}</strong><span className="cell-sub">{d.jobTitleCode}</span></div></div></td>
                  <td>{departments.get(d.hospitalDepartmentId) ?? "—"}</td>
                  <td>{summarizeTimetable(mine)}{mine[0] && mine[0].effectiveFrom > today ? <span className="cell-sub">Starts {mine[0].effectiveFrom}</span> : null}</td>
                  <td><div className="cell-actions"><Link href={`/app/${hospital.slug}/clinic-schedule/${d.staffDeploymentId}`}>{mine.length ? "Change" : "Set times"}</Link></div></td>
                </tr>
              );
            })}</tbody></table></div>
        )}
      </section>
    </>
  );
}
