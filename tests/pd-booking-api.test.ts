// PD-5 HTTP layer over STUBBED commands and a stubbed session: no database. Proves what the HTTP layer adds for POST /appointments (API-06) and
// PATCH /appointments/:id/cancel (API-07): guard, per-patient limits, body and header handling, the fixed 409 messages, 201 vs 200, and that nothing
// from the request chooses the patient. The rules are in pd-booking-rules, the SQL and concurrency in pd-booking (database).
import { describe, expect, it, vi } from "vitest";
import { createAppointmentsHandlers } from "@/lib/patient-portal/appointments-handlers";
import { createTargetResolver } from "@/lib/patient-portal/booking-target";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";
import type { OwnAppointment } from "@/modules/opd-scheduling";

const AID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const HID = "11111111-1111-4111-8111-111111111111";
const DID = "22222222-2222-4222-8222-222222222222";
const DEP = "33333333-3333-4333-8333-333333333333";
const DOC = "44444444-4444-4444-8444-444444444444";
const A: OwnAppointment = { appointmentId: AID, status: "booked", scheduledAt: "2026-12-01T09:00:00.000Z", scheduledEndAt: null, reason: "Fever", cancelReason: null, cancelledAt: null, createdAt: "2026-11-17T10:00:00.000Z", hospitalId: HID, hospitalDepartmentId: DID, staffDeploymentId: DEP };
const CANCELLED: OwnAppointment = { ...A, status: "cancelled", cancelReason: "Cannot come", cancelledAt: "2026-11-17T10:00:00.000Z" };
const view = (a: OwnAppointment) => ({ id: AID, status: a.status, scheduledAt: a.scheduledAt, scheduledEndAt: null, reason: a.reason, cancelReason: a.cancelReason, cancelledAt: a.cancelledAt, createdAt: a.createdAt, doctor: { id: DOC, fullName: "Dr Synthetic" }, department: { id: DID, name: "General Medicine" }, hospital: { id: HID, name: "Synthetic Hospital" } });
const TOKENS: Record<string, string> = { "token.one": "patient-1", "token.two": "patient-2" };
const BODY = { doctorId: DOC, scheduledAt: "2026-12-01T09:00:00Z", reason: "Fever" };

type Fn = (...a: never[]) => unknown;
function setup(over: { book?: Fn; cancel?: Fn } = {}) {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = TOKENS[String(i.accessToken)];
    return patientId ? { ok: true as const, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const };
  });
  const book = vi.fn<Fn>(over.book ?? (async () => ({ ok: true, created: true, appointment: A })));
  const cancel = vi.fn<Fn>(over.cancel ?? (async () => ({ ok: true, appointment: CANCELLED })));
  const h = createAppointmentsHandlers({
    getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1",
    db: { transaction: async (fn: (tx: never) => unknown) => fn({} as never) } as never,
    commands: {
      listOwnAppointments: vi.fn() as never, getOwnAppointment: vi.fn() as never, listDeploymentIdsForUser: vi.fn() as never,
      listDoctorsByDeploymentIds: (async () => [{ staffDeploymentId: DEP, userId: DOC, fullName: "Dr Synthetic" }]) as never,
      getPlaceNames: (async () => ({ hospitals: [{ hospitalId: HID, name: "Synthetic Hospital" }], departments: [{ hospitalDepartmentId: DID, name: "General Medicine" }] })) as never,
      bookOwnAppointment: book as never, cancelOwnAppointment: cancel as never,
    },
  });
  return { h, book, cancel };
}
const auth = (t = "token.one") => ({ authorization: `Bearer ${t}` });
const post = (body: unknown, headers: Record<string, string> = { ...auth(), "content-type": "application/json" }) =>
  new Request("https://x.test/api/patient/appointments", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
const patch = (body: unknown | null, headers: Record<string, string> = { ...auth(), "content-type": "application/json" }) =>
  new Request(`https://x.test/api/patient/appointments/${AID}/cancel`, { method: "PATCH", headers, ...(body === null ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) });

describe("POST /api/patient/appointments (API-06)", () => {
  it("201 with the envelope and the appointment view; the command gets the SESSION's patient id and the body as received", async () => {
    const { h, book } = setup();
    const r = await h.book(post({ ...BODY, patient_id: "patient-2" }));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ success: true, message: "Appointment booked", data: view(A) });
    expect(book).toHaveBeenCalledTimes(1);
    const arg = book.mock.calls[0]![0] as unknown as { patientId: string; body: Record<string, unknown>; idempotencyKey?: string };
    expect(arg.patientId).toBe("patient-1");
    expect(arg.body).toEqual({ ...BODY, patient_id: "patient-2" }); // refusing it is the command's job; the handler never reads it as an id
    expect(arg.idempotencyKey).toBeUndefined();
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("never shows a patient id, idempotency key or deployment id", async () => {
    const { h } = setup();
    expect(JSON.stringify(await (await h.book(post(BODY))).json())).not.toMatch(/patientId|patient-1|idempotency|staffDeploymentId|hospitalDepartmentId/);
  });
  it("forwards the Idempotency-Key header; a replay (created: false) is 200, not 201", async () => {
    const { h, book } = setup({ book: async () => ({ ok: true, created: false, appointment: A }) });
    const key = "9b2f3c4d-1111-4222-8333-444455556666";
    const r = await h.book(post(BODY, { ...auth(), "content-type": "application/json", "idempotency-key": ` ${key} ` }));
    expect(r.status).toBe(200);
    expect((await r.json()).message).toBe("Appointment already booked");
    expect((book.mock.calls[0]![0] as unknown as { idempotencyKey: string }).idempotencyKey).toBe(key);
  });
  it("400 with field errors from the command", async () => {
    const { h } = setup({ book: async () => ({ ok: false, code: "VALIDATION", errors: [{ field: "scheduledAt", message: "Choose a time in the future." }] }) });
    const r = await h.book(post(BODY));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ success: false, message: "Some details are missing or not valid.", errors: [{ field: "scheduledAt", message: "Choose a time in the future." }], statusCode: 400 });
  });
  it("409 with the exact V1.2 s.3 message when the slot is taken", async () => {
    const { h } = setup({ book: async () => ({ ok: false, code: "SLOT_TAKEN" }) });
    const r = await h.book(post(BODY));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ success: false, message: "This slot is no longer available", errors: [], statusCode: 409 });
  });
  it("409 with the generic message when the key was used for another request (no hint who or what)", async () => {
    const { h } = setup({ book: async () => ({ ok: false, code: "IDEMPOTENCY_CONFLICT" }) });
    const r = await h.book(post(BODY));
    expect(r.status).toBe(409);
    expect((await r.json()).message).toBe("This can't be done right now.");
  });
  it("401 without a valid token, and the command is not called", async () => {
    const { h, book } = setup();
    expect((await h.book(post(BODY, { "content-type": "application/json" }))).status).toBe(401);
    expect((await h.book(post(BODY, { ...auth("bad"), "content-type": "application/json" }))).status).toBe(401);
    expect(book).not.toHaveBeenCalled();
  });
  it("415 for a body that is not JSON, 400 for broken or non-object JSON", async () => {
    const { h, book } = setup();
    expect((await h.book(post("x", { ...auth(), "content-type": "text/plain" }))).status).toBe(415);
    expect((await h.book(post("{oops"))).status).toBe(400);
    expect((await h.book(post("[1]"))).status).toBe(400);
    expect(book).not.toHaveBeenCalled();
  });
  it("429 with Retry-After on the 11th booking in a minute (10/min per patient); another patient is not affected", async () => {
    const { h } = setup();
    for (let i = 0; i < 10; i++) expect((await h.book(post(BODY))).status).toBe(201);
    const r = await h.book(post(BODY));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect((await h.book(post(BODY, { ...auth("token.two"), "content-type": "application/json" }))).status).toBe(201);
  });
  it("500 with a fixed message when the command throws; no error text reaches the client", async () => {
    const { h } = setup({ book: async () => { throw new Error("relation OPDAppointment secret detail"); } });
    const r = await h.book(post(BODY));
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toMatch(/OPDAppointment|secret/);
  });
});

describe("PATCH /api/patient/appointments/:id/cancel (API-07)", () => {
  it("200 with the cancelled view; the command gets the session's patient id and the raw path segment", async () => {
    const { h, cancel } = setup();
    const r = await h.cancel(patch({ reason: "Cannot come" }), AID);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, message: "Appointment cancelled", data: view(CANCELLED) });
    expect(cancel.mock.calls[0]![0]).toMatchObject({ patientId: "patient-1", appointmentId: AID, body: { reason: "Cannot come" } });
  });
  it("a request with no body and no Content-Type is a cancel without a reason", async () => {
    const { h, cancel } = setup();
    expect((await h.cancel(patch(null, auth()), AID)).status).toBe(200);
    expect(cancel.mock.calls[0]![0]).toMatchObject({ body: {} });
  });
  it("a body without a JSON Content-Type is 415; a broken body is 400", async () => {
    const { h } = setup();
    expect((await h.cancel(patch("x", auth()), AID)).status).toBe(415);
    expect((await h.cancel(patch("{oops"), AID)).status).toBe(400);
  });
  it("404 with the same body for missing, malformed and someone else's id", async () => {
    const { h } = setup({ cancel: async () => ({ ok: false, code: "NOT_FOUND" }) });
    const a = await h.cancel(patch({}), AID);
    const b = await h.cancel(patch({}), "not-a-uuid");
    expect(a.status).toBe(404);
    expect(await a.json()).toEqual(await b.json());
    expect((await (await h.cancel(patch({}), AID)).json()).message).toBe("Not found.");
  });
  it("409 with a fixed message for a closed window and for a status that cannot be cancelled (already cancelled included)", async () => {
    const w = await setup({ cancel: async () => ({ ok: false, code: "CANCELLATION_WINDOW_CLOSED" }) }).h.cancel(patch({}), AID);
    expect(w.status).toBe(409);
    expect((await w.json()).message).toBe("Appointments can only be cancelled at least 24 hours before they start.");
    const s = await setup({ cancel: async () => ({ ok: false, code: "NOT_CANCELLABLE_STATUS" }) }).h.cancel(patch({}), AID);
    expect(s.status).toBe(409);
    expect((await s.json()).message).toBe("This appointment can no longer be cancelled.");
  });
  it("400 with field errors; 401 without a token; 429 on the 11th cancel; 500 with a fixed message", async () => {
    expect((await setup({ cancel: async () => ({ ok: false, code: "VALIDATION", errors: [{ field: "reason", message: "x" }] }) }).h.cancel(patch({}), AID)).status).toBe(400);
    expect((await setup().h.cancel(patch({}, { "content-type": "application/json" }), AID)).status).toBe(401);
    const { h } = setup();
    for (let i = 0; i < 10; i++) expect((await h.cancel(patch({}), AID)).status).toBe(200);
    expect((await h.cancel(patch({}), AID)).status).toBe(429);
    const e = await setup({ cancel: async () => { throw new Error("boom detail"); } }).h.cancel(patch({}), AID);
    expect(e.status).toBe(500);
    expect(JSON.stringify(await e.json())).not.toMatch(/boom/);
  });
  it("booking and cancelling have separate limits", async () => {
    const { h } = setup();
    for (let i = 0; i < 10; i++) await h.book(post(BODY));
    expect((await h.cancel(patch({}), AID)).status).toBe(200);
  });
});

describe("preflight", () => {
  const pre = (fn: (r: Request) => Promise<Response>, origin?: string) => fn(new Request("https://x.test/x", { method: "OPTIONS", headers: origin ? { origin } : {} }));
  it("the collection allows GET and POST and the Idempotency-Key header; cancel allows PATCH only; :id allows GET only", async () => {
    const { h } = setup();
    const c = await pre(h.options, "https://portal.example.pk");
    expect(c.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, OPTIONS");
    expect(c.headers.get("Access-Control-Allow-Headers")).toContain("Idempotency-Key");
    expect((await pre(h.optionsCancel, "https://portal.example.pk")).headers.get("Access-Control-Allow-Methods")).toBe("PATCH, OPTIONS");
    expect((await pre(h.optionsOne, "https://portal.example.pk")).headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
  });
  it("no Origin gets a bare 204; a foreign origin gets 403", async () => {
    const { h } = setup();
    expect((await pre(h.optionsCancel)).status).toBe(204);
    expect((await pre(h.optionsCancel, "https://evil.example")).status).toBe(403);
  });
});

describe("booking target resolver (G-1: one doctor, one bookable deployment)", () => {
  const D1 = { staffDeploymentId: DEP, hospitalId: HID, hospitalDepartmentId: DID };
  const D2 = { staffDeploymentId: "55555555-5555-4555-8555-555555555555", hospitalId: "66666666-6666-4666-8666-666666666666", hospitalDepartmentId: "77777777-7777-4777-8777-777777777777" };
  const at = new Date("2026-12-01T23:30:00Z");
  const make = (active: unknown[], open: string[]) => {
    const list = vi.fn(async () => active);
    const bookable = vi.fn(async () => open);
    return { r: createTargetResolver({ listActiveDeploymentsForUser: list as never, listBookableDepartmentIds: bookable as never }), list, bookable };
  };
  it("one active deployment in an open department is the target; the UTC day of the appointment time is used", async () => {
    const { r, list } = make([D1], [DID]);
    expect(await r({} as never, DOC, at)).toEqual({ kind: "ok", target: D1 });
    expect(list).toHaveBeenCalledWith({}, DOC, "2026-12-01");
  });
  it("none active, or none in an open department (department or hospital not ACTIVE), is 'none'", async () => {
    expect(await make([], []).r({} as never, DOC, at)).toEqual({ kind: "none" });
    expect(await make([D1], []).r({} as never, DOC, at)).toEqual({ kind: "none" });
  });
  it("two bookable deployments at once is 'ambiguous' (fails closed instead of guessing a hospital)", async () => {
    expect(await make([D1, D2], [DID, D2.hospitalDepartmentId]).r({} as never, DOC, at)).toEqual({ kind: "ambiguous" });
  });
  it("a closed department is ignored when another one is open", async () => {
    expect(await make([D1, D2], [D2.hospitalDepartmentId]).r({} as never, DOC, at)).toEqual({ kind: "ok", target: D2 });
  });
});
