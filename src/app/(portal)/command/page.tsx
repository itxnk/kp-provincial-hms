import type { Metadata } from "next";
import { requireCommandCentre } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Command centre | KP Provincial HMS" };

export default async function CommandCentre() {
  const command = await requireCommandCentre();
  return (
    <>
      <h1 className="page-title">Command centre</h1>
      <p className="page-lead">Province-wide workspace.</p>

      <section className="panel-card" aria-labelledby="roles-title">
        <h2 id="roles-title">Your access here</h2>
        <dl className="facts">
          <dt>{command.roleNames.length === 1 ? "Role" : "Roles"}</dt>
          <dd>{command.roleNames.join(", ")}</dd>
        </dl>
      </section>

      <section className="panel-card" aria-labelledby="screens-title">
        <h2 id="screens-title">Screens</h2>
        <p>No screens are available in the command centre yet. They will appear in the menu as they are released.</p>
      </section>
    </>
  );
}
