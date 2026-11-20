import type { Metadata } from "next";
import { requireHospitalWorkspace } from "@/lib/workspaces";
import { SessionsView } from "../../../_ui/sessions-view";
import { revokeHospitalSessionsAction } from "./actions";

export const metadata: Metadata = { title: "Sessions and security | KP Provincial HMS" };

export default async function HospitalSessionsPage({ params, searchParams }: { params: Promise<{ hospitalSlug: string }>; searchParams: Promise<{ user?: string | string[] }> }) {
  const { hospitalSlug } = await params;
  const hospital = await requireHospitalWorkspace(hospitalSlug);
  const sp = await searchParams;
  return <SessionsView scope={{ basePath: `/app/${hospital.slug}/sessions`, hospital, action: revokeHospitalSessionsAction }} rawUser={typeof sp.user === "string" ? sp.user : ""} />;
}
