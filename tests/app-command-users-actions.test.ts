// C-8: the "reset a colleague's authenticator" form action. The command, the session and the guards are faked.
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const resetStaffMfa = vi.fn();
vi.mock("@/modules/identity-access", () => ({ resetStaffMfa: (...a: unknown[]) => resetStaffMfa(...a) }));

const USER = { id: "admin-1" };
const requireCommandCentre = vi.fn(async () => {});
const requireUser = vi.fn(async () => USER);
vi.mock("@/lib/workspaces", () => ({ requireCommandCentre: () => requireCommandCentre() }));
vi.mock("@/lib/session", () => ({ requireUser: () => requireUser() }));

const requestContextFor = vi.fn((_u: unknown, _h: unknown, correlationId: string) => ({ ctx: true, correlationId }));
vi.mock("@/lib/identity", () => ({ getCommandDeps: () => ({ deps: true }), requestContextFor: (u: unknown, h: unknown, c: string) => requestContextFor(u, h, c) }));

import { resetMfaAction } from "../src/app/(portal)/command/users/actions";

const UID = "7c0f5a52-3f5c-4c1e-9d3b-0a5b6a4f1a11";
const form = (userId?: string) => {
  const fd = new FormData();
  if (userId !== undefined) fd.set("userId", userId);
  return fd;
};

beforeEach(() => {
  for (const m of [redirect, resetStaffMfa, requireCommandCentre, requireUser, requestContextFor]) m.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resetMfaAction", () => {
  it("resets for the whole province with the DEVICE_LOST reason and reports success", async () => {
    resetStaffMfa.mockResolvedValue(undefined);
    await expect(resetMfaAction(form(`  ${UID}  `))).rejects.toThrow("NEXT_REDIRECT:/command/users?mfa=reset");
    expect(resetStaffMfa).toHaveBeenCalledWith({ deps: true }, expect.objectContaining({ ctx: true }), { userId: UID, scope: { type: "PROVINCE" }, reasonCode: "DEVICE_LOST" });
    expect(requestContextFor).toHaveBeenCalledWith(USER, null, expect.any(String));
  });

  it("refuses an id that is not a UUID without calling the command", async () => {
    await expect(resetMfaAction(form("not-a-uuid"))).rejects.toThrow("NEXT_REDIRECT:/command/users?mfa=error");
    expect(resetStaffMfa).not.toHaveBeenCalled();
  });

  it("refuses a missing id the same way", async () => {
    await expect(resetMfaAction(form())).rejects.toThrow("NEXT_REDIRECT:/command/users?mfa=error");
    expect(resetStaffMfa).not.toHaveBeenCalled();
  });

  it("a command that throws is reported as an error, never as a crash", async () => {
    resetStaffMfa.mockRejectedValue(new Error("db down"));
    await expect(resetMfaAction(form(UID))).rejects.toThrow("NEXT_REDIRECT:/command/users?mfa=error");
  });

  it("checks the Command Centre guard first: a refusal stops everything", async () => {
    requireCommandCentre.mockRejectedValueOnce(new Error("NEXT_REDIRECT:/access-denied"));
    await expect(resetMfaAction(form(UID))).rejects.toThrow("NEXT_REDIRECT:/access-denied");
    expect(requireUser).not.toHaveBeenCalled();
    expect(resetStaffMfa).not.toHaveBeenCalled();
  });
});
