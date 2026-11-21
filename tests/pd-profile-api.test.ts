// PD-2: the profile routes (API-02, API-03) over STUBBED commands and a stubbed session: no database. Proves what the HTTP layer adds: the guard,
// the envelope, the 5/min limit, body handling, that nothing from the request chooses the patient, and that no personal data leaks into an error.
// The M03 rules are in pd-profile-rules; the real writes are in pd-profile (database).
import { describe, expect, it, vi } from "vitest";
import { createProfileHandlers } from "@/lib/patient-portal/profile-handlers";
import { createMemoryPortalStore } from "@/lib/patient-portal/limiter";
import type { PatientProfile } from "@/modules/patient-identity";

const GOOD = "good.access.token";
const PROFILE: PatientProfile = { patientId: "patient-1", fullName: "Synthetic Patient", dateOfBirth: "1990-01-02", genderCode: "FEMALE", cnicMasked: "35202-*******-1", phone: "+923001234567", address: "House 1, Street 2, Mardan" };

type Fn = (...a: never[]) => unknown;
function setup(over: { update?: Fn; get?: Fn; changePassword?: Fn; phoneRequest?: Fn; phoneVerify?: Fn } = {}) {
  const getCurrentPatient = vi.fn(async (_d: unknown, i: { accessToken: unknown }) => (i.accessToken === GOOD ? { ok: true as const, patientId: "patient-1", patientSessionId: "s-1", authMethod: "PASSWORD" as const } : { ok: false as const, code: "UNAUTHENTICATED" as const }));
  const getPatientProfile = vi.fn<Fn>(over.get ?? (async () => PROFILE));
  const updatePatientContact = vi.fn<Fn>(over.update ?? (async () => ({ ok: true, profile: PROFILE, changedFields: ["address"] })));
  const changePassword = vi.fn<Fn>(over.changePassword ?? (async () => ({ ok: true, otherSessionsEnded: 2 })));
  const phoneRequest = vi.fn<Fn>(over.phoneRequest ?? (async () => ({ ok: true, validSeconds: 300, cooldownSeconds: 60 })));
  const phoneVerify = vi.fn<Fn>(over.phoneVerify ?? (async () => ({ ok: true, otherSessionsEnded: 1 })));
  const h = createProfileHandlers({
    getCurrentPatient: getCurrentPatient as never, sessionDeps: {} as never, limiter: createMemoryPortalStore(), allowedOrigins: ["https://portal.example.pk"], newId: () => "corr-1",
    db: { transaction: async (fn: (tx: never) => unknown) => fn({} as never) } as never, keys: {} as never,
    commands: { getPatientProfile: getPatientProfile as never, updatePatientContact: updatePatientContact as never },
    changePassword: changePassword as never,
    phoneChange: { request: phoneRequest as never, verify: phoneVerify as never },
  });
  return { h, getPatientProfile, updatePatientContact, changePassword, phoneRequest, phoneVerify };
}
const auth = { authorization: `Bearer ${GOOD}` };
const patch = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://x.test/api/patient/profile", { method: "PATCH", headers: { "content-type": "application/json", ...auth, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const get = (headers: Record<string, string> = auth) => new Request("https://x.test/api/patient/profile", { headers });

describe("GET /api/patient/profile (API-02)", () => {
  it("200 with the V1.2 envelope, no meta, the CNIC masked", async () => {
    const { h } = setup();
    const r = await h.get(get());
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toEqual({ success: true, data: PROFILE });
    expect(JSON.stringify(body)).not.toMatch(/\d{13}/);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("401 without a valid session, and the profile is never read", async () => {
    const { h, getPatientProfile } = setup();
    const r = await h.get(get({}));
    expect(r.status).toBe(401);
    expect(getPatientProfile).not.toHaveBeenCalled();
  });
  it("asks for the SESSION's patient, whatever the query or headers say", async () => {
    const { h, getPatientProfile } = setup();
    await h.get(new Request("https://x.test/api/patient/profile?patient_id=patient-2", { headers: { ...auth, "x-patient-id": "patient-2" } }));
    expect(getPatientProfile.mock.calls[0]![2]).toBe("patient-1");
  });
  it("a missing profile is the standard 404; a thrown error is a generic 500 with no detail", async () => {
    expect((await setup({ get: async () => null }).h.get(get())).status).toBe(404);
    const r = await setup({ get: async () => { throw new Error("db down at 10.0.0.5 with 3520212345671"); } }).h.get(get());
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/10\.0\.0\.5|3520212345671|db down/);
  });
});

describe("PATCH /api/patient/profile (API-03)", () => {
  it("200 with the updated profile and a fixed message; the command gets the session patient, the body, IP and user agent", async () => {
    const { h, updatePatientContact } = setup();
    const r = await h.patch(patch({ address: "House 1, Street 2, Mardan" }, { "user-agent": "UA/1", "x-forwarded-for": "203.0.113.9" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, message: "Profile updated", data: PROFILE });
    expect(updatePatientContact).toHaveBeenCalledWith(expect.anything(), { patientId: "patient-1", body: { address: "House 1, Street 2, Mardan" }, correlationId: "corr-1", ipAddress: "203.0.113.9", userAgent: "UA/1" });
  });
  it("a body that names another patient does not change who is updated", async () => {
    const { h, updatePatientContact } = setup();
    await h.patch(patch({ address: "House 1, Street 2, Mardan", patientId: "patient-2", patient_id: "patient-2" }));
    expect((updatePatientContact.mock.calls[0] as unknown as [unknown, { patientId: string }])[1].patientId).toBe("patient-1");
  });
  it("a validation failure is a 400 with the errors[] shape and no echoed value", async () => {
    const errors = [{ field: "cnic", message: "This field cannot be changed." }];
    const { h } = setup({ update: async () => ({ ok: false, code: "VALIDATION", errors }) });
    const r = await h.patch(patch({ cnic: "3520212345671" }));
    expect(r.status).toBe(400);
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ success: false, message: "Some details are missing or not valid.", errors, statusCode: 400 });
    expect(text).not.toContain("3520212345671");
  });
  it("body problems: not JSON 415, too large 413, malformed or an array 400; the command is not called", async () => {
    const { h, updatePatientContact } = setup();
    expect((await h.patch(patch({}, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await h.patch(patch({ address: "x".repeat(9000) }))).status).toBe(413);
    expect((await h.patch(patch("{not json"))).status).toBe(400);
    expect((await h.patch(patch("[1]"))).status).toBe(400);
    expect(updatePatientContact).not.toHaveBeenCalled();
  });
  it("5 per minute per patient: the 6th is a 429 with Retry-After and the command is not called again", async () => {
    const { h, updatePatientContact } = setup();
    for (let i = 0; i < 5; i++) expect((await h.patch(patch({ address: "House 1, Street 2, Mardan" }))).status).toBe(200);
    const r = await h.patch(patch({ address: "House 1, Street 2, Mardan" }));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(updatePatientContact).toHaveBeenCalledTimes(5);
  });
  it("401 without a session before the body is even read; GET is not counted against the PATCH limit", async () => {
    const { h, updatePatientContact } = setup();
    expect((await h.patch(patch({ address: "House 1, Street 2, Mardan" }, { authorization: "Bearer nope" }))).status).toBe(401);
    for (let i = 0; i < 10; i++) await h.get(get());
    expect((await h.patch(patch({ address: "House 1, Street 2, Mardan" }))).status).toBe(200);
    expect(updatePatientContact).toHaveBeenCalledTimes(1);
  });
  it("a thrown error is a generic 500 that carries no personal data", async () => {
    const r = await setup({ update: async () => { throw new Error("INSERT failed for +923001234567"); } }).h.patch(patch({ address: "House 1, Street 2, Mardan" }));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/INSERT|923001234567/);
  });
});

describe("PATCH /api/patient/profile refuses the phone (C-5, D-78)", () => {
  it("a body with phone is a 400 field error, even with an address, and nothing is written", async () => {
    const { h, updatePatientContact } = setup();
    for (const body of [{ phone: "03001234567" }, { phone: "03001234567", address: "House 1, Street 2, Mardan" }, { phone: null }]) {
      const r = await h.patch(patch(body));
      expect(r.status).toBe(400);
      const j = await r.json();
      expect(j.errors).toEqual([{ field: "phone", message: "Change your mobile number with the code sent to the new number." }]);
      expect(JSON.stringify(j)).not.toContain("3001234567");
    }
    expect(updatePatientContact).not.toHaveBeenCalled();
  });
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://x.test/api/patient/profile/phone/${path}`, { method: "POST", headers: { "content-type": "application/json", ...auth, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("POST /api/patient/profile/phone/request (C-5)", () => {
  it("200 with the server's two timers; the command gets the SESSION patient, the typed phone, IP and user agent", async () => {
    const { h, phoneRequest } = setup();
    const r = await h.phoneRequest(post("request", { phone: "03451112223", patientId: "patient-2" }, { "user-agent": "UA/1", "x-forwarded-for": "203.0.113.9" }));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.data).toEqual({ validSeconds: 300, cooldownSeconds: 60 });
    expect(phoneRequest).toHaveBeenCalledWith({ patientId: "patient-1", phone: "03451112223", correlationId: "corr-1", ipAddress: "203.0.113.9", userAgent: "UA/1" });
  });
  it("maps the refusals: bad phone and same phone are 400 on field phone, cooldown is 429 with Retry-After, a failed send is a fixed 409, not eligible is 404", async () => {
    const t = async (result: unknown) => { const r = await setup({ phoneRequest: async () => result }).h.phoneRequest(post("request", { phone: "x" })); return { r, j: await r.json() }; };
    expect((await t({ ok: false, code: "INVALID_PHONE" })).r.status).toBe(400);
    const same = await t({ ok: false, code: "SAME_PHONE" });
    expect(same.r.status).toBe(400);
    expect(same.j.errors).toEqual([{ field: "phone", message: "This is already the number on your account." }]);
    const rl = await t({ ok: false, code: "RATE_LIMITED", retryAfterSeconds: 42 });
    expect(rl.r.status).toBe(429);
    expect(rl.r.headers.get("Retry-After")).toBe("42");
    const sf = await t({ ok: false, code: "OTP_SEND_FAILED" });
    expect(sf.r.status).toBe(409);
    expect(sf.j.message).toBe("We could not send the code. Try again later.");
    expect((await t({ ok: false, code: "NOT_AVAILABLE" })).r.status).toBe(404);
  });
  it("401 without a session (the command is not called); body problems are 415, 413 and 400; a thrown error is a generic 500 with no number in it", async () => {
    const { h, phoneRequest } = setup();
    expect((await h.phoneRequest(post("request", { phone: "03451112223" }, { authorization: "Bearer nope" }))).status).toBe(401);
    expect((await h.phoneRequest(post("request", {}, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await h.phoneRequest(post("request", { phone: "0".repeat(9000) }))).status).toBe(413);
    expect((await h.phoneRequest(post("request", "{not json"))).status).toBe(400);
    expect(phoneRequest).not.toHaveBeenCalled();
    const r = await setup({ phoneRequest: async () => { throw new Error("send failed to +923451112223"); } }).h.phoneRequest(post("request", { phone: "03451112223" }));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/923451112223|send failed/);
  });
  it("shares the 5 per minute per patient counter of the profile writes: the 6th is a 429", async () => {
    const { h, phoneRequest } = setup();
    for (let i = 0; i < 5; i++) expect((await h.phoneRequest(post("request", { phone: "03451112223" }))).status).toBe(200);
    expect((await h.phoneRequest(post("request", { phone: "03451112223" }))).status).toBe(429);
    expect(phoneRequest).toHaveBeenCalledTimes(5);
  });
});

describe("POST /api/patient/profile/phone/verify (C-5)", () => {
  it("200 returns the profile read AFTER the change; the command gets the session patient, the session id and only the code", async () => {
    const { h, phoneVerify, getPatientProfile } = setup();
    const r = await h.phoneVerify(post("verify", { code: "123456", patientId: "patient-2", phone: "03000000000" }));
    expect(r.status).toBe(200);
    expect((await r.json()).data).toEqual(PROFILE);
    expect(phoneVerify).toHaveBeenCalledWith({ patientId: "patient-1", patientSessionId: "s-1", code: "123456", correlationId: "corr-1", ipAddress: expect.any(String), userAgent: null });
    expect(getPatientProfile.mock.calls[0]![2]).toBe("patient-1");
  });
  it("maps the refusals: a wrong code is 400 on field code, an unusable code is a fixed 409, not eligible is 404", async () => {
    const t = async (result: unknown) => { const r = await setup({ phoneVerify: async () => result }).h.phoneVerify(post("verify", { code: "000000" })); return { r, j: await r.json() }; };
    const bad = await t({ ok: false, code: "INVALID_CODE" });
    expect(bad.r.status).toBe(400);
    expect(bad.j.errors).toEqual([{ field: "code", message: "The code is not correct." }]);
    const gone = await t({ ok: false, code: "CODE_UNAVAILABLE" });
    expect(gone.r.status).toBe(409);
    expect(gone.j.message).toBe("This code can no longer be used. Request a new code.");
    expect((await t({ ok: false, code: "NOT_AVAILABLE" })).r.status).toBe(404);
  });
  it("401 without a session; a thrown error is a generic 500 that does not echo the code", async () => {
    const { h, phoneVerify } = setup();
    expect((await h.phoneVerify(post("verify", { code: "123456" }, { authorization: "Bearer nope" }))).status).toBe(401);
    expect(phoneVerify).not.toHaveBeenCalled();
    const r = await setup({ phoneVerify: async () => { throw new Error("bad code 123456"); } }).h.phoneVerify(post("verify", { code: "123456" }));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain("123456");
  });
});

describe("OPTIONS preflight", () => {
  it("allowed origin 204 with CORS, unknown origin 403 without", async () => {
    const { h } = setup();
    const ok = await h.options(new Request("https://x.test/api/patient/profile", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Methods")).toContain("PATCH");
    const bad = await h.options(new Request("https://x.test/api/patient/profile", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});

describe("POST /api/patient/profile/password (C-0b)", () => {
  const BODY = { currentPassword: "old-synthetic-passphrase", password: "new-synthetic-passphrase", confirmPassword: "new-synthetic-passphrase" };
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request("https://x.test/api/patient/profile/password", { method: "POST", headers: { "content-type": "application/json", ...auth, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  const lastInput = (spy: ReturnType<typeof setup>["changePassword"]) => (spy.mock.calls[0] as unknown as [Record<string, unknown>])[0];

  it("200 with a fixed message and only the number of ended sessions; the command gets the SESSION's patient and session, never an id from the body", async () => {
    const { h, changePassword } = setup();
    const r = await h.changePassword(post({ ...BODY, patientId: "patient-2", patientSessionId: "s-other" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, message: "Your password was changed.", data: { otherSessionsEnded: 2 } });
    expect(lastInput(changePassword)).toEqual({ patientId: "patient-1", patientSessionId: "s-1", ...BODY, correlationId: "corr-1" });
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });

  it("401 without a valid session, before the body is read; the command is not called", async () => {
    const { h, changePassword } = setup();
    expect((await h.changePassword(post(BODY, { authorization: "Bearer nope" }))).status).toBe(401);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it.each([
    ["WRONG_CURRENT_PASSWORD", { ok: false, code: "WRONG_CURRENT_PASSWORD" }, 400, "currentPassword", /current password is not correct/i],
    ["SAME_PASSWORD", { ok: false, code: "SAME_PASSWORD" }, 400, "password", /must be different/i],
    ["INVALID_PASSWORD", { ok: false, code: "INVALID_PASSWORD", field: "confirmPassword", message: "Password and confirmation do not match" }, 400, "confirmPassword", /do not match/i],
  ])("%s is a 400 naming the field, without echoing any password", async (_n, result, status, field, message) => {
    const { h } = setup({ changePassword: async () => result });
    const r = await h.changePassword(post(BODY));
    expect(r.status).toBe(status);
    const text = await r.text();
    const json = JSON.parse(text);
    expect(json.success).toBe(false);
    expect(json.errors).toEqual([{ field, message: expect.stringMatching(message) }]);
    expect(text).not.toContain(BODY.currentPassword);
    expect(text).not.toContain(BODY.password);
  });

  it("ACCOUNT_LOCKED is a 429 with a plain message", async () => {
    const r = await setup({ changePassword: async () => ({ ok: false, code: "ACCOUNT_LOCKED" }) }).h.changePassword(post(BODY));
    expect(r.status).toBe(429);
    expect(await r.text()).toMatch(/locked for a short time/i);
  });

  it("NOT_AVAILABLE is the standard 404", async () => {
    expect((await setup({ changePassword: async () => ({ ok: false, code: "NOT_AVAILABLE" }) }).h.changePassword(post(BODY))).status).toBe(404);
  });

  it("body problems: not JSON 415, too large 413, malformed or an array 400; the command is not called", async () => {
    const { h, changePassword } = setup();
    expect((await h.changePassword(post({}, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await h.changePassword(post({ ...BODY, password: "x".repeat(9000) }))).status).toBe(413);
    expect((await h.changePassword(post("{not json"))).status).toBe(400);
    expect((await h.changePassword(post("[1]"))).status).toBe(400);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("shares the 5 per minute per patient limit of the profile update: the 6th is a 429 and the command is not called again", async () => {
    const { h, changePassword } = setup();
    for (let i = 0; i < 5; i++) expect((await h.changePassword(post(BODY))).status).toBe(200);
    const r = await h.changePassword(post(BODY));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(changePassword).toHaveBeenCalledTimes(5);
  });

  it("a thrown error is a generic 500 that carries no password and no detail", async () => {
    const r = await setup({ changePassword: async () => { throw new Error(`hash failed for ${BODY.password} at 10.0.0.5`); } }).h.changePassword(post(BODY));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/hash failed|10\.0\.0\.5|synthetic-passphrase/);
  });

  it("preflight: an allowed origin gets POST in the CORS methods, an unknown origin gets 403", async () => {
    const { h } = setup();
    const ok = await h.optionsPassword(new Request("https://x.test/api/patient/profile/password", { method: "OPTIONS", headers: { origin: "https://portal.example.pk" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    const bad = await h.optionsPassword(new Request("https://x.test/api/patient/profile/password", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
  });
});
