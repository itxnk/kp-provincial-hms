import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listClinicDeployments } from "@/modules/identity-access";
import { getPlaceNames } from "@/modules/hospital-registry";
import { listClinicSchedules } from "@/modules/opd-scheduling";
import { DAY_NAMES, SESSIONS_PER_DAY, currentTimetable } from "@/lib/clinic-schedule";
import { getScheduleDeps, localToday } from "@/lib/clinic-schedule-server";
import { requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { PageHeader } from "../../../../_ui/kit";
import { saveClinicTimesAction } from "../actions";
import { ClinicTimesForm } from "./clinic-times-form";

export const metadata: Metadata = { title: "Set clinic times | KP Provincial HMS" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditClinicTimesPage({ params }: { params: Promise<{ hospitalSlug: string; deploymentId: string }> }) {
  const { hospitalSlug, deploymentId } = await params;
  if (!UUID.test(deploymentId)) notFound();
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const me = await requireUser();
  const deps = getScheduleDeps();
  const ctx = requestContextFor(me, hospital.hospitalId);
  const today = localToday();
  const { rows, doctor, department } = await guardPage(async () => {
    const rows = await listClinicSchedules(deps, ctx, hospital.hospitalId); // authorizes schedule.local.manage at this hospital
    const doctor = (await deps.db.transaction((tx) => listClinicDeployments(tx, hospital.hospitalId, today))).find((d) => d.staffDeploymentId === deploymentId) ?? null;
    const places = doctor ? await deps.db.transaction((tx) => getPlaceNames(tx, { hospitalIds: [], departmentIds: [doctor.hospitalDepartmentId] })) : null;
    return { rows, doctor, department: places?.departments[0]?.name ?? "" };
  });
  if (!doctor) notFound();
  const mine = currentTimetable(rows.filter((r) => r.staffDeploymentId === deploymentId), today);
  const hm = (t: string) => t.slice(0, 5);
  const cell = (day: number, n: number, key: "startTime" | "endTime") => {
    const list = mine.filter((r) => r.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
    const r = list[n - 1];
    return r ? hm(r[key]) : "";
  };

  return (
    <>
      <PageHeader title={`Clinic times: ${doctor.fullName}`} lead={`${department} at ${hospital.name}. Times are the hospital's local clock. Leave a day empty if the doctor does not see patients that day.`}
        crumbs={[{ label: hospital.name, href: `/app/${hospital.slug}` }, { label: "Clinic times", href: `/app/${hospital.slug}/clinic-schedule` }, { label: doctor.fullName }]} />
      <section className="panel-card">
        <ClinicTimesForm action={saveClinicTimesAction}>
          <input type="hidden" name="hospital" value={hospital.slug} />
          <input type="hidden" name="deployment" value={deploymentId} />
          <div className="table-wrap"><table className="data-table">
            <caption className="sr-only">Weekly clinic times of {doctor.fullName}</caption>
            <thead><tr><th scope="col">Day</th>{Array.from({ length: SESSIONS_PER_DAY }, (_, i) => <th key={i} scope="col">Session {i + 1} (from – to)</th>)}</tr></thead>
            <tbody>{DAY_NAMES.map((name, i) => {
              const day = i + 1;
              return (
                <tr key={day}>
                  <th scope="row">{name}</th>
                  {Array.from({ length: SESSIONS_PER_DAY }, (_, k) => (
                    <td key={k}>
                      <input type="time" name={`d${day}_${k + 1}_start`} defaultValue={cell(day, k + 1, "startTime")} aria-label={`${name} session ${k + 1} start`} />
                      {" – "}
                      <input type="time" name={`d${day}_${k + 1}_end`} defaultValue={cell(day, k + 1, "endTime")} aria-label={`${name} session ${k + 1} end`} />
                    </td>
                  ))}
                </tr>
              );
            })}</tbody></table></div>
          <div className="f-row"><label htmlFor="effectiveFrom">Applies from</label><input id="effectiveFrom" name="effectiveFrom" type="date" min={today} /><p className="f-hint">Empty means today. Patients who already booked keep their appointments. If a change leaves some of them outside the new times, you are shown who and asked to confirm.</p></div>
        </ClinicTimesForm>
      </section>
    </>
  );
}
