// Which workspaces the signed-in person may open, resolved on the server from their current role assignments.
import { cache } from "react";
import { notFound } from "next/navigation";
import {
  canOpenHospital,
  commandRoleNames,
  getActiveAssignments,
  getGrantedPermissions,
  resolveWorkspaceAccess,
  roleNamesForHospital,
} from "@/modules/identity-access";
import { getHospitalBySlug, listHospitalsByIds, type HospitalSummary } from "@/modules/hospital-registry";
import { getTxRunner } from "@/shared/db";
import { requireUser } from "./session";
import { NAV, pickNavPermissions, type NavGrants } from "@/app/(portal)/shell/nav";

export interface HospitalWorkspace extends HospitalSummary {
  roleNames: string[];
}
export interface Workspaces {
  hospitals: HospitalWorkspace[];
  command: { roleNames: string[] } | null;
}

/** One lookup per request, shared by the layout and the page. */
export const getWorkspaces = cache(async (): Promise<Workspaces> => {
  const user = await requireUser();
  const db = getTxRunner();
  const assignments = await getActiveAssignments({ db }, user.userId);
  const access = resolveWorkspaceAccess(assignments);
  const hospitals = await db.transaction((tx) => listHospitalsByIds(tx, access.hospitalIds));
  return {
    hospitals: hospitals.map((h) => ({ ...h, roleNames: roleNamesForHospital(assignments, h.hospitalId) })),
    command: access.commandCentre ? { roleNames: commandRoleNames(assignments) } : null,
  };
});

/**
 * The permission codes for the menu, one set per workspace the person can open (D-36: HOSPITAL scope for a hospital,
 * PROVINCE for the command centre). Same decision code as `authorizer.require`, read fresh on each request. Scopes come
 * from the person's own assignments, never from the client. If the lookup fails the menu falls back to items that need no
 * permission (closed) and the failure is logged: the menu is cosmetic, and every route still authorizes itself.
 */
export const getNavGrants = cache(async (): Promise<NavGrants> => {
  const user = await requireUser();
  const ws = await getWorkspaces();
  try {
    return await getTxRunner().transaction(async (tx) => {
      const command = ws.command
        ? pickNavPermissions(await getGrantedPermissions({ db: tx }, user.userId, { type: "PROVINCE" }), NAV)
        : null;
      const hospitals: Record<string, string[]> = {};
      for (const h of ws.hospitals) {
        hospitals[h.slug] = pickNavPermissions(await getGrantedPermissions({ db: tx }, user.userId, { type: "HOSPITAL", hospitalId: h.hospitalId }), NAV);
      }
      return { command, hospitals };
    });
  } catch (err) {
    console.error("[nav] could not load permissions for the menu", err);
    return { command: ws.command ? [] : null, hospitals: Object.fromEntries(ws.hospitals.map((h) => [h.slug, [] as string[]])) };
  }
});

/**
 * Guard for every page under /app/[hospitalSlug]. An unknown, retired or not-assigned hospital all give the same 404,
 * so the screen never confirms that a slug exists (D-32). Call it from each page: layouts do not re-run on navigation.
 */
export async function requireHospitalWorkspace(slug: string): Promise<HospitalWorkspace> {
  const user = await requireUser();
  const db = getTxRunner();
  const hospital = await db.transaction((tx) => getHospitalBySlug(tx, slug));
  if (!hospital || hospital.status === "RETIRED") notFound();
  const assignments = await getActiveAssignments({ db }, user.userId);
  if (!canOpenHospital(resolveWorkspaceAccess(assignments), hospital.hospitalId)) notFound();
  return { ...hospital, roleNames: roleNamesForHospital(assignments, hospital.hospitalId) };
}

/** Guard for every page under /command. Without a province or district assignment: the same 404. */
export async function requireCommandCentre(): Promise<{ roleNames: string[] }> {
  const { command } = await getWorkspaces();
  if (!command) notFound();
  return command;
}
