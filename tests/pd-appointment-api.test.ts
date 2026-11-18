// PD-4: the appointment read routes (API-05, API-06) over STUBBED modules and a stubbed session: no database. Proves what the HTTP layer adds: the guard,
// the envelope, list parsing and whitelists, doctor_id -> deployment ids, names added once per page, the one 404, and that nothing from the request
// chooses the patient. The SQL is in pd-appointment and pd-appointment-constraints (database).
import { describe, expect, it, vi } from "vitest";
import { createAppointmentsHandlers } from "@/lib/patient-portal/appointments-handlers";
import { inclusiveDateRange } from "@/lib/patient-portal/date-range";
import { parseListQuery, RESOURCE_LISTS } from "@/lib/patient-portal/list-query";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";
import type { OwnAppointment } from "@/modules/opd-scheduling";

const AID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const HID = "11111111-1111-4111-8111-111111111111";
const DID = "22222222-2222-4222-8222-222222222222";
const DEP = "33333333-3333-4333-8333-333333333333";
const DOC = "44444444-4444-4444-8444-444444444444";
const A: OwnAppointment = {
  appointmentId: AID, status: "booked", scheduledAt: "2026-12-01T09:00:00.000Z", scheduledEndAt: null, reason: "Fever", cancelReason: null, cancelledAt: null,
  createdAt: "2026-11-01T00:00:00.000Z", hospitalId: HID, hospitalDepartmentId: DID, staffDeploymentId: DEP,
};
const VIEW = {
  id: AID, status: "booked", scheduledAt: "2026-12-01T09:00:00.000Z", scheduledEndAt: null, reason: "Fever", cancelReason: null, cancelledAt: null, createdAt: "2026-11-01T00:00:00.000Z",
  doctor: { id: DOC, fullName: "Dr Synthetic" }, department: { id: DID, name: "General Medicine" }, hospital: { id: HID, name: "Synthetic Hospital" },
};
const TOKENS: Record<string, string> = { "token.one": "patient-1", "token.two": "patient-2" };

type Fn = (...a: never[]) => unknown;
function setup(over: { list?: Fn; get?: Fn; deployments?: Fn; db?: unknown } = {}) {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = TOKENS[String(i.accessToken)];
    return patientId ? { ok: true as const, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const };
  });
  const listOwnAppointments = vi.fn<Fn>(over.list ?? (async () => ({ items: [A], total: 1 })));
  const getOwnAppointment = vi.fn<Fn>(over.get ?? (async () => A));
  const listDeploymentIdsForUser = vi.fn<Fn>(over.deployments ?? (async () => [DEP]));
  const listDoctorsByDeploymentIds = vi.fn<Fn>(async () => [{ staffDeploymentId: DEP, userId: DOC, fullName: "Dr Synthetic" }]);
  const getPlaceNames = vi.fn<Fn>(async () => ({ hospitals: [{ hospitalId: HID, name: "Synthetic Hospital" }], departments: [{ hospitalDepartmentId: DID, name: "General Medicine" }] }));
  const h = createAppointmentsHandlers({
    getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1",
    db: (over.db ?? { transaction: async (fn: (tx: never) => unknown) => fn({} as never) }) as never,
    commands: {
      listOwnAppointments: listOwnAppointments as never, getOwnAppointment: getOwnAppointment as never, listDeploymentIdsForUser: listDeploymentIdsForUser as never,
      listDoctorsByDeploymentIds: listDoctorsByDeploymentIds as never, getPlaceNames: getPlaceNames as never,
      bookOwnAppointment: vi.fn() as never, cancelOwnAppointment: vi.fn() as never, // PD-5: covered by pd-booking-api
    },
  });
  return { h, listOwnAppointments, getOwnAppointment, listDeploymentIdsForUser, listDoctorsByDeploymentIds, getPlaceNames, getCurrentPatient };
}
const auth = (t = "token.one") => ({ authorization: `Bearer ${t}` });
const get = (path = "", headers: Record<string, string> = auth()) => new Request(`https://x.test/api/patient/appointments${path}`, { headers });

describe("GET /api/patient/appointments (API-05)", () => {
  it("200 with the V1.2 list envelope: data, meta, names added, no patient id, idempotency key or deployment id", async () => {
    const { h } = setup();
    const r = await h.list(get());
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toEqual({ success: true, data: [VIEW], meta: { page: 1, limit: 10, total: 1, pages: 1 } });
    expect(JSON.stringify(body)).not.toMatch(/patientId|patient-1|idempotency|staffDeploymentId|hospitalDepartmentId/);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("defaults: page 1, limit 10, scheduled_at desc, no filters", async () => {
    const { h, listOwnAppointments } = setup();
    await h.list(get());
    expect(listOwnAppointments.mock.calls[0]![2]).toEqual({ sort: { field: "scheduled_at", direction: "desc" }, limit: 10, offset: 0 });
  });
  it("passes the whitelisted filters, sort and page; doctor_id becomes that doctor's deployment ids; a date-only `to` includes the whole UTC day", async () => {
    const { h, listOwnAppointments, listDeploymentIdsForUser } = setup({ deployments: async () => ["dep-a", "dep-b"] });
    await h.list(get(`?status=booked&doctor_id=${DOC}&from=2026-11-01&to=2026-11-16&sort=created_at:asc&page=3&limit=5`));
    expect(listDeploymentIdsForUser.mock.calls[0]![1]).toBe(DOC);
    expect(listOwnAppointments.mock.calls[0]![2]).toEqual({
      sort: { field: "created_at", direction: "asc" }, limit: 5, offset: 10, status: "booked", staffDeploymentIds: ["dep-a", "dep-b"],
      startFrom: new Date("2026-11-01T00:00:00.000Z"), startBefore: new Date("2026-11-17T00:00:00.000Z"),
    });
  });
  it("a doctor with no deployments passes an EMPTY list, which the module answers with nothing (not 'every doctor')", async () => {
    const { h, listOwnAppointments } = setup({ deployments: async () => [] });
    await h.list(get(`?doctor_id=${DOC}`));
    expect((listOwnAppointments.mock.calls[0]![2] as unknown as { staffDeploymentIds: string[] }).staffDeploymentIds).toEqual([]);
  });
  it("no doctor_id means the deployment lookup is not made", async () => {
    const { h, listDeploymentIdsForUser } = setup();
    await h.list(get("?status=cancelled"));
    expect(listDeploymentIdsForUser).not.toHaveBeenCalled();
  });
  it("names are looked up ONCE per page, not per row", async () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ ...A, appointmentId: `00000000-0000-4000-8000-00000000000${i}` }));
    const { h, listDoctorsByDeploymentIds, getPlaceNames } = setup({ list: async () => ({ items, total: 10 }) });
    const r = await h.list(get());
    expect((await r.json()).data).toHaveLength(10);
    expect(listDoctorsByDeploymentIds).toHaveBeenCalledTimes(1);
    expect(getPlaceNames).toHaveBeenCalledTimes(1);
  });
  it("an appointment with no doctor assigned, or a name that cannot be found, shows null for that part", async () => {
    const { h } = setup({ list: async () => ({ items: [{ ...A, staffDeploymentId: null }, { ...A, appointmentId: DEP, hospitalId: DEP, hospitalDepartmentId: DEP }], total: 2 }) });
    const data = (await (await h.list(get())).json()).data;
    expect(data[0].doctor).toBeNull();
    expect(data[1]).toMatchObject({ hospital: null, department: null });
  });
  it("an empty page is 200 with total 0 and pages 0", async () => {
    const { h } = setup({ list: async () => ({ items: [], total: 0 }) });
    expect(await (await h.list(get())).json()).toEqual({ success: true, data: [], meta: { page: 1, limit: 10, total: 0, pages: 0 } });
  });
  it("400 with field errors for an unknown sort, filter or parameter, limit 51, a bad status, a bad doctor id, a reversed range; the module is not called", async () => {
    const { h, listOwnAppointments } = setup();
    for (const qs of ["?sort=doctor:asc", "?sort=scheduled_at", "?sort=scheduled_at:up", "?type=x", "?limit=51", "?page=0", "?status=BOOKED", "?status=confirmed", "?doctor_id=1", "?doctor_id=a&doctor_id=b",
      "?from=2026-11-16&to=2026-11-01", "?from=2026-02-31", "?patient_id=patient-2", "?hospital_id=x"]) {
      const r = await h.list(get(qs));
      expect(r.status, qs).toBe(400);
      const b = await r.json();
      expect(b.success).toBe(false);
      expect(b.errors.length).toBeGreaterThan(0);
    }
    expect(listOwnAppointments).not.toHaveBeenCalled();
  });
  it("401 without a valid session, and the module is never called", async () => {
    const { h, listOwnAppointments } = setup();
    expect((await h.list(get("", {}))).status).toBe(401);
    expect((await h.list(get("", auth("nope")))).status).toBe(401);
    expect(listOwnAppointments).not.toHaveBeenCalled();
  });
  it("asks for the SESSION's patient whatever the headers or query say", async () => {
    const { h, listOwnAppointments } = setup();
    await h.list(get("", { ...auth(), "x-patient-id": "patient-2" }));
    expect(listOwnAppointments.mock.calls[0]![1]).toBe("patient-1");
    expect((await h.list(get("?patientId=patient-2"))).status).toBe(400);
  });
  it("a thrown error is a generic 500 with no detail", async () => {
    const r = await setup({ list: async () => { throw new Error("db down at 10.0.0.5 for +923001234567"); } }).h.list(get());
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/10\.0\.0\.5|923001234567|db down/);
  });
  it("the global limit is 100 per minute per IP: the 101st is a 429 with Retry-After", async () => {
    const { h } = setup();
    const req = () => new Request("https://x.test/api/patient/appointments", { headers: { ...auth(), "x-forwarded-for": "203.0.113.9" } });
    let last: Response | undefined;
    for (let i = 0; i < 101; i++) last = await h.list(req());
    expect(last!.status).toBe(429);
    expect(Number(last!.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});

describe("GET /api/patient/appointments/:id (API-06)", () => {
  it("200 with the appointment and no meta; the module gets the session patient and the path id", async () => {
    const { h, getOwnAppointment } = setup();
    const r = await h.get(get(`/${AID}`), AID);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, data: VIEW });
    expect(getOwnAppointment.mock.calls[0]!.slice(1)).toEqual(["patient-1", AID]);
  });
  it("another patient's id, a missing id and a malformed id give BYTE-IDENTICAL 404s", async () => {
    const texts: string[] = [];
    for (const [s, id] of [[setup({ get: async () => null }), AID], [setup({ get: async () => null }), "not-a-uuid"], [setup({ get: async () => null }), "../../profile"]] as const) {
      const r = await s.h.get(get(`/${id}`), id);
      expect(r.status).toBe(404);
      texts.push(await r.text());
    }
    expect(new Set(texts).size).toBe(1);
    expect(JSON.parse(texts[0]!)).toEqual({ success: false, message: "Not found.", errors: [], statusCode: 404 });
    expect(texts[0]).not.toContain(AID);
  });
  it("401 without a session; the module is not called", async () => {
    const { h, getOwnAppointment } = setup();
    expect((await h.get(get(`/${AID}`, {}), AID)).status).toBe(401);
    expect(getOwnAppointment).not.toHaveBeenCalled();
  });
  it("a thrown error is a generic 500 with no detail", async () => {
    const r = await setup({ get: async () => { throw new Error("SELECT failed for 3520212345671"); } }).h.get(get(`/${AID}`), AID);
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/SELECT|3520212345671/);
  });
});

describe("OPTIONS preflight", () => {
  it("an allowed origin gets CORS for GET only, no Origin gets a bare 204, any other origin gets 403", async () => {
    const { h } = setup();
    const ok = await h.options(new Request("https://x.test/api/patient/appointments", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Methods")).toContain("GET");
    expect(ok.headers.get("Access-Control-Allow-Methods")).not.toMatch(/PATCH/); // the collection takes GET and POST (PD-5); cancel is its own route
    expect((await h.options(new Request("https://x.test/api/patient/appointments", { method: "OPTIONS" }))).status).toBe(204);
    expect((await h.options(new Request("https://x.test/api/patient/appointments", { method: "OPTIONS", headers: { origin: "https://evil.example" } }))).status).toBe(403);
  });
});

describe("inclusiveDateRange", () => {
  const range = (qs: string) => { const p = new URLSearchParams(qs); const r = parseListQuery(p, RESOURCE_LISTS.appointments); if (!r.ok) throw new Error("bad"); return inclusiveDateRange(r.query, p); };
  it("nothing given gives no range", () => expect(range("")).toEqual({}));
  it("from only", () => expect(range("from=2026-11-01")).toEqual({ from: new Date("2026-11-01T00:00:00Z") }));
  it("a date-only to includes that whole UTC day", () => expect(range("to=2026-11-16")).toEqual({ before: new Date("2026-11-17T00:00:00Z") }));
  it("a to with a time includes that instant", () => expect(range("to=2026-11-16T10:00:00Z")).toEqual({ before: new Date("2026-11-16T10:00:00.001Z") }));
  it("a date-only to on the last day of the month rolls into the next month", () => expect(range("to=2026-12-31")).toEqual({ before: new Date("2027-01-01T00:00:00Z") }));
});
