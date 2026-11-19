import type { Metadata } from "next";
import { listHospitalsByIds } from "@/modules/hospital-registry";
import { listAssignmentsForUser } from "@/modules/identity-access";
import { assignmentStatus, canRevoke, formatEnds, formatPakistanDate, isUuidLike } from "@/lib/assignment-form";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { guardPage } from "@/lib/page-guard";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { getTxRunner } from "@/shared/db";
import { AssignForm } from "./assign-form";
import { RevokeButton } from "./revoke-button";

export const metadata: Metadata = { title: "Role assignments | KP Provincial HMS" };

export default async function RoleAssignmentsPage({ searchParams }: { searchParams: Promise<{ user?: string | string[] }> }) {
  await requireCommandCentre();
  const me = await requireUser();
  const sp = await searchParams;
  const raw = typeof sp.user === "string" ? sp.user.trim() : "";
  const valid = isUuidLike(raw);

  // Province scope: this page lives in the command centre, so the scope is fixed on the server (D-37).
  const assignments = valid ? await guardPage(() => listAssignmentsForUser(getCommandDeps(), requestContextFor(me), raw, { type: "PROVINCE" })) : null;
  const hospitalIds = [...new Set((assignments ?? []).flatMap((a) => (a.hospitalId ? [a.hospitalId] : [])))];
  const hospitals = hospitalIds.length ? await getTxRunner().transaction((tx) => listHospitalsByIds(tx, hospitalIds)) : [];
  const hospitalName = new Map(hospitals.map((h) => [h.hospitalId, h.name]));
  const isSelf = valid && raw.toLowerCase() === me.userId.toLowerCase();
  const now = new Date();

  return (
    <>
      <h1 className="page-title">Role assignments</h1>
      <p className="page-lead">See, give and end the roles of one person. Every change ends that person's signed-in sessions and is recorded in the audit trail.</p>

      <section className="panel-card" aria-labelledby="find-title">
        <h2 id="find-title">Find a person</h2>
        <form method="get" action="/command/assignments" className="stack-form">
          <div className="f-row">
            <label htmlFor="user">User id</label>
            <input id="user" name="user" type="text" defaultValue={raw} autoComplete="off" spellCheck={false} aria-invalid={raw !== "" && !valid} aria-describedby={raw !== "" && !valid ? "user-err" : "user-hint"} />
            <p id="user-hint" className="f-hint">The person's id (a UUID). A searchable staff list will replace this once it is available.</p>
            {raw !== "" && !valid && <p id="user-err" className="f-error" role="alert">That is not a valid user id.</p>}
          </div>
          <div>
            <button type="submit" className="btn-action">Show assignments</button>
          </div>
        </form>
      </section>

      {assignments && (
        <>
          <section className="panel-card" aria-labelledby="list-title">
            <h2 id="list-title">Assignments</h2>
            {isSelf && <p className="f-note">This is your own account. You cannot change your own roles.</p>}
            {assignments.length === 0 ? (
              <p>No assignments were found for this person.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="sr-only">Role assignments for the selected person</caption>
                  <thead>
                    <tr>
                      <th scope="col">Role</th>
                      <th scope="col">Where</th>
                      <th scope="col">From</th>
                      <th scope="col">Ends</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((a) => {
                      const st = assignmentStatus(a, now);
                      return (
                        <tr key={a.assignmentId}>
                          <th scope="row">
                            {a.roleName}
                            <span className="cell-sub">{a.roleCode}</span>
                          </th>
                          <td>
                            {a.scopeType === "PROVINCE" && "Whole province"}
                            {a.scopeType === "DISTRICT" && "A district"}
                            {a.scopeType === "HOSPITAL" && (hospitalName.get(a.hospitalId ?? "") ?? "A hospital")}
                          </td>
                          <td>{formatPakistanDate(a.validFrom)}</td>
                          <td>{formatEnds(a.validTo)}</td>
                          <td>
                            <span className={`status status-${st.tone}`}>{st.label}</span>
                          </td>
                          <td>{canRevoke(a) && !isSelf ? <RevokeButton assignmentId={a.assignmentId} roleName={a.roleName} /> : null}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {!isSelf && (
            <section className="panel-card" aria-labelledby="assign-title">
              <h2 id="assign-title">Assign a role</h2>
              <AssignForm userId={raw} />
            </section>
          )}
        </>
      )}
    </>
  );
}
