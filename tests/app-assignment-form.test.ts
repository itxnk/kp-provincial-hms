// F-4: pure rules for the role assignments screen, plus the menu entry. No database needed.
import { describe, expect, it } from "vitest";
import { assignmentStatus, canRevoke, formatEnds, formatPakistanDate, isUuidLike, pakistanDayStart, parseAssignForm } from "../src/lib/assignment-form";
import { NAV, workspaceNav } from "../src/app/(portal)/shell/nav";
import { compareAsText } from "@/shared/compare";

const UID = "9df40fa8-fd1b-4710-9bd2-5000d5f3f5ed";
const fd = (o: Record<string, string>) => ({ get: (k: string) => (k in o ? o[k] : null) });
const base = { userId: UID, roleCode: "pharmacist", scopeType: "PROVINCE" };

describe("pakistanDayStart", () => {
  it("is midnight in Pakistan time (19:00 UTC the day before)", () => {
    expect(pakistanDayStart("2026-11-15")?.toISOString()).toBe("2026-11-14T19:00:00.000Z");
  });
  it("rejects bad shapes and dates that do not exist", () => {
    for (const v of ["", "15-11-2026", "2026-11-5", "2026-02-31", "2026-13-01", "abc"]) expect(pakistanDayStart(v)).toBeNull();
  });
});

describe("parseAssignForm", () => {
  it("accepts a province assignment, trims and upper-cases the role code, and defaults the dates", () => {
    const r = parseAssignForm(fd({ ...base, roleCode: "  pharmacist " }));
    expect(r).toEqual({ ok: true, value: { userId: UID, roleCode: "PHARMACIST", scopeType: "PROVINCE", hospitalSlug: null, validFrom: undefined, validTo: null, reasonCode: null } });
  });
  it("needs a hospital slug for hospital scope, and ignores a slug for province scope", () => {
    const missing = parseAssignForm(fd({ ...base, scopeType: "HOSPITAL" }));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(Object.keys(missing.fieldErrors)).toEqual(["hospitalSlug"]);
    const ok = parseAssignForm(fd({ ...base, scopeType: "HOSPITAL", hospitalSlug: " lrh " }));
    expect(ok.ok && ok.value.hospitalSlug).toBe("lrh");
    const prov = parseAssignForm(fd({ ...base, hospitalSlug: "lrh" }));
    expect(prov.ok && prov.value.hospitalSlug).toBeNull();
  });
  it("never reads a hospital id from the form", () => {
    const r = parseAssignForm(fd({ ...base, scopeType: "HOSPITAL", hospitalSlug: "lrh", hospitalId: "11111111-1111-1111-1111-111111111111" }));
    expect(JSON.stringify(r)).not.toContain("11111111");
  });
  it("includes the last day: the stored end is the start of the next day", () => {
    const r = parseAssignForm(fd({ ...base, validFrom: "2026-11-15", validTo: "2026-11-15" }));
    expect(r.ok && r.value.validFrom?.toISOString()).toBe("2026-11-14T19:00:00.000Z");
    expect(r.ok && r.value.validTo?.toISOString()).toBe("2026-11-15T19:00:00.000Z");
  });
  it("rejects a last day before the first day, bad dates, a bad user id, scope and role code", () => {
    const r = parseAssignForm(fd({ userId: "nope", roleCode: "x", scopeType: "GALAXY", validFrom: "2026-11-15", validTo: "2026-11-10" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort(compareAsText)).toEqual(["roleCode", "scopeType", "userId", "validTo"]);
    const bad = parseAssignForm(fd({ ...base, validFrom: "2026-02-31", validTo: "soon" }));
    if (!bad.ok) expect(Object.keys(bad.fieldErrors).sort(compareAsText)).toEqual(["validFrom", "validTo"]);
    else throw new Error("expected failure");
  });
  it("passes a reason code through for the command to validate", () => {
    const r = parseAssignForm(fd({ ...base, reasonCode: " NEW_HIRE " }));
    expect(r.ok && r.value.reasonCode).toBe("NEW_HIRE");
  });
  it("accepts DISTRICT as nothing: it is not a choice on this form (D-14)", () => {
    expect(parseAssignForm(fd({ ...base, scopeType: "DISTRICT" })).ok).toBe(false);
  });
});

describe("display rules", () => {
  const now = new Date("2026-11-14T10:00:00Z");
  const row = (o: Partial<{ status: string; isCurrent: boolean; validFrom: Date; validTo: Date | null }>) => ({ status: "ACTIVE", isCurrent: true, validFrom: new Date("2026-01-01T00:00:00Z"), validTo: null, ...o });
  it("labels each state", () => {
    expect(assignmentStatus(row({}), now)).toEqual({ label: "In force", tone: "ok" });
    expect(assignmentStatus(row({ status: "REVOKED", isCurrent: false }), now).label).toBe("Revoked");
    expect(assignmentStatus(row({ status: "EXPIRED", isCurrent: false }), now).label).toBe("Expired");
    expect(assignmentStatus(row({ status: "PENDING", isCurrent: false }), now).label).toBe("Pending");
    expect(assignmentStatus(row({ isCurrent: false, validFrom: new Date("2026-12-01T00:00:00Z") }), now).label).toBe("Starts later");
    expect(assignmentStatus(row({ isCurrent: false, validTo: new Date("2026-11-01T00:00:00Z") }), now).label).toBe("Ended");
    expect(assignmentStatus(row({ isCurrent: false }), now).label).toBe("Not in force");
  });
  it("offers Revoke only for live assignments outside DISTRICT scope", () => {
    expect(canRevoke({ status: "ACTIVE", scopeType: "HOSPITAL" })).toBe(true);
    expect(canRevoke({ status: "PENDING", scopeType: "PROVINCE" })).toBe(true);
    expect(canRevoke({ status: "REVOKED", scopeType: "HOSPITAL" })).toBe(false);
    expect(canRevoke({ status: "EXPIRED", scopeType: "PROVINCE" })).toBe(false);
    expect(canRevoke({ status: "ACTIVE", scopeType: "DISTRICT" })).toBe(false);
  });
  it("shows a midnight end as the previous day, and a revoke time as its own day", () => {
    expect(formatEnds(null)).toBe("No end date");
    expect(formatEnds(new Date("2026-11-15T19:00:00.000Z"))).toBe(formatPakistanDate(new Date("2026-11-15T12:00:00Z")));
    expect(formatEnds(new Date("2026-11-14T10:30:00.000Z"))).toBe(formatPakistanDate(new Date("2026-11-14T10:30:00Z")));
  });
  it("recognises UUIDs", () => {
    expect(isUuidLike(UID)).toBe(true);
    expect(isUuidLike(UID.slice(1))).toBe(false);
    expect(isUuidLike(undefined)).toBe(false);
  });
});

describe("menu entry", () => {
  const item = NAV.flatMap((g) => g.items).find((i) => i.href === "/command/assignments");
  it("exists, is ready and is gated by role.assignment.manage", () => {
    expect(item).toMatchObject({ label: "Role assignments", permission: "role.assignment.manage", ready: true });
  });
  it("shows in the command centre only with the permission, and never inside a hospital workspace", () => {
    const labels = (path: string, codes: string[]) => workspaceNav(NAV, path, { command: codes, hospitals: { lrh: codes } }).flatMap((g) => g.items.map((i) => i.label));
    expect(labels("/command", ["role.assignment.manage"])).toContain("Role assignments");
    expect(labels("/command", [])).not.toContain("Role assignments");
    expect(labels("/app/lrh", ["role.assignment.manage"])).not.toContain("Role assignments");
  });
});
