import { describe, expect, it } from "vitest";
import { NAV, activeHref, visibleNav, type NavGroup } from "../src/app/(portal)/shell/nav";

const groups: NavGroup[] = [
  { label: "A", items: [{ label: "Home", href: "/home", ready: true }] },
  {
    label: "B",
    items: [
      { label: "Users", href: "/command/users", permission: "user.account.manage", ready: true },
      { label: "Roles", href: "/command/roles", permission: "role.catalogue.manage", ready: false },
    ],
  },
];

describe("app shell navigation", () => {
  it("without a permission set, shows only ready items that need no permission", () => {
    expect(visibleNav(groups, null).map((g) => g.items.map((i) => i.href))).toEqual([["/home"]]);
  });
  it("shows a permissioned item only when the permission is granted", () => {
    const some = visibleNav(groups, new Set(["user.account.manage"]));
    expect(some.flatMap((g) => g.items.map((i) => i.href))).toEqual(["/home", "/command/users"]);
    expect(visibleNav(groups, new Set()).flatMap((g) => g.items.map((i) => i.href))).toEqual(["/home"]);
  });
  it("never shows an item that is not ready, even with the permission", () => {
    const all = visibleNav(groups, new Set(["user.account.manage", "role.catalogue.manage"]));
    expect(all.flatMap((g) => g.items.map((i) => i.href))).not.toContain("/command/roles");
  });
  it("drops groups that end up empty", () => {
    expect(visibleNav(groups, null).map((g) => g.label)).toEqual(["A"]);
  });
  it("highlights the longest matching item", () => {
    expect(activeHref(groups, "/home")).toBe("/home");
    expect(activeHref(groups, "/")).toBeNull();
    expect(activeHref(groups, "/command/users/42")).toBe("/command/users");
    expect(activeHref(groups, "/command/usersX")).toBeNull();
  });
  it("the real nav only uses hrefs under /, /command or /app/:slug and unique hrefs", () => {
    const hrefs = NAV.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const h of hrefs) expect(h === "/home" || h.startsWith("/command/") || h.startsWith("/app/:slug/")).toBe(true);
  });
});

import { currentWorkspaceLabel, hospitalNav, hospitalSlugFromPath, hospitalStatusLabel, inCommandCentre } from "../src/app/(portal)/shell/workspace";

describe("workspace context helpers", () => {
  it("reads the hospital slug only from /app/{slug}", () => {
    expect(hospitalSlugFromPath("/app/lrh")).toBe("lrh");
    expect(hospitalSlugFromPath("/app/lrh/opd/queue")).toBe("lrh");
    expect(hospitalSlugFromPath("/app")).toBeNull();
    expect(hospitalSlugFromPath("/home")).toBeNull();
    expect(hospitalSlugFromPath("/command/app/x")).toBeNull();
  });
  it("recognises the command centre", () => {
    expect(inCommandCentre("/command")).toBe(true);
    expect(inCommandCentre("/command/users")).toBe(true);
    expect(inCommandCentre("/commander")).toBe(false);
  });
  it("labels the switcher from the path", () => {
    const menu = { hospitals: [{ slug: "lrh", name: "Lady Reading Hospital", status: "DRAFT" }], command: true };
    expect(currentWorkspaceLabel("/app/lrh", menu)).toBe("Lady Reading Hospital");
    expect(currentWorkspaceLabel("/command", menu)).toBe("Command centre");
    expect(currentWorkspaceLabel("/home", menu)).toBe("Choose workspace");
  });
  it("highlights the hospital overview and labels statuses", () => {
    expect(activeHref([hospitalNav("lrh")], "/app/lrh")).toBe("/app/lrh");
    expect(hospitalStatusLabel("CONFIGURING")).toBe("Being set up");
    expect(hospitalStatusLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });
});

import { NOTICE_WINDOW_MS, sessionNoticeState } from "../src/app/(portal)/shell/session-notice";

describe("session notice", () => {
  const end = Date.UTC(2026, 10, 14, 12, 0, 0);
  it("shows nothing until the last five minutes", () => {
    expect(sessionNoticeState(end - NOTICE_WINDOW_MS - 1, end)).toEqual({ kind: "none" });
  });
  it("counts minutes down, rounding up and never showing zero", () => {
    expect(sessionNoticeState(end - NOTICE_WINDOW_MS, end)).toEqual({ kind: "ending", minutesLeft: 5 });
    expect(sessionNoticeState(end - 61_000, end)).toEqual({ kind: "ending", minutesLeft: 2 });
    expect(sessionNoticeState(end - 1_000, end)).toEqual({ kind: "ending", minutesLeft: 1 });
  });
  it("says ended at and after the expiry time", () => {
    expect(sessionNoticeState(end, end)).toEqual({ kind: "ended" });
    expect(sessionNoticeState(end + 5_000, end)).toEqual({ kind: "ended" });
  });
});
