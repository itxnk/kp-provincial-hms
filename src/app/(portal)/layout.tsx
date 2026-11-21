import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { getNavGrants, getWorkspaces } from "@/lib/workspaces";
import { logoutAction } from "../logout/actions";
import { ShellFrame } from "./shell/shell-frame";
import "./shell/shell.css";

export const dynamic = "force-dynamic";

// Everything under this group needs a signed-in user. Pages call requireUser() too: this layout does not re-run on
// client-side navigation (D-31).
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const ws = await getWorkspaces();
  // Permission codes per workspace (C-01). The shell picks the set that matches the URL; see workspaceNav.
  const grants = await getNavGrants();
  const workspaces = { hospitals: ws.hospitals.map((h) => ({ slug: h.slug, name: h.name, status: h.status })), command: ws.command !== null };
  return (
    <ShellFrame grants={grants} workspaces={workspaces} fullName={user.fullName} expiresAtMs={user.expiresAt.getTime()} logoutAction={logoutAction}>
      {children}
    </ShellFrame>
  );
}
