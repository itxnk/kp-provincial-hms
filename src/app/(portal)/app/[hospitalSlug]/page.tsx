import type { Metadata } from "next";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { hospitalStatusLabel } from "../../shell/workspace";

export const metadata: Metadata = { title: "Hospital | KP Provincial HMS" };

// Every page under /app/[hospitalSlug] must call requireHospitalWorkspace itself (layouts do not re-run on navigation).
export default async function HospitalOverview({ params }: { params: Promise<{ hospitalSlug: string }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  return (
    <>
      <h1 className="page-title">{hospital.name}</h1>
      <p className="page-lead">Hospital workspace. Status: {hospitalStatusLabel(hospital.status)}.</p>

      <section className="panel-card" aria-labelledby="roles-title">
        <h2 id="roles-title">Your access here</h2>
        <dl className="facts">
          <dt>{hospital.roleNames.length === 1 ? "Role" : "Roles"}</dt>
          <dd>{hospital.roleNames.join(", ")}</dd>
        </dl>
      </section>

      <section className="panel-card" aria-labelledby="screens-title">
        <h2 id="screens-title">Screens</h2>
        <p>No screens are available in this workspace yet. They will appear in the menu as they are released.</p>
      </section>
    </>
  );
}
