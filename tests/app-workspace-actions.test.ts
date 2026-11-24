// Server actions of the command centre and the hospital workspace: hospitals, role assignments, staff accounts, sessions, deployments,
// patient recovery and clinic times. Thin wrappers: the M01/M02/M06 commands are faked; the form parsers and error mapping are the real ones.
import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));

const guards = {
  requireUser: vi.fn(async () => ({ userId: "u-1" })),
  requireCommandCentre: vi.fn(async () => {}),
  requireHospitalWorkspace: vi.fn(async (_slug: string) => ({ hospitalId: "h-1" })),
};
vi.mock("@/lib/session", () => ({ requireUser: () => guards.requireUser() }));
vi.mock("@/lib/workspaces", () => ({
  requireCommandCentre: () => guards.requireCommandCentre(),
  requireHospitalWorkspace: (slug: string) => guards.requireHospitalWorkspace(slug),
}));

const require_ = vi.fn(async (..._a: unknown[]) => {});
const transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn({ tx: true }));
const DEPS = { db: { transaction }, authorizer: { require: (...a: unknown[]) => require_(...a) } };
vi.mock("@/lib/identity", () => ({
  getCommandDeps: () => DEPS,
  requestContextFor: (user: unknown, hospitalId: string | null, correlationId: string) => ({ user, hospitalId, correlationId }),
}));
vi.mock("@/lib/staff-auth", () => ({ getRateLimiter: () => ({ limiter: true }) }));

const reg = { getHospitalBySlug: vi.fn(), createHospital: vi.fn(), updateHospitalProfile: vi.fn(), changeHospitalStatus: vi.fn() };
vi.mock("@/modules/hospital-registry", () => ({
  getHospitalBySlug: (...a: unknown[]) => reg.getHospitalBySlug(...a),
  createHospital: (...a: unknown[]) => reg.createHospital(...a),
  updateHospitalProfile: (...a: unknown[]) => reg.updateHospitalProfile(...a),
  changeHospitalStatus: (...a: unknown[]) => reg.changeHospitalStatus(...a),
}));

const iam = {
  assignRole: vi.fn(),
  revokeRoleAssignment: vi.fn(),
  revokeSessions: vi.fn(),
  deployStaff: vi.fn(),
  changeDeploymentStatus: vi.fn(),
  createStaffAccount: vi.fn(),
  issueAssistedRecovery: vi.fn(),
};
vi.mock("@/modules/identity-access", () => ({
  assignRole: (...a: unknown[]) => iam.assignRole(...a),
  revokeRoleAssignment: (...a: unknown[]) => iam.revokeRoleAssignment(...a),
  revokeSessions: (...a: unknown[]) => iam.revokeSessions(...a),
  deployStaff: (...a: unknown[]) => iam.deployStaff(...a),
  changeDeploymentStatus: (...a: unknown[]) => iam.changeDeploymentStatus(...a),
  createStaffAccount: (...a: unknown[]) => iam.createStaffAccount(...a),
  issueAssistedRecovery: (...a: unknown[]) => iam.issueAssistedRecovery(...a),
  createArgon2Hasher: () => ({ hasher: true }),
  loadInvitePolicy: () => ({ invite: true }),
  loadStaffIdentityKeys: () => ({ keys: true }),
  loadPatientAuthPolicy: () => ({ patientPolicy: true }),
  isAssistedRecoveryReason: (v: string) => v === "LOST_PHONE",
}));

const listPatientSummaries = vi.fn();
vi.mock("@/modules/patient-identity", () => ({
  loadPatientProtectionKeys: () => ({ protection: true }),
  listPatientSummaries: (...a: unknown[]) => listPatientSummaries(...a),
}));

const { ClinicTimesNeedConfirmationError } = vi.hoisted(() => ({
  ClinicTimesNeedConfirmationError: class extends Error {
    constructor(readonly affected: { patientId: string; scheduledStartAt: string }[], readonly digest: string) {
      super("needs confirmation");
    }
  },
}));
const setDoctorWeeklySchedule = vi.fn();
vi.mock("@/modules/opd-scheduling", () => ({ ClinicTimesNeedConfirmationError, setDoctorWeeklySchedule: (...a: unknown[]) => setDoctorWeeklySchedule(...a) }));
vi.mock("@/lib/clinic-schedule-server", () => ({ getScheduleDeps: () => ({ db: { transaction }, slotPolicy: { utcOffsetMinutes: 300 } }) }));

import { changeStatusAction, createHospitalAction, updateHospitalAction } from "../src/app/(portal)/command/hospitals/actions";
import { assignRoleAction, revokeAssignmentAction } from "../src/app/(portal)/command/assignments/actions";
import { revokeSessionsAction } from "../src/app/(portal)/command/sessions/actions";
import { createStaffAccountAction } from "../src/app/(portal)/command/users/new/actions";
import { revokeHospitalSessionsAction } from "../src/app/(portal)/app/[hospitalSlug]/sessions/actions";
import { deployStaffAction, deploymentStatusAction } from "../src/app/(portal)/app/[hospitalSlug]/deployments/actions";
import { issueRecoveryAction } from "../src/app/(portal)/app/[hospitalSlug]/patient-recovery/actions";
import { saveClinicTimesAction } from "../src/app/(portal)/app/[hospitalSlug]/clinic-schedule/actions";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const UUID = "123e4567-e89b-42d3-a456-426614174000";
const fail = (r: unknown) => (r as { ok: false; error: { code: string; message: string; fieldErrors?: Record<string, string[]> } }).error;
const ok = (r: unknown) => (r as { ok: true; data: unknown }).data;

beforeEach(() => {
  vi.clearAllMocks();
  guards.requireUser.mockResolvedValue({ userId: "u-1" });
  guards.requireHospitalWorkspace.mockResolvedValue({ hospitalId: "h-1" });
  transaction.mockImplementation(async (fn) => fn({ tx: true }));
  reg.getHospitalBySlug.mockResolvedValue({ hospitalId: "h-9", status: "ACTIVE" });
});

describe("hospital actions (command centre)", () => {
  it("createHospitalAction passes trimmed values, fixes the province scope server-side and refreshes the list", async () => {
    reg.createHospital.mockResolvedValue({ hospitalId: "h-new" });
    const r = await createHospitalAction(null, form({ hospitalCode: " H1 ", slug: "h1", name: "Hospital One", tier: "DHQ", districtId: "d-1", address: " Main road " }));
    expect(ok(r)).toEqual({ hospitalId: "h-new" });
    expect(guards.requireCommandCentre).toHaveBeenCalled();
    expect(reg.createHospital).toHaveBeenCalledWith(DEPS, expect.objectContaining({ hospitalId: null }), expect.objectContaining({ hospitalCode: "H1", address: { line1: "Main road" } }));
    expect(revalidatePath).toHaveBeenCalledWith("/command/hospitals");
  });

  it("createHospitalAction sends no address when none was typed, and does not refresh after a failure", async () => {
    reg.createHospital.mockRejectedValue(new Error("db"));
    const r = await createHospitalAction(null, form({ hospitalCode: "H1" }));
    expect(fail(r).code).toBe("INTERNAL_ERROR");
    expect(reg.createHospital.mock.calls[0]![2].address).toBeNull();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("updateHospitalAction checks permission at province level, looks the hospital up by slug and refreshes both pages", async () => {
    reg.updateHospitalProfile.mockResolvedValue({ updated: true });
    const r = await updateHospitalAction(null, form({ slug: "h1", name: "N", tier: "DHQ", districtId: "d-1", address: "Road" }));
    expect(ok(r)).toEqual({ updated: true });
    expect(require_).toHaveBeenCalledWith(expect.anything(), "hospital.registry.update", { type: "PROVINCE" });
    expect(reg.updateHospitalProfile).toHaveBeenCalledWith(DEPS, expect.anything(), expect.objectContaining({ hospitalId: "h-9", address: { line1: "Road" } }));
    expect(revalidatePath).toHaveBeenCalledWith("/command/hospitals");
    expect(revalidatePath).toHaveBeenCalledWith("/command/hospitals/h1");
  });

  it("updateHospitalAction leaves the address out when empty, and reports an unknown hospital as a validation failure", async () => {
    reg.updateHospitalProfile.mockResolvedValue({});
    await updateHospitalAction(null, form({ slug: "h1", name: "N" }));
    expect(reg.updateHospitalProfile.mock.calls[0]![2]).not.toHaveProperty("address");
    reg.getHospitalBySlug.mockResolvedValue(null);
    const r = await updateHospitalAction(null, form({ slug: "nope" }));
    expect(fail(r).code).toBe("VALIDATION_ERROR");
    expect(reg.updateHospitalProfile).toHaveBeenCalledTimes(1);
  });

  it("updateHospitalAction stops when the permission check refuses", async () => {
    require_.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "FORBIDDEN" }));
    const r = await updateHospitalAction(null, form({ slug: "h1" }));
    expect(r && "ok" in r && r.ok).toBe(false);
    expect(reg.getHospitalBySlug).not.toHaveBeenCalled();
  });

  it("changeStatusAction sends the new status and an optional reason", async () => {
    reg.changeHospitalStatus.mockResolvedValue({ status: "SUSPENDED" });
    await changeStatusAction(null, form({ slug: "h1", to: "SUSPENDED", reasonCode: "AUDIT" }));
    expect(reg.changeHospitalStatus).toHaveBeenCalledWith(DEPS, expect.anything(), { hospitalId: "h-9", to: "SUSPENDED", reasonCode: "AUDIT" });
    await changeStatusAction(null, form({ slug: "h1", to: "ACTIVE" }));
    expect(reg.changeHospitalStatus.mock.calls[1]![2].reasonCode).toBeUndefined();
    expect(revalidatePath).toHaveBeenCalledWith("/command/hospitals/h1");
  });

  it("changeStatusAction fails for an unknown hospital without changing anything", async () => {
    reg.getHospitalBySlug.mockResolvedValue(null);
    expect(fail(await changeStatusAction(null, form({ slug: "nope", to: "ACTIVE" }))).code).toBe("VALIDATION_ERROR");
    expect(reg.changeHospitalStatus).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("role assignment actions", () => {
  const province = { userId: UUID, roleCode: "hospital_admin", scopeType: "PROVINCE" };

  it("rejects a badly filled form with field errors and calls no command", async () => {
    const r = await assignRoleAction(null, form({ userId: "x", roleCode: "!", scopeType: "?" }));
    expect(fail(r).code).toBe("VALIDATION_ERROR");
    expect(fail(r).fieldErrors).toBeDefined();
    expect(iam.assignRole).not.toHaveBeenCalled();
  });

  it("assigns at province scope and refreshes the list", async () => {
    iam.assignRole.mockResolvedValue({ assignmentId: "a-1" });
    const r = await assignRoleAction(null, form(province));
    expect(ok(r)).toEqual({ assignmentId: "a-1" });
    expect(iam.assignRole).toHaveBeenCalledWith(DEPS, expect.anything(), expect.objectContaining({ userId: UUID, roleCode: "HOSPITAL_ADMIN", scope: { type: "PROVINCE" } }));
    expect(revalidatePath).toHaveBeenCalledWith("/command/assignments");
  });

  it("assigns at hospital scope only after the province-level permission check, looking the hospital up by slug", async () => {
    iam.assignRole.mockResolvedValue({});
    await assignRoleAction(null, form({ ...province, scopeType: "HOSPITAL", hospitalSlug: "h1" }));
    expect(require_).toHaveBeenCalledWith(expect.anything(), "role.assignment.manage", { type: "PROVINCE" });
    expect(iam.assignRole.mock.calls[0]![2].scope).toEqual({ type: "HOSPITAL", hospitalId: "h-9" });
  });

  it("answers the same way for an unknown and a retired hospital", async () => {
    reg.getHospitalBySlug.mockResolvedValueOnce(null);
    const unknown = await assignRoleAction(null, form({ ...province, scopeType: "HOSPITAL", hospitalSlug: "nope" }));
    reg.getHospitalBySlug.mockResolvedValueOnce({ hospitalId: "h-2", status: "RETIRED" });
    const retired = await assignRoleAction(null, form({ ...province, scopeType: "HOSPITAL", hospitalSlug: "old" }));
    expect(fail(unknown)).toEqual(expect.objectContaining({ code: "VALIDATION_ERROR", message: fail(retired).message }));
    expect(iam.assignRole).not.toHaveBeenCalled();
  });

  it("does not look up any hospital for someone without the province permission", async () => {
    require_.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "FORBIDDEN" }));
    await assignRoleAction(null, form({ ...province, scopeType: "HOSPITAL", hospitalSlug: "h1" }));
    expect(reg.getHospitalBySlug).not.toHaveBeenCalled();
  });

  it("revokes by assignment id with an optional reason", async () => {
    iam.revokeRoleAssignment.mockResolvedValue({ revoked: true });
    await revokeAssignmentAction(null, form({ assignmentId: UUID, reasonCode: " LEFT " }));
    expect(iam.revokeRoleAssignment).toHaveBeenCalledWith(DEPS, expect.anything(), { assignmentId: UUID, reasonCode: "LEFT" });
    await revokeAssignmentAction(null, form({ assignmentId: UUID }));
    expect(iam.revokeRoleAssignment.mock.calls[1]![2].reasonCode).toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith("/command/assignments");
  });

  it("refuses an assignment id that is not a UUID", async () => {
    const r = await revokeAssignmentAction(null, form({ assignmentId: "1; drop table" }));
    expect(fail(r).fieldErrors?.assignmentId).toBeDefined();
    expect(iam.revokeRoleAssignment).not.toHaveBeenCalled();
  });
});

describe("create staff account action", () => {
  it("returns field errors for a bad form without calling the command", async () => {
    const r = await createStaffAccountAction(null, form({ fullName: "", email: "nope", cnic: "1" }));
    expect(Object.keys(fail(r).fieldErrors ?? {})).toEqual(expect.arrayContaining(["fullName", "email", "cnic"]));
    expect(iam.createStaffAccount).not.toHaveBeenCalled();
  });

  it("creates the account at province scope from the cleaned-up form values", async () => {
    iam.createStaffAccount.mockResolvedValue({ userId: "u-2" });
    const r = await createStaffAccountAction(null, form({ fullName: "  Ayesha   Khan ", email: "Ayesha@Example.com", cnic: "12345-1234567-1" }));
    expect(ok(r)).toEqual({ userId: "u-2" });
    expect(iam.createStaffAccount.mock.calls[0]![2]).toEqual({ fullName: "Ayesha Khan", email: "ayesha@example.com", cnic: "12345-1234567-1", scope: { type: "PROVINCE" } });
  });
});

describe("revoke sessions actions", () => {
  it("province: refuses a user id that is not a UUID", async () => {
    expect(fail(await revokeSessionsAction(null, form({ userId: "abc" }))).code).toBe("VALIDATION_ERROR");
    expect(iam.revokeSessions).not.toHaveBeenCalled();
  });

  it("province: revokes at province scope and refreshes the page", async () => {
    iam.revokeSessions.mockResolvedValue({ revoked: 2 });
    await revokeSessionsAction(null, form({ userId: UUID, reasonCode: "LOST_DEVICE" }));
    expect(iam.revokeSessions).toHaveBeenCalledWith(DEPS, expect.anything(), { userId: UUID, scope: { type: "PROVINCE" }, reasonCode: "LOST_DEVICE" });
    expect(revalidatePath).toHaveBeenCalledWith("/command/sessions");
    await revokeSessionsAction(null, form({ userId: UUID }));
    expect(iam.revokeSessions.mock.calls[1]![2].reasonCode).toBeNull();
  });

  it("hospital: takes the hospital from the guarded slug, never from the form", async () => {
    iam.revokeSessions.mockResolvedValue({ revoked: 1 });
    await revokeHospitalSessionsAction(null, form({ hospital: "h1", userId: UUID, hospitalId: "other" }));
    expect(guards.requireHospitalWorkspace).toHaveBeenCalledWith("h1");
    expect(iam.revokeSessions.mock.calls[0]![2]).toEqual({ userId: UUID, scope: { type: "HOSPITAL", hospitalId: "h-1" }, reasonCode: null });
    expect(revalidatePath).toHaveBeenCalledWith("/app/h1/sessions");
  });

  it("hospital: refuses a user id that is not a UUID", async () => {
    expect(fail(await revokeHospitalSessionsAction(null, form({ hospital: "h1", userId: "abc" }))).code).toBe("VALIDATION_ERROR");
    expect(iam.revokeSessions).not.toHaveBeenCalled();
  });
});

describe("deployment actions (hospital workspace)", () => {
  it("deploys with the guarded hospital and a Pakistan-time start day when none is given", async () => {
    iam.deployStaff.mockResolvedValue({ deploymentId: "d-1" });
    await deployStaffAction(null, form({ hospital: "h1", userId: UUID, jobTitleCode: "DOCTOR" }));
    const input = iam.deployStaff.mock.calls[0]![2];
    expect(input).toMatchObject({ hospitalId: "h-1", userId: UUID, jobTitleCode: "DOCTOR", effectiveTo: null });
    expect(input.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(revalidatePath).toHaveBeenCalledWith("/app/h1/deployments");
  });

  it("deploys with the dates that were typed", async () => {
    iam.deployStaff.mockResolvedValue({});
    await deployStaffAction(null, form({ hospital: "h1", effectiveFrom: "2026-12-01", effectiveTo: "2027-01-01" }));
    expect(iam.deployStaff.mock.calls[0]![2]).toMatchObject({ effectiveFrom: "2026-12-01", effectiveTo: "2027-01-01" });
  });

  it("does not refresh the page when the command fails", async () => {
    iam.deployStaff.mockRejectedValue(new Error("db"));
    expect(fail(await deployStaffAction(null, form({ hospital: "h1" }))).code).toBe("INTERNAL_ERROR");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("changes a deployment's status and passes today's date", async () => {
    iam.changeDeploymentStatus.mockResolvedValue({ status: "ENDED" });
    await deploymentStatusAction(null, form({ hospital: "h1", id: "d-1", status: "ENDED" }));
    expect(iam.changeDeploymentStatus.mock.calls[0]![2]).toMatchObject({ hospitalId: "h-1", staffDeploymentId: "d-1", status: "ENDED", today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(revalidatePath).toHaveBeenCalledWith("/app/h1/deployments");
  });
});

describe("issueRecoveryAction (assisted patient recovery)", () => {
  const good = { hospitalSlug: "h1", cnic: "1234512345671", reasonCode: "LOST_PHONE", identityChecked: "yes" };

  it("needs a valid reason and the identity-check box before anything is issued", async () => {
    const r = await issueRecoveryAction(null, form({ hospitalSlug: "h1", cnic: "1", reasonCode: "NOPE" }));
    expect(Object.keys(fail(r).fieldErrors ?? {})).toEqual(expect.arrayContaining(["reasonCode", "identityChecked"]));
    expect(iam.issueAssistedRecovery).not.toHaveBeenCalled();
  });

  it("returns the one-time code and its expiry as text", async () => {
    iam.issueAssistedRecovery.mockResolvedValue({ ok: true, code: "ABC123", expiresAt: new Date("2026-11-22T10:00:00Z") });
    const r = await issueRecoveryAction(null, form(good));
    expect(ok(r)).toEqual({ code: "ABC123", expiresAt: "2026-11-22T10:00:00.000Z" });
    expect(guards.requireHospitalWorkspace).toHaveBeenCalledWith("h1");
    expect(iam.issueAssistedRecovery.mock.calls[0]![2]).toEqual({ cnic: "1234512345671", reasonCode: "LOST_PHONE", identityChecked: true });
  });

  it("tells the staff member when too many codes were issued, and gives the same words for any other refusal", async () => {
    iam.issueAssistedRecovery.mockResolvedValue({ ok: false, code: "RATE_LIMITED" });
    expect(fail(await issueRecoveryAction(null, form(good))).fieldErrors?.cnic?.[0]).toMatch(/Too many codes/);
    iam.issueAssistedRecovery.mockResolvedValue({ ok: false, code: "NOT_ELIGIBLE" });
    expect(fail(await issueRecoveryAction(null, form(good))).fieldErrors?.cnic?.[0]).toMatch(/no active patient portal account/);
  });
});

describe("saveClinicTimesAction", () => {
  const base = { hospital: "h1", deployment: "dep-1", d1_1_start: "09:00", d1_1_end: "12:00" };

  it("saves the typed sessions and refreshes the list and the doctor's page", async () => {
    setDoctorWeeklySchedule.mockResolvedValue({ sessions: 1, flaggedAppointments: 0 });
    const r = await saveClinicTimesAction(null, form({ ...base, effectiveFrom: "2026-12-01" }));
    expect(ok(r)).toEqual({ status: "saved", sessions: 1, flagged: 0 });
    expect(setDoctorWeeklySchedule.mock.calls[0]![2]).toEqual({
      hospitalId: "h-1", staffDeploymentId: "dep-1", effectiveFrom: "2026-12-01", sessions: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }], confirmOutside: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/app/h1/clinic-schedule");
    expect(revalidatePath).toHaveBeenCalledWith("/app/h1/clinic-schedule/dep-1");
  });

  it("rejects a session with only one time and saves nothing", async () => {
    const r = await saveClinicTimesAction(null, form({ hospital: "h1", deployment: "dep-1", d2_1_start: "09:00" }));
    expect(fail(r).code).toBe("VALIDATION_ERROR");
    expect(Object.keys(fail(r).fieldErrors ?? {})[0]).toMatch(/Tuesday session 1/);
    expect(setDoctorWeeklySchedule).not.toHaveBeenCalled();
  });

  it("passes the confirmation digest back when the person confirmed the warning", async () => {
    setDoctorWeeklySchedule.mockResolvedValue({ sessions: 1, flaggedAppointments: 2 });
    await saveClinicTimesAction(null, form({ ...base, confirmOutside: "digest-1" }));
    expect(setDoctorWeeklySchedule.mock.calls[0]![2].confirmOutside).toBe("digest-1");
  });

  it("shows who is affected, with patient names, and saves nothing when confirmation is needed", async () => {
    setDoctorWeeklySchedule.mockRejectedValue(new ClinicTimesNeedConfirmationError([{ patientId: "p-1", scheduledStartAt: "2026-12-01T05:00:00.000Z" }, { patientId: "p-2", scheduledStartAt: "2026-12-02T06:30:00.000Z" }], "digest-1"));
    listPatientSummaries.mockResolvedValue([{ patientId: "p-1", fullName: "Ali Raza" }]);
    const r = await saveClinicTimesAction(null, form(base));
    expect(ok(r)).toEqual({
      status: "needs_confirmation", count: 2, digest: "digest-1", more: 0,
      shown: [{ day: "2026-12-01", time: "10:00", patient: "Ali Raza" }, { day: "2026-12-02", time: "11:30", patient: "Unknown patient" }],
    });
    expect(revalidatePath).toHaveBeenCalled(); // an ok result (the warning) still refreshes; nothing was saved
  });

  it("hides any other failure behind the fixed message", async () => {
    setDoctorWeeklySchedule.mockRejectedValue(new Error("db password"));
    const r = await saveClinicTimesAction(null, form(base));
    expect(fail(r).code).toBe("INTERNAL_ERROR");
    expect(fail(r).message).not.toContain("password");
  });
});
