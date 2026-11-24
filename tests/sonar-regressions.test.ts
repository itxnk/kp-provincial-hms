// Regression tests for the SonarQube review (21 Nov 2026): the code that replaced regular expressions and bare sorts must behave exactly as before.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { compareCodeUnits } from "@/shared/compare";
import { isPlausibleEmail } from "@/shared/email-format";
import { canonicalJson, hashAuditEvent } from "@/shared/audit-outbox";
import { createCleanupHandler } from "@/lib/cron/cleanup-handler";
import { createDevFileUrlSigner } from "@/modules/patient-care/domain/file-url-signer";
import { pickNavPermissions } from "@/app/(portal)/shell/nav";
import { deterministicUuid } from "@/modules/identity-access/seed/seed-access-catalogue";
import { PASSWORD_HASH_ALGORITHM } from "@/modules/identity-access/domain/password-hasher";

describe("compareCodeUnits (issues 002, 003, 004)", () => {
  it("orders exactly like the default sort: UTF-16 code units, capitals before lower case", () => {
    const values = ["b.read", "B.read", "a.write", "a.Write", "_x", "é", "z", "Z", "10", "9", ""];
    expect([...values].sort(compareCodeUnits)).toEqual([...values].sort());
  });
  it("is not locale-dependent: capitals first, whatever the machine's language", () => {
    expect(["b", "A", "a", "B"].sort(compareCodeUnits)).toEqual(["A", "B", "a", "b"]);
  });
  it("returns 0 only for equal strings", () => {
    expect(compareCodeUnits("a", "a")).toBe(0);
    expect(compareCodeUnits("a", "b")).toBeLessThan(0);
    expect(compareCodeUnits("b", "a")).toBeGreaterThan(0);
  });
});

describe("canonicalJson (issue 004)", () => {
  it("gives the same text for objects whose keys were inserted in a different order, at every depth", () => {
    const a = { z: 1, a: { y: [1, { q: 1, b: 2 }], c: null }, B: "x" };
    const b = { B: "x", a: { c: null, y: [1, { b: 2, q: 1 }] }, z: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe('{"B":"x","a":{"c":null,"y":[1,{"b":2,"q":1}]},"z":1}');
  });
  it("drops undefined values and keeps array order", () => {
    expect(canonicalJson({ b: undefined, a: 1 })).toBe('{"a":1}');
    expect(canonicalJson([3, 1, 2])).toBe("[3,1,2]");
  });
  it("hashes equivalent events to the same SHA-256 and different events to a different one", () => {
    const h1 = hashAuditEvent({ action: "x", scope: "PROVINCE", n: 1 }, null);
    const h2 = hashAuditEvent({ n: 1, scope: "PROVINCE", action: "x" }, null);
    expect(h1.equals(h2)).toBe(true);
    expect(h1).toHaveLength(32);
    expect(hashAuditEvent({ action: "x", scope: "PROVINCE", n: 2 }, null).equals(h1)).toBe(false);
    expect(hashAuditEvent({ action: "x", scope: "PROVINCE", n: 1 }, h1).equals(h1)).toBe(false);
  });
  it("matches the value the old default-sort code produced (stored audit hashes must not change)", () => {
    const fields = { action: "iam.login", actorType: "USER", Zeta: 1, alpha: [2, 1] };
    const legacy = (v: unknown): string => {
      if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
      if (Array.isArray(v)) return `[${v.map(legacy).join(",")}]`;
      const o = v as Record<string, unknown>;
      return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${legacy(o[k])}`).join(",")}}`;
    };
    expect(canonicalJson(fields)).toBe(legacy(fields));
    expect(createHash("sha256").update(canonicalJson({ ...fields, previousHash: null })).digest().equals(hashAuditEvent(fields, null))).toBe(true);
  });
});

describe("pickNavPermissions (issue 002)", () => {
  const groups = [{ label: "g", items: [{ label: "a", href: "/a", permission: "user.account.manage" }, { label: "b", href: "/b", permission: "Session.revoke" }, { label: "c", href: "/c", permission: "bed.manage" }, { label: "d", href: "/d" }] }];
  it("keeps only the codes a menu asks for, in code-unit order (upper case first), whatever the order granted", () => {
    expect(pickNavPermissions(new Set(["user.account.manage", "other.code", "bed.manage", "Session.revoke"]), groups as never)).toEqual(["Session.revoke", "bed.manage", "user.account.manage"]);
    expect(pickNavPermissions(new Set(["bed.manage", "Session.revoke", "user.account.manage"]), groups as never)).toEqual(["Session.revoke", "bed.manage", "user.account.manage"]);
  });
  it("is empty when nothing asked for is granted", () => {
    expect(pickNavPermissions(new Set(["x.y"]), groups as never)).toEqual([]);
  });
});

describe("isPlausibleEmail (issues 012, 013)", () => {
  // The pattern the code used before: kept here only to prove the replacement accepts and refuses the same values.
  const legacy = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const samples = [
    "a@b.co", "first.last@hospital.kp.gov.pk", "a+tag@x.io", "a@b.c", "a@b.", "a@.b", "a@..", "a@.b.", "a@b..c", "@b.co", "a@", "a@b", "a b@c.de", "a@b c.de",
    "a@@b.co", "a@b@c.de", "", " ", "a@b.co ", " a@b.co", "a\t@b.co", "a@b.co\n", "ab.co", "a@b.c.d", "ü@b.de", "a@b\u00a0.co", "a@b\u3000.co", "x".repeat(300) + "@y.z",
  ];
  it("accepts and refuses exactly the same values as the old pattern", () => {
    for (const v of samples) expect(isPlausibleEmail(v), JSON.stringify(v)).toBe(legacy.test(v));
  });
  it("accepts normal addresses and refuses the broken ones", () => {
    for (const ok of ["a@b.co", "first.last@hospital.kp.gov.pk"]) expect(isPlausibleEmail(ok)).toBe(true);
    for (const bad of ["", "no-at.example.com", "@b.co", "a@", "a@b", "a@b.", "a@.b", "a b@c.de", "a@b@c.de"]) expect(isPlausibleEmail(bad), bad).toBe(false);
  });
  it("stays fast on long hostile input (no backtracking)", () => {
    const start = Date.now();
    isPlausibleEmail("a@" + "a.".repeat(50_000) + " ");
    isPlausibleEmail("@".repeat(100_000));
    isPlausibleEmail("a".repeat(100_000) + "@" + "b".repeat(100_000));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe("cron bearer secret (issue 011)", () => {
  const SECRET = "s".repeat(40);
  const handler = createCleanupHandler({ secret: SECRET, run: async () => ({ removed: 0, rounds: 1, more: false }), newId: () => "cid" } as never);
  const call = (headers: Record<string, string>) => handler.post(new Request("http://x/api/internal/cron/pa-cleanup", { method: "POST", headers }));
  it("accepts the secret in x-cron-secret, or as a Bearer token in any letter case with extra spaces", async () => {
    const accepted: Record<string, string>[] = [{ "x-cron-secret": SECRET }, { authorization: `Bearer ${SECRET}` }, { authorization: `bearer   ${SECRET}` }, { authorization: `  BEARER\t${SECRET}  ` }];
    for (const h of accepted) expect((await call(h)).status, JSON.stringify(h)).toBe(200);
  });
  it("refuses empty, wrong, missing and badly shaped values", async () => {
    const refused: Record<string, string>[] = [{}, { authorization: "Bearer" }, { authorization: "Bearer " }, { authorization: `Bearer${SECRET}` }, { authorization: `Basic ${SECRET}` }, { authorization: `Bearer ${SECRET}x` }, { "x-cron-secret": "wrong" }, { "x-cron-secret": "" }];
    for (const h of refused) expect((await call(h)).status, JSON.stringify(h)).toBe(401);
  });
  it("handles a very long header quickly", async () => {
    const start = Date.now();
    expect((await call({ authorization: "Bearer " + " ".repeat(50_000) + "x" })).status).toBe(401);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe("file URL signer base URL (issue 014)", () => {
  const key = Buffer.alloc(32, 1);
  const urlFor = (baseUrl: string) => createDevFileUrlSigner({ key, baseUrl, nonce: () => "n" }).sign({ patientId: "p", recordId: "r", storageKey: "k/a.pdf", now: new Date("2026-11-21T00:00:00Z") }).url;
  it("removes every trailing slash, and only trailing ones", () => {
    const plain = urlFor("https://files.example");
    expect(urlFor("https://files.example/")).toBe(plain);
    expect(urlFor("https://files.example///")).toBe(plain);
    expect(urlFor("https://files.example/base/")).toBe(plain.replace("https://files.example", "https://files.example/base"));
    expect(plain.startsWith("https://files.example/")).toBe(true);
    expect(plain.startsWith("https://files.example//")).toBe(false);
  });
  it("copes with a base made only of slashes and with a long run of slashes", () => {
    expect(() => urlFor("/")).not.toThrow();
    expect(() => urlFor("https://x.example" + "/".repeat(100_000))).not.toThrow();
  });
});

describe("identifiers that look like secrets to a scanner (issues 001, 006)", () => {
  it("deterministicUuid is a stable version-8 UUID (SHA-256, no SHA-1): same name, same id; different name, different id", () => {
    const a = deterministicUuid("role:HOSPITAL_ADMIN");
    expect(a).toBe(deterministicUuid("role:HOSPITAL_ADMIN"));
    expect(a).not.toBe(deterministicUuid("role:SUPER_ADMIN"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it("PASSWORD_HASH_ALGORITHM is only the algorithm label stored beside a hash", () => {
    expect(PASSWORD_HASH_ALGORITHM).toBe("ARGON2ID_V1");
  });
  it("deterministicUuid is the SHA-256 construction: first 16 bytes of SHA-256(namespace + name), version and variant bits set", () => {
    const ns = Buffer.from("6f1d3a52-8c47-4e0b-9a13-5b2e7c9d4a10".replace(/-/g, ""), "hex");
    const h = createHash("sha256").update(ns).update("hospital:LRH").digest();
    h[6] = (h[6]! & 0x0f) | 0x80;
    h[8] = (h[8]! & 0x3f) | 0x80;
    const x = h.subarray(0, 16).toString("hex");
    expect(deterministicUuid("hospital:LRH")).toBe(`${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`);
  });
});
