import { describe, expect, it } from "vitest";
import { NAV, EMPTY_NAV_GRANTS, navPermissionCodes, pickNavPermissions, workspaceNav, type NavGrants, type NavGroup } from "../src/app/(portal)/shell/nav";
import { compareAsText } from "@/shared/compare";

const groups: NavGroup[] = [
  { label: "General", items: [{ label: "Home", href: "/home", ready: true }] },
  {
    label: "Identity",
    items: [
      { label: "Users", href: "/command/users", permission: "user.account.manage", ready: true },
      { label: "Sessions", href: "/command/sessions", permission: "session.revoke", ready: true },
    ],
  },
  { label: "Hospital", items: [{ label: "Beds", href: "/app/x/beds", permission: "bed.manage", ready: true }] },
];
const hrefs = (g: NavGroup[]) => g.flatMap((x) => x.items.map((i) => i.href));

const grants: NavGrants = {
  command: ["user.account.manage"],
  hospitals: { lrh: ["user.account.manage", "bed.manage"], kth: [] },
};

describe("workspaceNav", () => {
  it("in the command centre uses the PROVINCE set", () => {
    expect(hrefs(workspaceNav(groups, "/command", grants))).toEqual(["/home", "/command/users"]);
    expect(hrefs(workspaceNav(groups, "/command/users/42", grants))).toEqual(["/home", "/command/users"]);
  });
  it("in a hospital workspace uses that hospital's set and never shows command-centre items", () => {
    expect(hrefs(workspaceNav(groups, "/app/lrh", grants))).toEqual(["/home", "/app/x/beds"]);
    expect(hrefs(workspaceNav(groups, "/app/lrh/anything", grants))).toEqual(["/home", "/app/x/beds"]);
  });
  it("a hospital with no permissions gets only items without a requirement", () => {
    expect(hrefs(workspaceNav(groups, "/app/kth", grants))).toEqual(["/home"]);
  });
  it("one hospital's permissions never leak into another workspace", () => {
    expect(hrefs(workspaceNav(groups, "/app/kth", grants))).not.toContain("/app/x/beds");
    expect(hrefs(workspaceNav(groups, "/command", grants))).not.toContain("/app/x/beds");
  });
  it("an unknown slug (or a prototype key) is treated as no permissions", () => {
    expect(hrefs(workspaceNav(groups, "/app/mmc", grants))).toEqual(["/home"]);
    expect(hrefs(workspaceNav(groups, "/app/constructor", grants))).toEqual(["/home"]);
    expect(hrefs(workspaceNav(groups, "/app/__proto__", grants))).toEqual(["/home"]);
  });
  it("an unknown hospital never falls back to the province set", () => {
    const g: NavGrants = { command: ["bed.manage"], hospitals: {} };
    expect(hrefs(workspaceNav(groups, "/app/mmc", g))).toEqual(["/home"]);
  });
  it("outside a workspace (home, access denied) shows only items without a requirement, whatever is granted", () => {
    expect(hrefs(workspaceNav(groups, "/home", grants))).toEqual(["/home"]);
    expect(hrefs(workspaceNav(groups, "/access-denied", grants))).toEqual(["/home"]);
  });
  it("without a command centre, /command shows only items without a requirement", () => {
    expect(hrefs(workspaceNav(groups, "/command", EMPTY_NAV_GRANTS))).toEqual(["/home"]);
  });
  it("does not treat /commandX or /application as a workspace", () => {
    expect(hrefs(workspaceNav(groups, "/commandX", grants))).toEqual(["/home"]);
    expect(hrefs(workspaceNav(groups, "/application/lrh", grants))).toEqual(["/home"]);
  });
  it("the real NAV with empty grants shows only Home", () => {
    expect(hrefs(workspaceNav(NAV, "/command", EMPTY_NAV_GRANTS))).toEqual(["/home"]);
  });
});

describe("pickNavPermissions", () => {
  it("keeps only codes some menu item asks for, sorted", () => {
    expect(pickNavPermissions(new Set(["session.revoke", "patient.read", "user.account.manage"]), groups)).toEqual(["session.revoke", "user.account.manage"]);
  });
  it("an empty set gives an empty list", () => {
    expect(pickNavPermissions(new Set(), groups)).toEqual([]);
  });
  it("navPermissionCodes lists each requirement once", () => {
    expect([...navPermissionCodes(groups)].sort(compareAsText)).toEqual(["bed.manage", "session.revoke", "user.account.manage"]);
  });
});
