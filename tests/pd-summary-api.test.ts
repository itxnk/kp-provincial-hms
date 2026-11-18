// PD-7: GET /api/patient/dashboard/summary (API-01) over STUBBED owner modules and a stubbed session: no database. Proves what the composition adds: the guard,
// the envelope without `meta`, the owners' totals used as counts, the next visit, the alerts, the names looked up once, that nothing from the request chooses
// the patient, and the same generic 500 when an owner fails. The SQL of each owner is proven in its own suites.
import { describe, expect, it, vi } from "vitest";
import { createSummaryHandlers, SUMMARY_ALERT_LIMIT } from "@/lib/patient-portal/summary-handlers";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";

const AID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const HID = "11111111-1111-4111-8111-111111111111";
const DEP = "22222222-2222-4222-8222-222222222222";
const SDEP = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-11-17T10:00:00.000Z");
const TOKENS: Record<string, string> = { "token.one": "patient-1", "token.two": "patient-2" };
type Fn = (...a: never[]) => unknown;

const APPT = { appointmentId: AID, status: "booked", scheduledAt: "2026-11-25T05:30:00.000Z", scheduledEndAt: null, reason: null, cancelReason: null, cancelledAt: null, createdAt: "2026-11-10T00:00:00.000Z", hospitalId: HID, hospitalDepartmentId: DEP, staffDeploymentId: SDEP };
const NOTE = (i: number) => ({ notificationId: `n${i}`, templateCode: "SYNTHETIC_NOTICE", title: null, body: null, payload: {}, isRead: false, readAt: null, createdAt: `2026-11-1${i}T08:00:00.000Z` });

function build(over: Partial<Record<"appts" | "notes" | "records" | "rx" | "doctors" | "places", Fn>> = {}) {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = TOKENS[String(i.accessToken)];
    return patientId ? { ok: true as const, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const };
  });
  const listOwnAppointments = vi.fn<Fn>(over.appts ?? (async () => ({ items: [APPT], total: 3 })));
  const listOwnNotifications = vi.fn<Fn>(over.notes ?? (async () => ({ items: [NOTE(1), NOTE(2)], total: 7 })));
  const listOwnRecords = vi.fn<Fn>(over.records ?? (async () => ({ items: [], total: 4 })));
  const listOwnPrescriptions = vi.fn<Fn>(over.rx ?? (async () => ({ items: [], total: 2 })));
  const listDoctorsByDeploymentIds = vi.fn<Fn>(over.doctors ?? (async () => [{ staffDeploymentId: SDEP, userId: "doc-1", fullName: "Dr Synthetic" }]));
  const getPlaceNames = vi.fn<Fn>(over.places ?? (async () => ({ hospitals: [{ hospitalId: HID, name: "Synthetic Hospital" }], departments: [{ hospitalDepartmentId: DEP, name: "Synthetic Dept" }] })));
  const h = createSummaryHandlers({
    getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1",
    db: { transaction: async (fn: (tx: never) => unknown) => fn({} as never) } as never, now: () => NOW,
    commands: { listOwnAppointments, listOwnNotifications, listOwnRecords, listOwnPrescriptions, listDoctorsByDeploymentIds, getPlaceNames } as never,
  });
  return { h, getCurrentPatient, listOwnAppointments, listOwnNotifications, listOwnRecords, listOwnPrescriptions, listDoctorsByDeploymentIds, getPlaceNames };
}
const auth = (t = "token.one") => ({ authorization: `Bearer ${t}` });
const req = (path = "", headers: Record<string, string> = auth()) => new Request(`https://x.test/api/patient/dashboard/summary${path}`, { headers });

describe("API-01 summary", () => {
  it("returns the V1.2 envelope without meta, with the owners' totals as counts", async () => {
    const t = build();
    const res = await t.h.get(req());
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.success).toBe(true);
    expect("meta" in j).toBe(false);
    expect(j.data.stats).toEqual({ upcomingAppointments: 3, unreadNotifications: 7, records: 4, prescriptions: 2 });
  });
  it("next visit is the earliest booked appointment not yet started, with names", async () => {
    const t = build();
    const j = await (await t.h.get(req())).json();
    expect(j.data.nextVisit).toEqual({ id: AID, status: "booked", scheduledAt: APPT.scheduledAt, doctorName: "Dr Synthetic", departmentName: "Synthetic Dept", hospitalName: "Synthetic Hospital" });
    const q = t.listOwnAppointments.mock.calls[0] as unknown as [unknown, string, { status: string; startFrom: Date; sort: unknown; limit: number }];
    expect(q[1]).toBe("patient-1");
    expect(q[2]).toMatchObject({ status: "booked", sort: { field: "scheduled_at", direction: "asc" }, limit: 1 });
    expect(q[2].startFrom).toEqual(NOW);
    expect(t.listDoctorsByDeploymentIds).toHaveBeenCalledTimes(1);
    expect(t.getPlaceNames).toHaveBeenCalledTimes(1);
  });
  it("no upcoming appointment: nextVisit null and no name lookups", async () => {
    const t = build({ appts: async () => ({ items: [], total: 0 }) });
    const j = await (await t.h.get(req())).json();
    expect(j.data.nextVisit).toBe(null);
    expect(j.data.stats.upcomingAppointments).toBe(0);
    expect(t.listDoctorsByDeploymentIds).not.toHaveBeenCalled();
    expect(t.getPlaceNames).not.toHaveBeenCalled();
  });
  it("a name that cannot be found is null, not an error", async () => {
    const t = build({ doctors: async () => [], places: async () => ({ hospitals: [], departments: [] }) });
    const j = await (await t.h.get(req())).json();
    expect(j.data.nextVisit).toMatchObject({ id: AID, doctorName: null, departmentName: null, hospitalName: null });
  });
  it("an appointment with no doctor assigned skips the doctor lookup", async () => {
    const t = build({ appts: async () => ({ items: [{ ...APPT, staffDeploymentId: null }], total: 1 }) });
    const j = await (await t.h.get(req())).json();
    expect(j.data.nextVisit.doctorName).toBe(null);
    expect(t.listDoctorsByDeploymentIds).not.toHaveBeenCalled();
  });
  it("alerts are the latest unread notifications (newest first), id and date real, wording null until approved", async () => {
    const t = build();
    const j = await (await t.h.get(req())).json();
    expect(j.data.alerts).toEqual([{ id: "n1", title: null, body: null, createdAt: NOTE(1).createdAt }, { id: "n2", title: null, body: null, createdAt: NOTE(2).createdAt }]);
    const q = t.listOwnNotifications.mock.calls[0] as unknown as [unknown, string, { isRead: boolean; sort: unknown; limit: number }];
    expect(q[2]).toMatchObject({ isRead: false, sort: { field: "created_at", direction: "desc" }, limit: SUMMARY_ALERT_LIMIT });
  });
  it("records and prescriptions are asked for one row only (the count is the total)", async () => {
    const t = build();
    await t.h.get(req());
    expect((t.listOwnRecords.mock.calls[0] as unknown as [unknown, string, { limit: number }])[2].limit).toBe(1);
    expect((t.listOwnPrescriptions.mock.calls[0] as unknown as [unknown, string, { limit: number }])[2].limit).toBe(1);
  });
  it("every owner is called with the session's patient id; the query string never chooses the patient", async () => {
    const t = build();
    await t.h.get(req("?patient_id=patient-2&patientId=patient-2&hospital_id=x"));
    for (const m of [t.listOwnAppointments, t.listOwnNotifications, t.listOwnRecords, t.listOwnPrescriptions]) {
      expect((m.mock.calls[0] as unknown as [unknown, string])[1]).toBe("patient-1");
    }
  });
});

describe("API-01 guard and failures", () => {
  it("no token, a bad token and a non-bearer header are the same 401 and call no owner", async () => {
    const t = build();
    const bodies: string[] = [];
    for (const headers of [{}, auth("nope"), { authorization: "Basic abc" }]) {
      const res = await t.h.get(req("", headers));
      expect(res.status).toBe(401);
      bodies.push(await res.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(t.listOwnAppointments).not.toHaveBeenCalled();
    expect(t.listOwnNotifications).not.toHaveBeenCalled();
  });
  it("an owner failure is the generic 500 and leaks nothing", async () => {
    const t = build({ rx: async () => { throw new Error("secret detail 3520212345671"); } });
    const res = await t.h.get(req());
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("secret");
    expect(text).not.toContain("3520212345671");
  });
  it("two patients get their own numbers (the stub answers by patient id)", async () => {
    const t = build({ records: async (...a: never[]) => ({ items: [], total: (a as unknown as [unknown, string])[1] === "patient-1" ? 4 : 9 }) });
    expect((await (await t.h.get(req("", auth("token.one")))).json()).data.stats.records).toBe(4);
    expect((await (await t.h.get(req("", auth("token.two")))).json()).data.stats.records).toBe(9);
  });
  it("preflight allows GET only; a foreign origin is refused", async () => {
    const t = build();
    const ok = await t.h.options(new Request("https://x.test/api/patient/dashboard/summary", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-methods")).toBe("GET, OPTIONS");
    const bad = await t.h.options(new Request("https://x.test/api/patient/dashboard/summary", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
  });
});
