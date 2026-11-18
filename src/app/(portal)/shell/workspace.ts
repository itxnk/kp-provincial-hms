// Client-safe helpers for workspace context in the shell (no server imports).
import type { NavGroup } from "./nav";

export interface WorkspaceLink {
  slug: string;
  name: string;
  status: string;
}
export interface WorkspaceMenu {
  hospitals: WorkspaceLink[];
  command: boolean;
}

/** "/app/lrh/anything" gives "lrh"; any other path gives null. */
export function hospitalSlugFromPath(pathname: string): string | null {
  return /^\/app\/([^/]+)(?:\/|$)/.exec(pathname)?.[1] ?? null;
}

export const inCommandCentre = (pathname: string): boolean => pathname === "/command" || pathname.startsWith("/command/");

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  CONFIGURING: "Being set up",
  TESTING: "In testing",
  READY_FOR_APPROVAL: "Awaiting approval",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  RETIRED: "Retired",
};
export const hospitalStatusLabel = (status: string): string => STATUS_LABELS[status] ?? status;

/** Sidebar group shown while inside a hospital workspace the person can open. */
export const hospitalNav = (slug: string): NavGroup => ({
  label: "This hospital",
  items: [{ label: "Overview", href: `/app/${slug}`, ready: true }],
});

/** Text on the workspace switcher button. */
export function currentWorkspaceLabel(pathname: string, menu: WorkspaceMenu): string {
  const slug = hospitalSlugFromPath(pathname);
  if (slug) return menu.hospitals.find((h) => h.slug === slug)?.name ?? "Hospital";
  if (inCommandCentre(pathname)) return "Command centre";
  return "Choose workspace";
}
