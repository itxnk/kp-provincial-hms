// C-5 (frontend): the phone-change helpers and the two proposed routes as the shared client reads them. No database, no browser.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { phoneChangeProblem, phoneTail, readOtpTimes } from "../src/lib/patient-phone-change";
import { portalFetch, resetPortalSession } from "../src/lib/patient-portal-client";
import { rememberAccessToken } from "../src/lib/patient-session-store";

const old = globalThis.fetch;
beforeEach(() => { resetPortalSession(); rememberAccessToken("t"); });
afterEach(() => { globalThis.fetch = old; });
const reply = (status: number, body: unknown) => { globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch; };

describe("readOtpTimes", () => {
  it("accepts two positive numbers and rounds down", () => expect(readOtpTimes({ validSeconds: 300.9, cooldownSeconds: 60 })).toEqual({ validSeconds: 300, cooldownSeconds: 60 }));
  it("refuses a missing, zero, negative, text or non-object value (no guessed time)", () => {
    for (const v of [null, undefined, "x", [], {}, { validSeconds: 300 }, { validSeconds: 0, cooldownSeconds: 60 }, { validSeconds: 300, cooldownSeconds: -1 }, { validSeconds: "300", cooldownSeconds: 60 }]) expect(readOtpTimes(v)).toBeNull();
  });
});

describe("phoneChangeProblem", () => {
  it("empty box", () => expect(phoneChangeProblem("  ", "+923001234567")).toMatch(/Enter your new/));
  it("the same number in any written form is noticed", () => {
    for (const v of ["03001234567", "+923001234567", "923001234567", "0300 123 4567", "0300-1234567"]) expect(phoneChangeProblem(v, "+923001234567")).toMatch(/already/);
  });
  it("a different number passes; no number on file passes", () => {
    expect(phoneChangeProblem("03451112223", "+923001234567")).toBeNull();
    expect(phoneChangeProblem("03001234567", null)).toBeNull();
  });
  it("phoneTail keeps the last 10 digits", () => { expect(phoneTail("+92 300 1234567")).toBe("3001234567"); expect(phoneTail("123")).toBe("123"); });
});

describe("the proposed routes through the portal client", () => {
  it("request: ok carries the timers", async () => {
    reply(200, { success: true, data: { validSeconds: 300, cooldownSeconds: 60 } });
    const r = await portalFetch("profile/phone/request", { method: "POST", body: { phone: "03451112223" } });
    expect(r.kind === "ok" && readOtpTimes(r.data)).toEqual({ validSeconds: 300, cooldownSeconds: 60 });
  });
  it("verify: a wrong code is an invalid result with a field named code", async () => {
    reply(400, { success: false, message: "Some details are missing or not valid.", errors: [{ field: "code", message: "That code is not right." }], statusCode: 400 });
    expect(await portalFetch("profile/phone/verify", { method: "POST", body: { code: "000000" } })).toMatchObject({ kind: "invalid", errors: [{ field: "code", message: "That code is not right." }] });
  });
  it("verify: 429 keeps Retry-After, 409 keeps the server's sentence", async () => {
    globalThis.fetch = (async () => new Response("{}", { status: 429, headers: { "Retry-After": "42" } })) as unknown as typeof fetch;
    expect(await portalFetch("profile/phone/verify", { method: "POST", body: { code: "123456" } })).toMatchObject({ kind: "rate_limited", retryAfter: 42 });
    reply(409, { success: false, message: "This code is no longer valid. Request a new one.", statusCode: 409 });
    expect(await portalFetch("profile/phone/verify", { method: "POST", body: { code: "123456" } })).toEqual({ kind: "conflict", message: "This code is no longer valid. Request a new one." });
  });
});

describe("the profile screen", () => {
  const view = readFileSync("src/app/patient/profile/profile-view.tsx", "utf8");
  it("no longer sends the phone through PATCH /profile", () => {
    expect(view).not.toMatch(/body\.phone/);
    expect(view).toMatch(/<PhoneChange /);
  });
});
