// Workspace guards and the menu grants: what the signed-in person may open, resolved on the server. Modules are faked; no database needed.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", () => ({ cache: <T,>(fn: T) => fn }));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));

const iam = {
  getActiveAssignments: vi.fn(),
  resolveWorkspaceAccess: vi.fn(),
  roleNamesForHospital: vi.fn(),
  commandRoleNames: vi.fn(),
  canOpenHospital: vi.fn(),
  getGrantedPermissions: vi.fn(),
};
vi.mock("@/modules/identity-access", () => ({
  getActiveAssignments: (...a: unknown[]) => iam.getActiveAssignments(...a),
  resolveWorkspaceAccess: (...a: unknown[]) => iam.resolveWorkspaceAccess(...a),
  roleNamesForHospital: (...a: unknown[]) => iam.roleNamesForHospital(...a),
  commandRoleNames: (...a: unknown[]) => iam.commandRoleNames(...a),
  canOpenHospital: (...a: unknown[]) => iam.canOpenHospital(...a),
  getGrantedPermissions: (...a: unknown[]) => iam.getGrantedPermissions(...a),
}));
const reg = { getHospitalBySlug: vi.fn(), listHospitalsByIds: vi.fn() };
vi.mock("@/modules/hospital-registry", () => ({
  getHospitalBySlug: (...a: unknown[]) => reg.getHospitalBySlug(...a),
  listHospitalsByIds: (...a: unknown[]) => reg.listHospitalsByIds(...a),
}));
const transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn({ tx: true }));
vi.mock("@/shared/db", () => ({ getTxRunner: () => ({ transaction }) }));
vi.mock("../src/lib/session", () => ({ requireUser: async () => ({ userId: "u-1" }) }));
vi.mock("@/app/(portal)/shell/nav", () => ({ NAV: ["nav"], pickNavPermissions: (granted: string[]) => granted.filter((g) => g.startsWith("menu.")) }));

import { getNavGrants, getWorkspaces, requireCommandCentre, requireHospitalWorkspace } from "../src/lib/workspaces";

beforeEach(() => {
  vi.clearAllMocks();
  transaction.mockImplementation(async (fn) => fn({ tx: true }));
  iam.getActiveAssignments.mockResolvedValue([{ a: 1 }]);
  iam.roleNamesForHospital.mockReturnValue(["Hospital Admin"]);
  iam.commandRoleNames.mockReturnValue(["Province Admin"]);
});

describe("getWorkspaces", () => {
  it("lists the hospitals the person may open with their role names, and the command centre when they have it", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: ["h-1"], commandCentre: true });
    reg.listHospitalsByIds.mockResolvedValue([{ hospitalId: "h-1", slug: "h1", name: "One" }]);
    expect(await getWorkspaces()).toEqual({ hospitals: [{ hospitalId: "h-1", slug: "h1", name: "One", roleNames: ["Hospital Admin"] }], command: { roleNames: ["Province Admin"] } });
    expect(reg.listHospitalsByIds).toHaveBeenCalledWith({ tx: true }, ["h-1"]);
  });

  it("gives no command centre to a person without the assignment", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: [], commandCentre: false });
    reg.listHospitalsByIds.mockResolvedValue([]);
    expect(await getWorkspaces()).toEqual({ hospitals: [], command: null });
  });
});

describe("getNavGrants", () => {
  it("reads the menu permissions per workspace, from the person's own scopes", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: ["h-1"], commandCentre: true });
    reg.listHospitalsByIds.mockResolvedValue([{ hospitalId: "h-1", slug: "h1" }]);
    iam.getGrantedPermissions.mockImplementation(async (_d: unknown, _u: string, scope: { type: string }) => (scope.type === "PROVINCE" ? ["menu.command", "other"] : ["menu.hospital"]));
    expect(await getNavGrants()).toEqual({ command: ["menu.command"], hospitals: { h1: ["menu.hospital"] } });
    expect(iam.getGrantedPermissions).toHaveBeenCalledWith(expect.anything(), "u-1", { type: "HOSPITAL", hospitalId: "h-1" });
  });

  it("has no command menu for a person without the command centre", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: [], commandCentre: false });
    reg.listHospitalsByIds.mockResolvedValue([]);
    expect(await getNavGrants()).toEqual({ command: null, hospitals: {} });
    expect(iam.getGrantedPermissions).not.toHaveBeenCalled();
  });

  it("closes the menu (items needing a permission disappear) and logs when the lookup fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: ["h-1"], commandCentre: true });
    reg.listHospitalsByIds.mockResolvedValue([{ hospitalId: "h-1", slug: "h1" }]);
    iam.getGrantedPermissions.mockRejectedValue(new Error("db down"));
    expect(await getNavGrants()).toEqual({ command: [], hospitals: { h1: [] } });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("requireHospitalWorkspace", () => {
  it("returns the hospital with the person's role names", async () => {
    reg.getHospitalBySlug.mockResolvedValue({ hospitalId: "h-1", status: "ACTIVE", slug: "h1" });
    iam.canOpenHospital.mockReturnValue(true);
    expect(await requireHospitalWorkspace("h1")).toEqual({ hospitalId: "h-1", status: "ACTIVE", slug: "h1", roleNames: ["Hospital Admin"] });
  });

  it.each([
    ["an unknown slug", null, true],
    ["a retired hospital", { hospitalId: "h-1", status: "RETIRED" }, true],
    ["a hospital the person is not assigned to", { hospitalId: "h-1", status: "ACTIVE" }, false],
  ])("gives the same 404 for %s", async (_name, hospital, canOpen) => {
    reg.getHospitalBySlug.mockResolvedValue(hospital);
    iam.canOpenHospital.mockReturnValue(canOpen);
    await expect(requireHospitalWorkspace("x")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("requireCommandCentre", () => {
  it("returns the person's command roles", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: [], commandCentre: true });
    reg.listHospitalsByIds.mockResolvedValue([]);
    expect(await requireCommandCentre()).toEqual({ roleNames: ["Province Admin"] });
  });

  it("gives a 404 without a command assignment", async () => {
    iam.resolveWorkspaceAccess.mockReturnValue({ hospitalIds: [], commandCentre: false });
    reg.listHospitalsByIds.mockResolvedValue([]);
    await expect(requireCommandCentre()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
