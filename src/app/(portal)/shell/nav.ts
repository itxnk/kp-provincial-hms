// Navigation model for the app shell. Hiding an item is a convenience, not security: every route behind an item still
// authorizes on the server (CLAUDE.md, architecture 16.2).
import { compareCodeUnits } from "@/shared/compare";

export interface NavItem {
  label: string;
  href: string;
  /** Key into the icon set in shell-frame.tsx. */
  icon?: string;
  /** Permission code (canonical, from the M01/M02 manifests) the person needs to see this item. Omit for everyone signed in. */
  permission?: string;
  /** One line shown on the quick-action tiles of the workspace home. */
  blurb?: string;
  /** False until the screen exists. Items that are not ready are never shown: no dead links (D-23). */
  ready: boolean;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  { label: "General", items: [{ label: "Home", href: "/home", icon: "home", ready: true }] },
  {
    label: "Identity and access",
    items: [
      { label: "Staff accounts", href: "/command/users", icon: "users", permission: "user.account.manage", blurb: "Search the staff directory and see who can sign in.", ready: true },
      { label: "Add staff member", href: "/command/users/new", icon: "userplus", permission: "user.account.manage", blurb: "Create an account and hand over a temporary password.", ready: true },
      { label: "Role assignments", href: "/command/assignments", icon: "key", permission: "role.assignment.manage", blurb: "Give or end a person's roles.", ready: true },
      { label: "Roles and permissions", href: "/command/roles", icon: "shield", permission: "role.catalogue.manage", blurb: "Browse every role and what it allows.", ready: true },
      { label: "Sessions and security", href: "/command/sessions", icon: "lock", permission: "session.revoke", blurb: "Review sign-in activity and sign someone out everywhere.", ready: true },
    ],
  },
  {
    label: "Hospital staff",
    items: [
      { label: "Staff deployments", href: "/app/:slug/deployments", icon: "badge", permission: "staff.deployment.manage", blurb: "Post staff to this hospital, mark leave or end a posting.", ready: true },
      { label: "My appointments", href: "/app/:slug/my-appointments", icon: "calendar", permission: "encounter.read_assigned", blurb: "See the patients booked with you, day by day.", ready: true },
      { label: "Clinic times", href: "/app/:slug/clinic-schedule", icon: "calendar", permission: "schedule.local.manage", blurb: "Set when each doctor sees patients so patients can book those times.", ready: true },
      { label: "Patient account recovery", href: "/app/:slug/patient-recovery", icon: "key", permission: "patient.portal.recover", blurb: "Verify a patient in person and issue a one-time reset code.", ready: true },
      { label: "Sessions and security", href: "/app/:slug/sessions", icon: "lock", permission: "session.revoke", blurb: "Review sign-in activity and sign someone out everywhere.", ready: true },
    ],
  },
  {
    label: "Hospitals",
    items: [{ label: "Hospital registry", href: "/command/hospitals", icon: "building", permission: "hospital.registry.update", blurb: "Register hospitals and move them through set-up.", ready: true }],
  },
];

/**
 * Items the person may see. `granted` is the set of permission codes from the server-side authorizer (`getGrantedPermissions`,
 * D-36) for one workspace; null means there is none for this page, in which case only items with no permission requirement show.
 */
export function visibleNav(groups: readonly NavGroup[], granted: ReadonlySet<string> | null): NavGroup[] {
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => i.ready && (i.permission === undefined || (granted?.has(i.permission) ?? false))),
    }))
    .filter((g) => g.items.length > 0);
}

/** The item whose href is the longest prefix of the path, so /command/users/42 highlights Staff accounts. */
export function activeHref(groups: readonly NavGroup[], pathname: string): string | null {
  let best: string | null = null;
  for (const g of groups)
    for (const i of g.items) {
      const hit = pathname === i.href || pathname.startsWith(i.href + "/");
      if (hit && (best === null || i.href.length > best.length)) best = i.href;
    }
  return best;
}

// ---- Permission sets per workspace (F-2) ----

/**
 * What the shell needs to filter the menu in each workspace. Computed on the server from the person's own assignments
 * (never from anything the client sends) and passed to the client as plain arrays. Only codes that some menu item asks
 * for are included, so the page does not carry the person's whole permission list. For looks only: every route and
 * command checks again on the server.
 */
export interface NavGrants {
  /** Permission codes at PROVINCE scope; null when the person has no command centre. */
  command: string[] | null;
  /** Permission codes at HOSPITAL scope, by hospital slug (only hospitals the person can open). */
  hospitals: Record<string, string[]>;
}

export const EMPTY_NAV_GRANTS: NavGrants = { command: null, hospitals: {} };

/** The codes a menu can ask for. */
export function navPermissionCodes(groups: readonly NavGroup[]): Set<string> {
  return new Set(groups.flatMap((g) => g.items.flatMap((i) => (i.permission ? [i.permission] : []))));
}

/** Keeps only the granted codes that some menu item asks for. Sorted, so the output is stable. */
export function pickNavPermissions(granted: ReadonlySet<string>, groups: readonly NavGroup[]): string[] {
  const wanted = navPermissionCodes(groups);
  return [...granted].filter((c) => wanted.has(c)).sort(compareCodeUnits);
}

const isSlugHref = (href: string) => href.includes(":slug");
const isCommandHref = (href: string) => href === "/command" || href.startsWith("/command/");

/**
 * The menu for the page being shown. The permission set follows the workspace in the URL: HOSPITAL scope inside
 * /app/[hospitalSlug], PROVINCE scope inside /command (D-36). Command-centre items never show inside a hospital
 * workspace, because their routes need a province assignment. Everywhere else (for example /home) there is no scope, so
 * only items without a permission requirement show. A workspace with no entry gets the same as no permissions (closed).
 */
export function workspaceNav(groups: readonly NavGroup[], pathname: string, grants: NavGrants): NavGroup[] {
  const slug = /^\/app\/([^/]+)(?:\/|$)/.exec(pathname)?.[1] ?? null;
  if (slug !== null) {
    const codes = Object.hasOwn(grants.hospitals, slug) ? grants.hospitals[slug] : undefined;
    const hospitalGroups = groups.map((g) => ({
      ...g,
      items: g.items.filter((i) => !isCommandHref(i.href)).map((i) => ({ ...i, href: i.href.replace(":slug", slug) })),
    }));
    return visibleNav(hospitalGroups, new Set(codes ?? []));
  }
  const noSlug = groups.map((g) => ({ ...g, items: g.items.filter((i) => !isSlugHref(i.href)) }));
  if (isCommandHref(pathname)) return visibleNav(noSlug, new Set(grants.command ?? []));
  return visibleNav(noSlug, null);
}
