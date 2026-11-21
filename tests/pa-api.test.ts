// PA-6: the HTTP layer of the patient API (D-59). The commands are STUBBED here: their rules are tested in pa-registration, pa-login and pa-recovery.
// This file proves only what the route handlers add: origin and CORS, body limits, status mapping with fixed generic messages, the refresh cookie,
// and that no secret reaches a response header, a response body or a log line. Needs no database.
import { describe, expect, it, vi } from "vitest";
import { AppError, ValidationError } from "@/shared/errors";
import { createPatientApi } from "@/lib/patient-api/handlers";
import type { ApiLogEntry, PatientApiCommands, PatientApiDeps } from "@/lib/patient-api/handlers";
import { bearerToken, clientKeyOf, MAX_BODY_BYTES, parseAllowedOrigins, readCookie, readJsonBody, refreshCookieName } from "@/lib/patient-api/http";
import { compareAsText } from "@/shared/compare";

const ORIGIN = "https://portal.example.pk";
const CNIC = "3520212345671";
const PASSWORD = "synthetic-Passw0rd-for-tests";
const REFRESH = "R".repeat(43);
const ACCESS = "access.token.value";
const NOW = new Date("2026-11-15T10:00:00.000Z");

type Stubs = { [K in keyof PatientApiCommands]: ReturnType<typeof vi.fn> };

function stubs(over: Partial<Record<keyof PatientApiCommands, unknown>> = {}): Stubs {
  const session = { ok: true, patientSessionId: "s-1", accessToken: ACCESS, accessExpiresAt: new Date(NOW.getTime() + 600_000), refreshToken: REFRESH, refreshExpiresAt: new Date(NOW.getTime() + 7 * 86400_000), sessionExpiresAt: new Date(NOW.getTime() + 30 * 86400_000) };
  const otp = { ok: true, otpValidSeconds: 300, resendCooldownSeconds: 60 };
  const defaults: Record<string, unknown> = {
    lookupPatient: { ok: true, proceed: true },
    claimPatientAccount: otp,
    registerPatient: otp,
    resendRegistrationOtp: otp,
    verifyRegistrationOtp: { ok: true, setupToken: "S".repeat(43), expiresAt: new Date(NOW.getTime() + 600_000) },
    setPatientPassword: { ok: true },
    loginPatientWithPassword: session,
    requestPatientLoginOtp: otp,
    verifyPatientLoginOtp: session,
    refreshPatientSession: { ok: true, patientSessionId: "s-1", accessToken: "access.2", accessExpiresAt: new Date(NOW.getTime() + 600_000), refreshToken: "N".repeat(43), refreshExpiresAt: new Date(NOW.getTime() + 7 * 86400_000) },
    logoutPatient: { ok: true },
    getCurrentPatient: { ok: true, patientId: "p-1", patientSessionId: "s-1", authMethod: "PASSWORD" },
    forgotPatientPassword: otp,
    verifyForgotPasswordOtp: { ok: true, resetToken: "T".repeat(43), expiresAt: new Date(NOW.getTime() + 600_000) },
    verifyAssistedRecovery: { ok: true, resetToken: "A".repeat(43), expiresAt: new Date(NOW.getTime() + 600_000) },
    resetPatientPassword: { ok: true },
  };
  const out: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const [k, v] of Object.entries(defaults)) {
    const o = over[k as keyof PatientApiCommands];
    out[k] = typeof o === "function" ? (o as ReturnType<typeof vi.fn>) : vi.fn(async () => (o !== undefined ? o : v));
  }
  return out as Stubs;
}

function setup(over: Partial<Record<keyof PatientApiCommands, unknown>> = {}, extra: Partial<PatientApiDeps> = {}) {
  const commands = stubs(over);
  const logs: ApiLogEntry[] = [];
  let n = 0;
  const api = createPatientApi({
    commands: commands as unknown as PatientApiCommands,
    base: {} as PatientApiDeps["base"],
    sender: {} as PatientApiDeps["sender"],
    hasher: {} as PatientApiDeps["hasher"],
    sessionSecret: "x".repeat(40),
    allowedOrigins: [ORIGIN],
    secureCookies: false,
    log: (e) => logs.push(e),
    newId: () => `corr-${++n}`,
    now: () => NOW,
    ...extra,
  });
  return { api, commands, logs };
}

const post = (body: unknown, headers: Record<string, string> = {}, url = "https://api.example.pk/x") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const get = (headers: Record<string, string> = {}) => new Request("https://api.example.pk/x", { method: "GET", headers });
const json = async (r: Response) => (await r.json()) as { ok: boolean; data?: Record<string, unknown>; error?: Record<string, unknown>; meta?: Record<string, unknown> };
const setCookies = (r: Response) => r.headers.getSetCookie();

describe("route inventory (report 5)", () => {
  it("has a handler for each of the 16 endpoints and one preflight", () => {
    const { api } = setup();
    expect(Object.keys(api).sort(compareAsText)).toEqual(
      ["assistedVerify", "claimRequest", "forgot", "forgotVerify", "login", "loginOtpRequest", "loginOtpVerify", "logout", "lookup", "me", "options", "otpResend", "otpVerify", "refresh", "register", "reset", "setPassword"].sort(compareAsText),
    );
  });
});

describe("every response", () => {
  it("is never cached, carries a server-made request id, and ignores a client-supplied one", async () => {
    const { api } = setup();
    const r = await api.lookup(post({ cnic: CNIC }, { "x-request-id": "attacker-chosen" }));
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-request-id")).toBe("corr-1");
    expect((await json(r)).meta).toEqual({ correlationId: "corr-1" });
  });
  it("passes the request's address (from the proxy header) to the command and truncates a huge one", async () => {
    const { api, commands } = setup();
    await api.lookup(post({ cnic: CNIC }, { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
    expect(commands.lookupPatient.mock.calls[0]![1]).toEqual({ cnic: CNIC, clientKey: "203.0.113.9" });
    expect(clientKeyOf(post({}, { "x-forwarded-for": "9".repeat(500) })).length).toBe(64);
    expect(clientKeyOf(post({}))).toBe("unknown");
  });
});

describe("request body (report 7: server-side validation, no trust in the client)", () => {
  it("accepts only application/json", async () => {
    const { api, commands } = setup();
    const r = await api.lookup(new Request("https://api.example.pk/x", { method: "POST", headers: { "content-type": "text/plain" }, body: "cnic=1" }));
    expect(r.status).toBe(415);
    expect((await json(r)).error!.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    expect(commands.lookupPatient).not.toHaveBeenCalled();
    const form = await api.lookup(new Request("https://api.example.pk/x", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "cnic=1" }));
    expect(form.status).toBe(415);
  });
  it("accepts a charset parameter and an empty body (as {})", async () => {
    const { api, commands } = setup();
    expect((await api.lookup(post({ cnic: CNIC }, { "content-type": "application/json; charset=utf-8" }))).status).toBe(200);
    expect((await api.lookup(post(""))).status).toBe(200);
    expect(commands.lookupPatient.mock.calls[1]![1].cnic).toBeUndefined();
  });
  it("refuses a body over the limit, by declared length and by real length", async () => {
    const { api, commands } = setup();
    const big = JSON.stringify({ cnic: "1".repeat(MAX_BODY_BYTES + 10) });
    expect((await api.lookup(post(big, { "content-length": String(big.length) }))).status).toBe(413);
    expect((await api.lookup(post(big, { "content-length": "10" }))).status).toBe(413);
    expect(commands.lookupPatient).not.toHaveBeenCalled();
  });
  it("refuses malformed JSON and non-object JSON with one generic answer", async () => {
    const { api, commands } = setup();
    for (const body of ["{not json", "[1,2]", '"text"', "null", "42"]) {
      const r = await api.lookup(post(body));
      expect(r.status).toBe(400);
      expect((await json(r)).error!.code).toBe("INVALID_INPUT");
    }
    expect(commands.lookupPatient).not.toHaveBeenCalled();
  });
  it("reads the body as given: extra fields are ignored, the command receives only the fields it names", async () => {
    const { api, commands } = setup();
    await api.register(post({ cnic: CNIC, fullName: "Test Person", phone: "03001234567", dateOfBirth: "1990-01-01", genderCode: "F", address: "Lane 1", isAdmin: true, hospitalId: "h-1" }));
    const input = commands.registerPatient.mock.calls[0]![1];
    expect(Object.keys(input).sort(compareAsText)).toEqual(["address", "clientKey", "cnic", "correlationId", "dateOfBirth", "fullName", "genderCode", "phone"]);
  });
  it("does not parse a body for GET /auth/me", async () => {
    const { api } = setup();
    expect((await api.me(get({ authorization: `Bearer ${ACCESS}` }))).status).toBe(200);
  });
});

describe("origin and CORS (report 7: restricted CORS)", () => {
  it("answers an allowed origin with exact-origin credentialed CORS headers", async () => {
    const { api } = setup();
    const r = await api.lookup(post({ cnic: CNIC }, { origin: ORIGIN }));
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(r.headers.get("access-control-allow-credentials")).toBe("true");
    expect(r.headers.get("vary")).toContain("Origin");
  });
  it("refuses any other browser origin before touching a command, with no CORS headers", async () => {
    const { api, commands, logs } = setup();
    for (const origin of ["https://evil.example", "null", "http://portal.example.pk", `${ORIGIN}.evil.example`]) {
      const r = await api.login(post({ cnic: CNIC, password: PASSWORD }, { origin }));
      expect(r.status).toBe(403);
      expect((await json(r)).error!.code).toBe("FORBIDDEN_ORIGIN");
      expect(r.headers.get("access-control-allow-origin")).toBeNull();
    }
    expect(commands.loginPatientWithPassword).not.toHaveBeenCalled();
    expect(logs.every((l) => l.event === "origin_denied")).toBe(true);
  });
  it("lets a request with no Origin header through (native app, server) without CORS headers", async () => {
    const { api } = setup();
    const r = await api.lookup(post({ cnic: CNIC }));
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("handles the preflight: allowed 204 with headers, unknown 403, no origin 204 bare", async () => {
    const { api } = setup();
    const ok = await api.options(new Request("https://api.example.pk/x", { method: "OPTIONS", headers: { origin: ORIGIN, "access-control-request-method": "POST" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(ok.headers.get("access-control-allow-headers")).toBe("Content-Type, Authorization");
    expect(ok.headers.get("access-control-allow-methods")).toContain("POST");
    const bad = await api.options(new Request("https://api.example.pk/x", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
    const none = await api.options(new Request("https://api.example.pk/x", { method: "OPTIONS" }));
    expect(none.status).toBe(204);
    expect(none.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("parseAllowedOrigins: exact origins only, https in production, required in production, localhost default in development", () => {
    expect(parseAllowedOrigins(undefined, false)).toEqual(["http://localhost:3000"]);
    expect(parseAllowedOrigins(" https://a.example.pk , https://b.example.pk ", true)).toEqual(["https://a.example.pk", "https://b.example.pk"]);
    expect(() => parseAllowedOrigins(undefined, true)).toThrow(/production/);
    expect(() => parseAllowedOrigins("*", false)).toThrow();
    expect(() => parseAllowedOrigins("null", false)).toThrow();
    expect(() => parseAllowedOrigins("https://a.example.pk/path", false)).toThrow();
    expect(() => parseAllowedOrigins("http://a.example.pk", true)).toThrow(/https/);
  });
});

describe("generic status mapping (report 3.1, 3.7, 3.8: do not reveal why)", () => {
  const cases: Array<[handler: string, command: keyof PatientApiCommands, result: Record<string, unknown>, status: number, code: string]> = [
    ["lookup", "lookupPatient", { ok: false, code: "INVALID_INPUT" }, 400, "INVALID_INPUT"],
    ["lookup", "lookupPatient", { ok: false, code: "RATE_LIMITED" }, 429, "RATE_LIMITED"],
    ["otpVerify", "verifyRegistrationOtp", { ok: false, code: "VERIFICATION_FAILED" }, 400, "VERIFICATION_FAILED"],
    ["setPassword", "setPatientPassword", { ok: false, code: "SETUP_FAILED" }, 400, "SETUP_FAILED"],
    ["login", "loginPatientWithPassword", { ok: false, code: "AUTHENTICATION_FAILED" }, 401, "AUTHENTICATION_FAILED"],
    ["loginOtpVerify", "verifyPatientLoginOtp", { ok: false, code: "AUTHENTICATION_FAILED" }, 401, "AUTHENTICATION_FAILED"],
    ["forgotVerify", "verifyForgotPasswordOtp", { ok: false, code: "VERIFICATION_FAILED" }, 400, "VERIFICATION_FAILED"],
    ["assistedVerify", "verifyAssistedRecovery", { ok: false, code: "VERIFICATION_FAILED" }, 400, "VERIFICATION_FAILED"],
    ["reset", "resetPatientPassword", { ok: false, code: "RESET_FAILED" }, 400, "RESET_FAILED"],
    ["refresh", "refreshPatientSession", { ok: false, code: "REFRESH_FAILED" }, 401, "REFRESH_FAILED"],
  ];
  it.each(cases)("%s: %s result %j gives %i %s with the fixed message", async (handler, command, result, status, code) => {
    const { api } = setup({ [command]: result });
    const r = await (api as unknown as Record<string, (r: Request) => Promise<Response>>)[handler]!(post({ cnic: CNIC, code: "123456", password: PASSWORD }, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r.status).toBe(status);
    const b = await json(r);
    expect(b.ok).toBe(false);
    expect(b.error!.code).toBe(code);
    expect(b.error!.correlationId).toBe("corr-1");
    expect(JSON.stringify(b)).not.toContain(CNIC);
    expect(JSON.stringify(b)).not.toContain(PASSWORD);
  });
  it("gives every sign-in failure the same body, whatever the internal reason", async () => {
    const a = setup({ loginPatientWithPassword: { ok: false, code: "AUTHENTICATION_FAILED" } });
    const b = setup({ verifyPatientLoginOtp: { ok: false, code: "AUTHENTICATION_FAILED" } });
    const ra = await json(await a.api.login(post({ cnic: CNIC, password: "wrong" })));
    const rb = await json(await b.api.loginOtpVerify(post({ cnic: CNIC, code: "000000" })));
    expect(ra.error!.message).toBe(rb.error!.message);
  });
  it("INVALID_PASSWORD carries the field and the policy text, and nothing else", async () => {
    const { api } = setup({ setPatientPassword: { ok: false, code: "INVALID_PASSWORD", field: "password", message: "Use at least 12 characters." } });
    const r = await api.setPassword(post({ setupToken: "S".repeat(43), password: "short", confirmPassword: "short" }));
    expect(r.status).toBe(422);
    expect((await json(r)).error).toEqual({ code: "INVALID_PASSWORD", message: "Use at least 12 characters.", field: "password", correlationId: "corr-1" });
  });
  it("registration INVALID_INPUT lists field NAMES only", async () => {
    const { api } = setup({ registerPatient: { ok: false, code: "INVALID_INPUT", invalidFields: ["phone", "dateOfBirth"] } });
    const r = await api.register(post({ cnic: CNIC, fullName: "A", phone: "123" }));
    expect(r.status).toBe(400);
    expect((await json(r)).error!.invalidFields).toEqual(["phone", "dateOfBirth"]);
  });
  it("recovery and OTP requests give the same success shape (the commands decide; the route adds nothing)", async () => {
    const { api } = setup();
    const a = await json(await api.forgot(post({ cnic: CNIC, phone: "03001234567" })));
    const b = await json(await api.loginOtpRequest(post({ cnic: CNIC })));
    const c = await json(await api.otpResend(post({ cnic: CNIC })));
    expect(a.data).toEqual({ otpValidSeconds: 300, resendCooldownSeconds: 60 });
    expect(b.data).toEqual(a.data);
    expect(c.data).toEqual(a.data);
  });
  it("returns the setup and reset tokens in the body (single use, hash-only on the server) and expiry as ISO text", async () => {
    const { api } = setup();
    const v = await json(await api.otpVerify(post({ cnic: CNIC, code: "123456" })));
    expect(v.data).toEqual({ setupToken: "S".repeat(43), expiresAt: "2026-11-15T10:10:00.000Z" });
    const f = await json(await api.forgotVerify(post({ cnic: CNIC, code: "123456" })));
    expect(f.data).toEqual({ resetToken: "T".repeat(43), expiresAt: "2026-11-15T10:10:00.000Z" });
  });
  it("set-password and reset-password do not sign anyone in (no token, no cookie)", async () => {
    const { api } = setup();
    for (const [h, body] of [
      [api.setPassword, { setupToken: "S".repeat(43), password: PASSWORD, confirmPassword: PASSWORD }],
      [api.reset, { resetToken: "T".repeat(43), password: PASSWORD, confirmPassword: PASSWORD }],
    ] as const) {
      const r = await h(post(body));
      expect(r.status).toBe(200);
      expect(setCookies(r)).toEqual([]);
      expect((await json(r)).data).toEqual({});
    }
  });
});

describe("sessions: access token in the body, refresh token only in an HttpOnly cookie (report 4D, 6, 7)", () => {
  it.each(["login", "loginOtpVerify"] as const)("%s sets the cookie and keeps the refresh token out of the body", async (h) => {
    const { api } = setup();
    const r = await api[h](post({ cnic: CNIC, password: PASSWORD, code: "123456" }));
    expect(r.status).toBe(200);
    const text = JSON.stringify(await json(r));
    expect(text).toContain(ACCESS);
    expect(text).not.toContain(REFRESH);
    const cookies = setCookies(r);
    expect(cookies).toHaveLength(1);
    const c = cookies[0]!;
    expect(c.startsWith(`kp_patient_refresh=${REFRESH};`)).toBe(true);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
    expect(c).toContain("Path=/api/v1/auth");
    expect(c).toContain(`Max-Age=${7 * 86400}`);
    expect(c).not.toContain("Secure");
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("uses the __Secure- name and the Secure flag in production", async () => {
    const { api } = setup({}, { secureCookies: true });
    const c = setCookies(await api.login(post({ cnic: CNIC, password: PASSWORD })))[0]!;
    expect(c.startsWith(`__Secure-kp_patient_refresh=${REFRESH};`)).toBe(true);
    expect(c).toContain("Secure");
    expect(c).toContain("HttpOnly");
  });
  it("login body has the access token and its times, and no session id, patient id, CNIC or phone", async () => {
    const { api } = setup();
    const b = await json(await api.login(post({ cnic: CNIC, password: PASSWORD })));
    expect(Object.keys(b.data!).sort(compareAsText)).toEqual(["accessExpiresAt", "accessToken", "sessionExpiresAt"]);
  });
  it("login failure sets no cookie and echoes nothing from the request", async () => {
    const { api } = setup({ loginPatientWithPassword: { ok: false, code: "AUTHENTICATION_FAILED" } });
    const r = await api.login(post({ cnic: CNIC, password: PASSWORD }));
    expect(setCookies(r)).toEqual([]);
    const text = JSON.stringify(await json(r));
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(CNIC);
  });
  it("refresh reads the cookie ONLY: a token in the body, a header or a bearer is never used", async () => {
    const { api, commands } = setup();
    await api.refresh(post({ refreshToken: REFRESH }, { authorization: `Bearer ${REFRESH}`, "x-refresh-token": REFRESH }));
    expect(commands.refreshPatientSession.mock.calls[0]![1].refreshToken).toBeUndefined();
    await api.refresh(post({}, { cookie: `a=1; ${refreshCookieName(false)}=${REFRESH}; b=2` }));
    expect(commands.refreshPatientSession.mock.calls[1]![1].refreshToken).toBe(REFRESH);
  });
  it("refresh success rotates the cookie and returns only a new access token", async () => {
    const { api } = setup();
    const r = await api.refresh(post({}, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r.status).toBe(200);
    expect(setCookies(r)[0]!.startsWith(`kp_patient_refresh=${"N".repeat(43)};`)).toBe(true);
    const b = await json(r);
    expect(b.data!.accessToken).toBe("access.2");
    expect(JSON.stringify(b)).not.toContain("N".repeat(43));
  });
  it("refresh failure clears the dead cookie; a throttled refresh keeps it", async () => {
    const dead = setup({ refreshPatientSession: { ok: false, code: "REFRESH_FAILED" } });
    const r1 = await dead.api.refresh(post({}, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r1.status).toBe(401);
    expect(setCookies(r1)[0]).toMatch(/^kp_patient_refresh=; .*Max-Age=0/);
    const limited = setup({ refreshPatientSession: { ok: false, code: "RATE_LIMITED" } });
    const r2 = await limited.api.refresh(post({}, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r2.status).toBe(429);
    expect(setCookies(r2)).toEqual([]);
  });
  it("logout is idempotent: it clears the cookie and answers 200 even when there is nothing to end", async () => {
    const { api, commands } = setup({ logoutPatient: { ok: false, code: "INVALID_INPUT" } });
    const r = await api.logout(post({}));
    expect(r.status).toBe(200);
    expect(setCookies(r)[0]).toMatch(/^kp_patient_refresh=; .*Max-Age=0/);
    expect(commands.logoutPatient.mock.calls[0]![1]).toMatchObject({ accessToken: undefined, refreshToken: undefined });
    await api.logout(post({}, { authorization: `Bearer ${ACCESS}`, cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(commands.logoutPatient.mock.calls[1]![1]).toMatchObject({ accessToken: ACCESS, refreshToken: REFRESH });
  });
  it("me passes only a well-formed bearer token to the command and exposes the patient id and method only", async () => {
    // Like the real command: no token, no session.
    const getCurrentPatient = vi.fn(async (_deps: unknown, input: { accessToken: unknown }) =>
      input.accessToken === ACCESS ? { ok: true, patientId: "p-1", patientSessionId: "s-1", authMethod: "PASSWORD" } : { ok: false, code: "UNAUTHENTICATED" },
    );
    const { api } = setup({ getCurrentPatient });
    const ok = await json(await api.me(get({ authorization: `Bearer ${ACCESS}` })));
    expect(ok.data).toEqual({ patientId: "p-1", authMethod: "PASSWORD" });
    for (const authorization of [undefined, "Basic abc", "Bearer", "Bearer a b", `bearer ${ACCESS}`]) {
      const r = await api.me(get(authorization ? { authorization } : {}));
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toBe("Bearer");
      expect((await json(r)).error!.code).toBe("UNAUTHENTICATED");
    }
    // a malformed header reaches the command as "no token", never as text
    expect(getCurrentPatient.mock.calls.slice(1).every((c) => c[1].accessToken === undefined)).toBe(true);
    const denied = setup({ getCurrentPatient: { ok: false, code: "UNAUTHENTICATED" } });
    const r = await denied.api.me(get({ authorization: `Bearer ${ACCESS}` }));
    expect(r.status).toBe(401);
  });
});

describe("failures never leak (report 7: no sensitive data in logs, generic errors)", () => {
  it("an unexpected error gives a generic 500, and the log has ids and error names only", async () => {
    const boom = new Error(`insert failed for cnic ${CNIC} password ${PASSWORD} token ${REFRESH}`);
    const { api, logs } = setup({ loginPatientWithPassword: async () => { throw boom; } });
    const r = await api.login(post({ cnic: CNIC, password: PASSWORD }, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r.status).toBe(500);
    const body = JSON.stringify(await json(r));
    expect(body).not.toContain(CNIC);
    expect(body).not.toContain(PASSWORD);
    expect(body).not.toContain("insert failed");
    expect((JSON.parse(body) as { error: { code: string } }).error.code).toBe("INTERNAL_ERROR");
    expect(logs).toEqual([{ correlationId: "corr-1", route: "auth/login", event: "unexpected_error", errorName: "Error", errorCode: undefined }]);
    const logText = JSON.stringify(logs);
    for (const secret of [CNIC, PASSWORD, REFRESH, "insert failed"]) expect(logText).not.toContain(secret);
  });
  it("a thrown AppError maps to its generic status, still with a fixed message", async () => {
    const { api, logs } = setup({ lookupPatient: async () => { throw new ValidationError("cnic 3520212345671 is odd", { field: "cnic" }); } });
    const r = await api.lookup(post({ cnic: CNIC }));
    expect(r.status).toBe(400);
    const b = await json(r);
    expect(b.error!.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(b)).not.toContain(CNIC);
    expect(logs[0]!.errorCode).toBe("VALIDATION");
    const forbidden = setup({ lookupPatient: async () => { throw new AppError("TENANT_VIOLATION", "secret detail"); } });
    expect((await forbidden.api.lookup(post({ cnic: CNIC }))).status).toBe(403);
  });
  it("a failing logout still clears the cookie", async () => {
    const { api } = setup({ logoutPatient: async () => { throw new Error("db down"); } });
    const r = await api.logout(post({}, { cookie: `${refreshCookieName(false)}=${REFRESH}` }));
    expect(r.status).toBe(500);
    expect(setCookies(r)[0]).toMatch(/Max-Age=0/);
  });
});

describe("http helpers", () => {
  it("readCookie finds a cookie among others and survives bad encoding", () => {
    const req = (cookie: string) => new Request("https://x.example", { headers: { cookie } });
    expect(readCookie(req("a=1; kp=abc; b=2"), "kp")).toBe("abc");
    expect(readCookie(req("a=1"), "kp")).toBeUndefined();
    expect(readCookie(req("kp=%E0%A4%A"), "kp")).toBeUndefined();
    expect(readCookie(new Request("https://x.example"), "kp")).toBeUndefined();
  });
  it("bearerToken accepts only `Bearer <token>`", () => {
    const req = (a?: string) => new Request("https://x.example", { headers: a ? { authorization: a } : {} });
    expect(bearerToken(req("Bearer abc.def-1_2"))).toBe("abc.def-1_2");
    expect(bearerToken(req("Bearer "))).toBeUndefined();
    expect(bearerToken(req("Token abc"))).toBeUndefined();
    expect(bearerToken(req())).toBeUndefined();
  });
  it("readJsonBody enforces the type and size directly", async () => {
    expect((await readJsonBody(post({ a: 1 }))).ok).toBe(true);
    expect(await readJsonBody(post("x".repeat(20)), 10)).toEqual({ ok: false, status: 413, code: "PAYLOAD_TOO_LARGE" });
  });
});
