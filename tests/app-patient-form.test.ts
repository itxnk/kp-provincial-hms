// PA-7: input rules and the browser-side API caller for the patient screens. No database, no browser.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { callApi, describeFailure } from "../src/lib/patient-client";
import { digitsOnly, formatCountdown, isCnic, isOtpCode, isPastIsoDate, isPkMobile } from "../src/lib/patient-form";

describe("patient input rules", () => {
  it("CNIC: 13 digits, dashes and spaces allowed, letters not", () => {
    expect(digitsOnly("12345-1234567-1")).toBe("1234512345671");
    expect(isCnic("12345-1234567-1")).toBe(true);
    expect(isCnic("1234512345671")).toBe(true);
    for (const v of ["", "1234", "12345123456712", "123451234567a"]) expect(isCnic(v)).toBe(false);
  });
  it("OTP: exactly six digits", () => {
    expect(isOtpCode(" 123456 ")).toBe(true);
    for (const v of ["12345", "1234567", "12a456", ""]) expect(isOtpCode(v)).toBe(false);
  });
  it("mobile: the forms the server accepts, mobile only", () => {
    for (const v of ["0300 1234567", "+923001234567", "03001234567", "923001234567", "00923001234567", "3001234567", "0300-1234567"]) expect(isPkMobile(v)).toBe(true);
    for (const v of ["0211234567", "0400 1234567", "abc", "", "+92300123456"]) expect(isPkMobile(v)).toBe(false);
  });
  it("date of birth: a real date, not in the future", () => {
    const today = new Date("2026-11-15T00:00:00Z");
    expect(isPastIsoDate("2000-02-29", today)).toBe(true);
    for (const v of ["2026-02-31", "2999-01-01", "01-01-2000", "", "2026-11-16"]) expect(isPastIsoDate(v, today)).toBe(false);
  });
  it("countdown text", () => {
    expect(formatCountdown(125)).toBe("2:05");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(-3)).toBe("0:00");
    expect(formatCountdown(59.9)).toBe("0:59");
  });
});

type Seen = { url: string; init: RequestInit };
function stubFetch(respond: () => Response | Promise<Response>): Seen[] {
  const seen: Seen[] = [];
  (globalThis as { fetch: unknown }).fetch = async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return respond();
  };
  return seen;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("callApi", () => {
  it("returns data on success and sends JSON, the bearer token and same-origin credentials", async () => {
    const seen = stubFetch(() => json(200, { ok: true, data: { proceed: true }, meta: { correlationId: "c" } }));
    const r = await callApi<{ proceed: boolean }>("patients/lookup", { body: { cnic: "1" }, token: "tok" });
    expect(r).toEqual({ ok: true, data: { proceed: true } });
    expect(seen[0]!.url).toBe("/api/v1/patients/lookup");
    expect(seen[0]!.init.method).toBe("POST");
    expect(seen[0]!.init.credentials).toBe("same-origin");
    expect((seen[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect((seen[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });
  it("a GET sends no body and no content type", async () => {
    const seen = stubFetch(() => json(200, { ok: true, data: {} }));
    await callApi("auth/me", { method: "GET", token: "t" });
    expect(seen[0]!.init.body).toBe(undefined);
    expect((seen[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe(undefined);
  });
  it("maps a failure to the server's fixed message, code, reference and invalid fields", async () => {
    stubFetch(() => json(400, { ok: false, error: { code: "INVALID_INPUT", message: "Some details are missing or not valid.", correlationId: "abcdef12-0000", invalidFields: ["phone", "dateOfBirth", 7] } }));
    const r = await callApi("patients/register", { body: {} });
    expect(r).toEqual({ ok: false, status: 400, code: "INVALID_INPUT", message: "Some details are missing or not valid.", correlationId: "abcdef12-0000", invalidFields: ["phone", "dateOfBirth"] });
    if (!r.ok) expect(describeFailure(r)).toBe("Some details are missing or not valid. Check: mobile number, date of birth. (Reference abcdef12)");
  });
  it("a network error is a friendly failure, not a throw", async () => {
    stubFetch(() => Promise.reject(new TypeError("fetch failed")));
    const r = await callApi("auth/login", { body: {} });
    expect(r).toEqual({ ok: false, code: "NETWORK", message: "Can't reach the server. Check your connection and try again.", status: 0 });
  });
  it("a reply that is not the API's shape never shows its text", async () => {
    stubFetch(() => new Response("<html>stack trace secret</html>", { status: 502 }));
    const r = await callApi("auth/login", { body: {} });
    expect(r).toEqual({ ok: false, code: "INTERNAL_ERROR", message: "Something went wrong. Try again later.", status: 502 });
  });
});

describe("secrets stay out of browser storage (report 6)", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  walk(join(process.cwd(), "src/app/patient"));
  files.push(join(process.cwd(), "src/lib/patient-client.ts"), join(process.cwd(), "src/lib/patient-form.ts"));
  it("no patient screen or helper touches local storage, session storage, IndexedDB or document.cookie", () => {
    expect(files.length > 8).toBe(true);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(/localStorage|sessionStorage|indexedDB|document\.cookie/.test(src)).toBe(false);
    }
  });
  it("no screen puts a password or a code in React state or in a URL", () => {
    for (const f of files.filter((x) => x.endsWith(".tsx"))) {
      const src = readFileSync(f, "utf8");
      expect(/useState\([^)]*(password|Password|code)\b/.test(src)).toBe(false);
      expect(/(router\.(push|replace)|href)=?\(?[^\n]*\?(cnic|code|password|token)/.test(src)).toBe(false);
    }
  });
});
