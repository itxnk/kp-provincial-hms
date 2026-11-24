// PD-6 (V1.2 s.5, D-73): the signed file link. Pure: injected clock and nonce, no database.
import { describe, expect, it } from "vitest";
import { createDevFileUrlSigner, FILE_URL_TTL_SECONDS, loadDevFileUrlSigner } from "@/modules/patient-care";

const KEY = Buffer.alloc(32, 9);
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const R1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const R2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const KEY_PATH = "records/2026/11/synthetic-report.pdf";
const T0 = new Date("2026-11-17T10:00:00.000Z");
const input = (over: Partial<{ patientId: string; recordId: string; storageKey: string; now: Date }> = {}) => ({ patientId: P1, recordId: R1, storageKey: KEY_PATH, now: T0, ...over });
const signer = (nonce?: () => string) => createDevFileUrlSigner({ key: KEY, baseUrl: "https://files.example.invalid/dev/", ...(nonce ? { nonce } : {}) });

describe("FileUrlSigner (dev adapter)", () => {
  it("the lifetime is 15 minutes and expiresAt is exactly now + 15 minutes", () => {
    expect(FILE_URL_TTL_SECONDS).toBe(900);
    expect(signer().sign(input()).expiresAt).toBe("2026-11-17T10:15:00.000Z");
  });
  it("a link works until the 15th minute and is expired from that instant on", () => {
    const s = signer();
    const { url } = s.sign(input());
    expect(s.verify(url, input({ now: T0 }))).toBe("ok");
    expect(s.verify(url, input({ now: new Date(T0.getTime() + 899_999) }))).toBe("ok");
    expect(s.verify(url, input({ now: new Date(T0.getTime() + 900_000) }))).toBe("expired");
    expect(s.verify(url, input({ now: new Date(T0.getTime() + 3_600_000) }))).toBe("expired");
  });
  it("is bound to the patient, the record and the stored file", () => {
    const s = signer();
    const { url } = s.sign(input());
    expect(s.verify(url, input({ patientId: P2 }))).toBe("invalid");
    expect(s.verify(url, input({ recordId: R2 }))).toBe("invalid");
    expect(s.verify(url, input({ storageKey: "records/other.pdf" }))).toBe("invalid");
    // the same signature moved onto another record's path is also refused
    expect(s.verify(url.replace(R1, R2), input({ recordId: R2 }))).toBe("invalid");
  });
  it("every call makes a NEW link for the same record", () => {
    const s = signer();
    const a = s.sign(input());
    const b = s.sign(input());
    expect(a.url).not.toBe(b.url);
    expect(s.verify(a.url, input())).toBe("ok");
    expect(s.verify(b.url, input())).toBe("ok");
  });
  it("a changed expiry, nonce or signature is refused (no extending a link)", () => {
    const s = signer(() => "0123456789abcdef");
    const { url } = s.sign(input());
    const u = new URL(url);
    const e = Number(u.searchParams.get("e"));
    expect(s.verify(url.replace(`e=${e}`, `e=${e + 3600}`), input())).toBe("invalid");
    expect(s.verify(url.replace("n=0123456789abcdef", "n=fedcba9876543210"), input())).toBe("invalid");
    expect(s.verify(url.replace(/s=[0-9a-f]{4}/, "s=0000"), input())).toBe("invalid");
    expect(s.verify(url.replace(/&s=.*/, ""), input())).toBe("invalid");
    expect(s.verify("not a url", input())).toBe("invalid");
  });
  it("a link made with another key is refused", () => {
    const other = createDevFileUrlSigner({ key: Buffer.alloc(32, 1), baseUrl: "https://files.example.invalid/dev" });
    expect(signer().verify(other.sign(input()).url, input())).toBe("invalid");
  });
  it("neither the storage key nor the patient id is in the link", () => {
    const { url } = signer().sign(input());
    expect(url).not.toContain(KEY_PATH);
    expect(url).not.toContain("synthetic-report");
    expect(url).not.toContain(P1);
    expect(url.startsWith(`https://files.example.invalid/dev/${R1}?`)).toBe(true);
  });
  it("a key shorter than 32 bytes is refused", () => {
    expect(() => createDevFileUrlSigner({ key: Buffer.alloc(16), baseUrl: "https://x.invalid" })).toThrow(/32 bytes/);
  });
  it("production refuses to start the dev signer; development and test can", () => {
    expect(() => loadDevFileUrlSigner({ NODE_ENV: "production" })).toThrow(/production/);
    expect(loadDevFileUrlSigner({ NODE_ENV: "development" }).sign(input()).url).toContain("/dev-files/");
    expect(loadDevFileUrlSigner({ FILE_URL_SIGNING_KEY: "k".repeat(40), FILE_URL_BASE: "https://f.invalid/x" }).sign(input()).url.startsWith("https://f.invalid/x/")).toBe(true);
  });
});
