// PD-6: the records and prescriptions routes (API-08..API-11) over STUBBED modules and a stubbed session: no database. Proves what the HTTP layer adds:
// the guard, the envelope, list parsing and the V1.2 s.7 whitelists, names added once per page, the one 404, the file link only on the single record and
// never the storage key, and that nothing from the request chooses the patient. The SQL is in pd-record (database).
import { describe, expect, it, vi } from "vitest";
import { createRecordsHandlers } from "@/lib/patient-portal/records-handlers";
import { createPrescriptionsHandlers } from "@/lib/patient-portal/prescriptions-handlers";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";
import { RESOURCE_LISTS } from "@/lib/patient-portal/list-query";
import type { OwnRecord } from "@/modules/patient-care";
import type { OwnPrescription } from "@/modules/pharmacy-stores";
import { compareAsText } from "@/shared/compare";

const RID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const HID = "11111111-1111-4111-8111-111111111111";
const DOC = "44444444-4444-4444-8444-444444444444";
const REC: OwnRecord = { recordId: RID, type: "LAB_REPORT", recordDate: "2026-11-01T08:00:00.000Z", contentType: "application/pdf", createdAt: "2026-11-01T09:00:00.000Z", hospitalId: HID, authorUserId: DOC };
const RX: OwnPrescription = {
  prescriptionId: RID, status: "signed", issuedAt: "2026-11-02T08:00:00.000Z", createdAt: "2026-11-02T07:00:00.000Z", hospitalId: HID, prescriberUserId: DOC,
  medicines: [{ name: "Synthetic Medicine", strength: "10 mg", dosageForm: "Tablet", dose: "1 tablet", route: "ORAL", frequency: "TWICE_DAILY", durationDays: 5, quantity: 10 }],
};
const TOKENS: Record<string, string> = { "token.one": "patient-1", "token.two": "patient-2" };
type Fn = (...a: never[]) => unknown;

function base() {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => {
    const patientId = TOKENS[String(i.accessToken)];
    return patientId ? { ok: true as const, patientId, patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const };
  });
  const listUserNames = vi.fn<Fn>(async () => [{ userId: DOC, fullName: "Dr Synthetic" }]);
  const getPlaceNames = vi.fn<Fn>(async () => ({ hospitals: [{ hospitalId: HID, name: "Synthetic Hospital" }], departments: [] }));
  const deps = { getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1", db: { transaction: async (fn: (tx: never) => unknown) => fn({} as never) } as never };
  return { deps, listUserNames, getPlaceNames };
}
function records(over: { list?: Fn; get?: Fn } = {}) {
  const b = base();
  const listOwnRecords = vi.fn<Fn>(over.list ?? (async () => ({ items: [REC], total: 1 })));
  const getOwnRecord = vi.fn<Fn>(over.get ?? (async () => ({ record: REC, file: { url: "https://files.example.invalid/dev/x?e=1&n=2&s=3", expiresAt: "2026-11-17T10:15:00.000Z", contentType: "application/pdf" } })));
  const h = createRecordsHandlers({ ...b.deps, commands: { listOwnRecords: listOwnRecords as never, getOwnRecord: getOwnRecord as never, listUserNames: b.listUserNames as never, getPlaceNames: b.getPlaceNames as never } });
  return { h, listOwnRecords, getOwnRecord, ...b };
}
function prescriptions(over: { list?: Fn; get?: Fn } = {}) {
  const b = base();
  const listOwnPrescriptions = vi.fn<Fn>(over.list ?? (async () => ({ items: [RX], total: 1 })));
  const getOwnPrescription = vi.fn<Fn>(over.get ?? (async () => RX));
  const h = createPrescriptionsHandlers({ ...b.deps, commands: { listOwnPrescriptions: listOwnPrescriptions as never, getOwnPrescription: getOwnPrescription as never, listUserNames: b.listUserNames as never, getPlaceNames: b.getPlaceNames as never } });
  return { h, listOwnPrescriptions, getOwnPrescription, ...b };
}
const auth = (t = "token.one") => ({ authorization: `Bearer ${t}` });
const req = (res: string, path = "", headers: Record<string, string> = auth()) => new Request(`https://x.test/api/patient/${res}${path}`, { headers });

describe("V1.2 s.7 whitelists for records and prescriptions", () => {
  it("records: filters type, doctor_id, from, to; sorts record_date, created_at", () => {
    expect(Object.keys(RESOURCE_LISTS.records.filters).sort(compareAsText)).toEqual(["doctor_id", "from", "to", "type"]);
    expect([...RESOURCE_LISTS.records.sorts]).toEqual(["record_date", "created_at"]);
  });
  it("prescriptions: filters doctor_id, from, to; sort issued_at", () => {
    expect(Object.keys(RESOURCE_LISTS.prescriptions.filters).sort(compareAsText)).toEqual(["doctor_id", "from", "to"]);
    expect([...RESOURCE_LISTS.prescriptions.sorts]).toEqual(["issued_at"]);
  });
});

describe("GET /api/patient/records (API-08)", () => {
  it("200 with the list envelope, names added, NO file link, no patient id or storage key", async () => {
    const { h } = records();
    const r = await h.list(req("records"));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toEqual({
      success: true,
      data: [{ id: RID, type: "LAB_REPORT", recordDate: REC.recordDate, contentType: "application/pdf", createdAt: REC.createdAt, doctor: { id: DOC, fullName: "Dr Synthetic" }, hospital: { id: HID, name: "Synthetic Hospital" } }],
      meta: { page: 1, limit: 10, total: 1, pages: 1 },
    });
    expect(JSON.stringify(body)).not.toMatch(/patientId|patient-1|storageKey|https:\/\/files|authorUserId|file/);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("defaults: page 1, limit 10, record_date desc, no filters", async () => {
    const { h, listOwnRecords } = records();
    await h.list(req("records"));
    expect(listOwnRecords.mock.calls[0]![2]).toEqual({ sort: { field: "record_date", direction: "desc" }, limit: 10, offset: 0 });
  });
  it("passes the whitelisted filters, sort and page; a date-only `to` includes the whole UTC day", async () => {
    const { h, listOwnRecords } = records();
    await h.list(req("records", `?type=lab_report&doctor_id=${DOC}&from=2026-11-01&to=2026-11-16&sort=created_at:asc&page=2&limit=5`));
    expect(listOwnRecords.mock.calls[0]![2]).toEqual({
      sort: { field: "created_at", direction: "asc" }, limit: 5, offset: 5, type: "lab_report", doctorId: DOC,
      recordFrom: new Date("2026-11-01T00:00:00.000Z"), recordBefore: new Date("2026-11-17T00:00:00.000Z"),
    });
  });
  it("names are looked up ONCE per page, not per row; a record with no doctor shows null", async () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ ...REC, recordId: `00000000-0000-4000-8000-00000000000${i}`, authorUserId: i === 0 ? null : DOC }));
    const { h, listUserNames, getPlaceNames } = records({ list: async () => ({ items, total: 10 }) });
    const data = (await (await h.list(req("records"))).json()).data;
    expect(data).toHaveLength(10);
    expect(data[0].doctor).toBeNull();
    expect(listUserNames).toHaveBeenCalledTimes(1);
    expect(getPlaceNames).toHaveBeenCalledTimes(1);
  });
  it("400 with field errors for an unknown sort, filter or parameter, limit 51, a bad doctor id, a reversed range; the module is not called", async () => {
    const { h, listOwnRecords } = records();
    for (const qs of ["?sort=issued_at:asc", "?sort=record_date", "?sort=record_date:up", "?status=x", "?limit=51", "?page=0", "?doctor_id=1", "?type=", "?from=2026-11-16&to=2026-11-01", "?patient_id=patient-2", "?hospital_id=x"]) {
      const r = await h.list(req("records", qs));
      expect(r.status, qs).toBe(400);
      expect((await r.json()).errors.length).toBeGreaterThan(0);
    }
    expect(listOwnRecords).not.toHaveBeenCalled();
  });
  it("401 without a valid session, and the module is never called", async () => {
    const { h, listOwnRecords } = records();
    expect((await h.list(req("records", "", {}))).status).toBe(401);
    expect((await h.list(req("records", "", auth("nope")))).status).toBe(401);
    expect(listOwnRecords).not.toHaveBeenCalled();
  });
  it("asks for the SESSION's patient whatever the headers say", async () => {
    const { h, listOwnRecords } = records();
    await h.list(req("records", "", { ...auth(), "x-patient-id": "patient-2" }));
    expect(listOwnRecords.mock.calls[0]![1]).toBe("patient-1");
  });
  it("a thrown error is a generic 500 with no detail", async () => {
    const r = await records({ list: async () => { throw new Error("db down at 10.0.0.5"); } }).h.list(req("records"));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/10\.0\.0\.5|db down/);
  });
});

describe("GET /api/patient/records/:id (API-09)", () => {
  it("200 with the record and a signed file link (url and expiresAt only)", async () => {
    const { h, getOwnRecord } = records();
    const r = await h.get(req(`records/${RID}`), RID);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.data).toMatchObject({ id: RID, type: "LAB_REPORT", file: { url: "https://files.example.invalid/dev/x?e=1&n=2&s=3", expiresAt: "2026-11-17T10:15:00.000Z" } });
    expect(Object.keys(body.data.file).sort(compareAsText)).toEqual(["expiresAt", "url"]);
    expect(JSON.stringify(body)).not.toMatch(/storageKey|patient-1/);
    expect(getOwnRecord.mock.calls[0]![1]).toBe("patient-1");
  });
  it("every request asks the module again, so every request gets a fresh link", async () => {
    let n = 0;
    const { h, getOwnRecord } = records({ get: async () => ({ record: REC, file: { url: `https://files.example.invalid/dev/x?n=${++n}`, expiresAt: "2026-11-17T10:15:00.000Z", contentType: "application/pdf" } }) });
    const a = (await (await h.get(req(`records/${RID}`), RID)).json()).data.file.url;
    const b = (await (await h.get(req(`records/${RID}`), RID)).json()).data.file.url;
    expect(a).not.toBe(b);
    expect(getOwnRecord).toHaveBeenCalledTimes(2);
  });
  it("missing, malformed, foreign and unreleased all give ONE 404 body", async () => {
    const { h } = records({ get: async () => null });
    const bodies = await Promise.all(["not-a-uuid", RID, "../etc/passwd"].map(async (id) => { const r = await h.get(req("records/x"), id); expect(r.status).toBe(404); return r.text(); }));
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0]!)).toMatchObject({ success: false, statusCode: 404 });
  });
  it("401 without a session; the module is not called", async () => {
    const { h, getOwnRecord } = records();
    expect((await h.get(req("records/x", "", {}), RID)).status).toBe(401);
    expect(getOwnRecord).not.toHaveBeenCalled();
  });
});

describe("GET /api/patient/prescriptions (API-10)", () => {
  it("200 with the list envelope, the medicines, the doctor and hospital; no patient id", async () => {
    const { h } = prescriptions();
    const body = await (await h.list(req("prescriptions"))).json();
    expect(body).toEqual({
      success: true,
      data: [{ id: RID, status: "signed", issuedAt: RX.issuedAt, createdAt: RX.createdAt, doctor: { id: DOC, fullName: "Dr Synthetic" }, hospital: { id: HID, name: "Synthetic Hospital" }, medicines: RX.medicines }],
      meta: { page: 1, limit: 10, total: 1, pages: 1 },
    });
    expect(JSON.stringify(body)).not.toMatch(/patientId|patient-1|prescriberUserId/);
  });
  it("defaults to issued_at desc; passes doctor_id and the date range; names are looked up once", async () => {
    const { h, listOwnPrescriptions, listUserNames } = prescriptions();
    await h.list(req("prescriptions"));
    expect(listOwnPrescriptions.mock.calls[0]![2]).toEqual({ sort: { field: "issued_at", direction: "desc" }, limit: 10, offset: 0 });
    await h.list(req("prescriptions", `?doctor_id=${DOC}&from=2026-11-01&to=2026-11-16&sort=issued_at:asc`));
    expect(listOwnPrescriptions.mock.calls[1]![2]).toEqual({ sort: { field: "issued_at", direction: "asc" }, limit: 10, offset: 0, doctorId: DOC, issuedFrom: new Date("2026-11-01T00:00:00.000Z"), issuedBefore: new Date("2026-11-17T00:00:00.000Z") });
    expect(listUserNames).toHaveBeenCalledTimes(2);
  });
  it("400 for the other resources' sorts and filters (type, status, created_at, record_date), limit 51, and a client-supplied patient id", async () => {
    const { h, listOwnPrescriptions } = prescriptions();
    for (const qs of ["?type=LAB", "?status=signed", "?sort=created_at:asc", "?sort=record_date:asc", "?limit=51", "?patient_id=patient-2"]) expect((await h.list(req("prescriptions", qs))).status, qs).toBe(400);
    expect(listOwnPrescriptions).not.toHaveBeenCalled();
  });
  it("401 without a session", async () => {
    const { h, listOwnPrescriptions } = prescriptions();
    expect((await h.list(req("prescriptions", "", {}))).status).toBe(401);
    expect(listOwnPrescriptions).not.toHaveBeenCalled();
  });
});

describe("GET /api/patient/prescriptions/:id (API-11)", () => {
  it("200 with the prescription; the module is asked for the SESSION's patient", async () => {
    const { h, getOwnPrescription } = prescriptions();
    const r = await h.get(req(`prescriptions/${RID}`), RID);
    expect(r.status).toBe(200);
    expect((await r.json()).data).toMatchObject({ id: RID, medicines: RX.medicines });
    expect(getOwnPrescription.mock.calls[0]![1]).toBe("patient-1");
  });
  it("missing, malformed, foreign and unreleased all give ONE 404 body", async () => {
    const { h } = prescriptions({ get: async () => null });
    const bodies = await Promise.all(["nope", RID].map(async (id) => { const r = await h.get(req("prescriptions/x"), id); expect(r.status).toBe(404); return r.text(); }));
    expect(new Set(bodies).size).toBe(1);
  });
  it("a prescription whose doctor cannot be found shows doctor null", async () => {
    const b = prescriptions();
    b.listUserNames.mockImplementation(async () => []);
    expect((await (await b.h.get(req("prescriptions/x"), RID)).json()).data.doctor).toBeNull();
  });
});

describe("preflight", () => {
  it("an allowed origin gets CORS for GET, no origin a bare 204, another origin 403", async () => {
    const { h } = records();
    const ok = await h.options(new Request("https://x.test/api/patient/records", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Methods")).toContain("GET");
    expect((await h.options(new Request("https://x.test/api/patient/records", { method: "OPTIONS" }))).status).toBe(204);
    expect((await h.options(new Request("https://x.test/api/patient/records", { method: "OPTIONS", headers: { origin: "https://evil.example" } }))).status).toBe(403);
  });
});
