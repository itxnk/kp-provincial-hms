import type { Metadata } from "next";
import Link from "next/link";
import { listPatientSummaries } from "@/modules/patient-identity";
import { getPlaceNames } from "@/modules/hospital-registry";
import { listDoctorAppointments, localDayOf, addDays } from "@/modules/opd-scheduling";
import { ageOn, genderLabel, groupByLocalDay, localClock } from "@/lib/doctor-appointments";
import { getDoctorAppointmentsDeps } from "@/lib/clinic-schedule-server";
import { requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { Empty, PageHeader, Pill, Stat, dayOnly, initials } from "../../../_ui/kit";

export const metadata: Metadata = { title: "My appointments | KP Provincial HMS" };
const one = (v: string | string[] | undefined) => (typeof v === "string" && v !== "" ? v : null);

export default async function MyAppointmentsPage({ params, searchParams }: { params: Promise<{ hospitalSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { hospitalSlug } = await params;
  const q = await searchParams;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const me = await requireUser();
  const deps = getDoctorAppointmentsDeps();
  const ctx = requestContextFor(me, hospital.hospitalId);
  const today = localDayOf(new Date(), deps.slotPolicy);
  const offset = deps.slotPolicy.utcOffsetMinutes;
  const { result, patients, departments } = await guardPage(async () => {
    const result = await listDoctorAppointments(deps, ctx, { hospitalId: hospital.hospitalId, from: one(q.from), to: one(q.to) }); // authorizes encounter.read_assigned here
    const patients = await deps.db.transaction((tx) => listPatientSummaries(tx, result.appointments.map((a) => a.patientId)));
    const places = await deps.db.transaction((tx) => getPlaceNames(tx, { hospitalIds: [], departmentIds: result.appointments.map((a) => a.hospitalDepartmentId) }));
    return { result, patients: new Map(patients.map((p) => [p.patientId, p])), departments: new Map(places.departments.map((d) => [d.hospitalDepartmentId, d.name])) };
  });
  const days = groupByLocalDay(result.appointments, offset);
  const active = result.appointments.filter((a) => a.status !== "CANCELLED" && a.status !== "RESCHEDULED");
  const outside = result.appointments.filter((a) => a.outsideClinicTimes);
  const base = `/app/${hospital.slug}/my-appointments`;
  const span = Math.round((Date.parse(`${result.toDay}T00:00:00Z`) - Date.parse(`${result.fromDay}T00:00:00Z`)) / 86_400_000) + 1;
  const prev = `${base}?from=${addDays(result.fromDay, -span)}&to=${addDays(result.fromDay, -1)}`;
  const next = `${base}?from=${addDays(result.toDay, 1)}&to=${addDays(result.toDay, span)}`;

  return (
    <>
      <PageHeader title="My appointments" lead={`Patients booked with you at ${hospital.name}, ${dayOnly(result.fromDay)} to ${dayOnly(result.toDay)}.`} crumbs={[{ label: hospital.name, href: `/app/${hospital.slug}` }, { label: "My appointments" }]} />
      <div className="sx-stats">
        <Stat icon="calendar" label="Booked in this period" value={active.length} tone="teal" />
        <Stat icon="clock" label="Cancelled" value={result.appointments.length - active.length} tone="amber" />
      </div>
      {outside.length > 0 && <p className="notice-warn" role="status"><strong>{outside.length} upcoming appointment{outside.length === 1 ? " is" : "s are"} outside your current clinic times.</strong> The clinic times changed after {outside.length === 1 ? "it was" : "they were"} booked. Patients have not been told automatically.</p>}
      <p><Link href={prev}>← Earlier days</Link> · <Link href={base}>Today and the next 6 days</Link> · <Link href={next}>Later days →</Link></p>
      {days.length === 0 ? <Empty title="No appointments in this period" text="Patients appear here once they book one of your clinic times." /> : days.map((g) => (
        <section className="panel-card" key={g.day}>
          <h2>{dayOnly(g.day)}</h2>
          <div className="table-wrap"><table className="data-table">
            <caption className="sr-only">Appointments on {g.day}</caption>
            <thead><tr><th scope="col">Time</th><th scope="col">Patient</th><th scope="col">Age / gender</th><th scope="col">Department</th><th scope="col">Reason</th><th scope="col">Status</th></tr></thead>
            <tbody>{g.rows.map((a) => {
              const p = patients.get(a.patientId);
              const age = ageOn(p?.dateOfBirth ?? null, today);
              return (
                <tr key={a.opdAppointmentId}>
                  <td><strong>{localClock(a.scheduledStartAt, offset)}</strong></td>
                  <td><div className="cell-person"><span className="avatar" aria-hidden="true">{initials(p?.fullName ?? "?")}</span><strong>{p?.fullName ?? "Unknown patient"}</strong></div></td>
                  <td>{age === null ? "—" : `${age} y`} · {genderLabel(p?.genderCode ?? null)}</td>
                  <td>{departments.get(a.hospitalDepartmentId) ?? "—"}</td>
                  <td>{a.reason ?? <span className="cell-sub">Not given</span>}</td>
                  <td><Pill status={a.status} />{a.outsideClinicTimes && <> <span className="status status-bad">Outside clinic times</span></>}</td>
                </tr>
              );
            })}</tbody></table></div>
        </section>
      ))}
    </>
  );
}
