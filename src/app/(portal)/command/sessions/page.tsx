import type { Metadata } from "next";
import { requireCommandCentre } from "@/lib/workspaces";
import { SessionsView } from "../../_ui/sessions-view";
import { revokeSessionsAction } from "./actions";

export const metadata: Metadata = { title: "Sessions and security | KP Provincial HMS" };

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ user?: string | string[] }> }) {
  await requireCommandCentre();
  const sp = await searchParams;
  return <SessionsView scope={{ basePath: "/command/sessions", hospital: null, action: revokeSessionsAction }} rawUser={typeof sp.user === "string" ? sp.user : ""} />;
}
