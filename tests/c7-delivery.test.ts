import { describe, expect, it, vi } from "vitest";
import { createHttpSmsClient, formatSmsPhone, loadSmsConfig, renderSmsBody } from "@/modules/identity-access/infra/sms-client";
import { createHttpEmailClient, loadEmailConfig } from "@/modules/identity-access/infra/email-client";
import { createPatientNoticeSender, createPatientOtpSender, createResetCodeSender } from "@/modules/identity-access/infra/delivery";

const smsEnv = {
  SMS_PROVIDER: "http",
  SMS_API_URL: "https://gw.example.test/send",
  SMS_API_AUTH_HEADER: "Authorization: Bearer k-123",
  SMS_API_BODY_TEMPLATE: '{"to":"{{to}}","from":"{{sender}}","text":"{{message}}"}',
  SMS_SENDER_ID: "KPHMS",
};
const okFetch = () => vi.fn(async (_u: unknown, _i?: unknown) => new Response("OK", { status: 200 })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const otp = { phone: "+923001234567", code: "123456", purpose: "REGISTRATION" as never, expiresAt: new Date(Date.now() + 5 * 60000) };

describe("C-7 SMS client", () => {
  it("formats phones", () => {
    expect(formatSmsPhone("+923001234567", "e164")).toBe("+923001234567");
    expect(formatSmsPhone("+923001234567", "digits")).toBe("923001234567");
    expect(formatSmsPhone("+923001234567", "local")).toBe("03001234567");
  });
  it("fills JSON placeholders without breaking on quotes", () => {
    const body = JSON.parse(renderSmsBody(loadSmsConfig(smsEnv), "+923001234567", 'say "hi"\nnow'));
    expect(body).toEqual({ to: "+923001234567", from: "KPHMS", text: 'say "hi"\nnow' });
  });
  it("url-encodes form bodies", () => {
    const cfg = loadSmsConfig({ ...smsEnv, SMS_API_CONTENT_TYPE: "form", SMS_API_BODY_TEMPLATE: "to={{to}}&text={{message}}", SMS_PHONE_FORMAT: "digits" });
    expect(renderSmsBody(cfg, "+923001234567", "a b&c")).toBe("to=923001234567&text=a%20b%26c");
  });
  it("sends one POST with the auth header", async () => {
    const f = okFetch();
    await createHttpSmsClient(loadSmsConfig(smsEnv), f).send("+923001234567", "hello");
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gw.example.test/send");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k-123");
  });
  it("fails without leaking the message, the number or the key", async () => {
    const f = vi.fn(async () => new Response("bad", { status: 500 })) as unknown as typeof fetch;
    const err = await createHttpSmsClient(loadSmsConfig(smsEnv), f).send("+923001234567", "code 999999").catch((e: Error) => e);
    expect((err as Error).message).toBe("SMS provider rejected the message (HTTP 500)");
    const net = await createHttpSmsClient(loadSmsConfig(smsEnv), (async () => { throw new Error("socket +923001234567"); }) as unknown as typeof fetch).send("+923001234567", "x").catch((e: Error) => e);
    expect((net as Error).message).not.toContain("+92");
  });
  it("checks the success text when configured", async () => {
    const cfg = loadSmsConfig({ ...smsEnv, SMS_API_SUCCESS_CONTAINS: "queued" });
    await expect(createHttpSmsClient(cfg, (async () => new Response("queued", { status: 200 })) as unknown as typeof fetch).send("+923001234567", "x")).resolves.toBeUndefined();
    await expect(createHttpSmsClient(cfg, (async () => new Response("error", { status: 200 })) as unknown as typeof fetch).send("+923001234567", "x")).rejects.toThrow("did not confirm");
  });
  it("rejects bad settings by name, never by value", () => {
    expect(() => loadSmsConfig({})).toThrow("SMS_API_URL, SMS_API_BODY_TEMPLATE");
    expect(() => loadSmsConfig({ ...smsEnv, NODE_ENV: "production", SMS_API_URL: "http://x.test" })).toThrow("https in production");
    expect(() => loadSmsConfig({ ...smsEnv, SMS_API_BODY_TEMPLATE: "not json" })).toThrow("JSON object");
    expect(() => loadSmsConfig({ ...smsEnv, SMS_API_AUTH_HEADER: "nocolon" })).toThrow("SMS_API_AUTH_HEADER");
  });
});

describe("C-7 email client", () => {
  const env = { EMAIL_API_KEY: "e-key", EMAIL_FROM: "KP HMS <no-reply@x.test>" };
  it("posts a Resend-style JSON body with a Bearer key", async () => {
    const f = okFetch();
    await createHttpEmailClient(loadEmailConfig(env), f).send("a@b.test", "Subj", "Body");
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer e-key");
    expect(JSON.parse(init.body as string)).toEqual({ from: env.EMAIL_FROM, to: ["a@b.test"], subject: "Subj", text: "Body" });
  });
  it("fails with the status only", async () => {
    const f = vi.fn(async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    await expect(createHttpEmailClient(loadEmailConfig(env), f).send("a@b.test", "s", "t")).rejects.toThrow("(HTTP 403)");
  });
  it("names missing settings", () => expect(() => loadEmailConfig({})).toThrow("EMAIL_API_KEY, EMAIL_FROM"));
});

describe("C-7 sender selection", () => {
  it("uses the real SMS sender when SMS_PROVIDER=http, with the code in the text", async () => {
    const f = okFetch();
    await createPatientOtpSender(smsEnv, f).send(otp);
    const init = ((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string).text).toContain("123456");
  });
  it("sends the phone-changed notice to the OLD number with only the masked new one", async () => {
    const f = okFetch();
    await createPatientNoticeSender(smsEnv, f).send({ kind: "PHONE_CHANGED", phone: "+923001234567", newPhoneMasked: "+92345*****23", at: new Date() });
    const init = ((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit])[1];
    const b = JSON.parse(init.body as string);
    expect(b.to).toBe("+923001234567");
    expect(b.text).toContain("+92345*****23");
  });
  it("sends the reset code by email", async () => {
    const f = okFetch();
    await createResetCodeSender({ EMAIL_PROVIDER: "http", EMAIL_API_KEY: "k", EMAIL_FROM: "x@y.test" }, f).send({ email: "s@h.test", fullName: "Dr A", code: "654321", expiresAt: new Date() });
    const init = ((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string).text).toContain("654321");
  });
  it("keeps the development flow when nothing is set", async () => {
    const f = okFetch();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await createPatientOtpSender({ NODE_ENV: "development" }, f).send(otp);
    expect(f).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
  it("refuses to send in production when no provider is set", async () => {
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      await expect(createPatientOtpSender({}, okFetch()).send(otp)).rejects.toThrow("No OTP delivery provider");
      await expect(createResetCodeSender({}, okFetch()).send({ email: "a@b.test", fullName: "A", code: "1", expiresAt: new Date() })).rejects.toThrow("No reset-code delivery provider");
    } finally { (process.env as Record<string, string>).NODE_ENV = prev ?? "test"; }
  });
  it("rejects an unknown provider value and a half-configured provider", () => {
    expect(() => createPatientOtpSender({ SMS_PROVIDER: "twilio" })).toThrow('must be "simulated" or "http"');
    expect(() => createPatientOtpSender({ SMS_PROVIDER: "http" })).toThrow("SMS_API_URL");
  });
});
