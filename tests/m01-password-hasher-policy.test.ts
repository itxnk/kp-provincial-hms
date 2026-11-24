import { describe, expect, it } from "vitest";
import { DEV_LOGIN_POLICY, createArgon2Hasher, loadLoginPolicy } from "../src/modules/identity-access";

describe("loadLoginPolicy", () => {
  it("reads both values from the environment", () => {
    expect(loadLoginPolicy({ LOGIN_MAX_FAILED_ATTEMPTS: "4", LOGIN_LOCKOUT_SECONDS: "600" })).toEqual({ maxFailedAttempts: 4, lockoutSeconds: 600 });
  });
  it("falls back to the labelled dev placeholder outside production", () => {
    expect(loadLoginPolicy({ NODE_ENV: "development" })).toEqual(DEV_LOGIN_POLICY);
  });
  it("refuses to start in production without approved values", () => {
    expect(() => loadLoginPolicy({ NODE_ENV: "production" })).toThrow(/production/);
  });
  it("rejects zero, negative and non-numeric values", () => {
    for (const bad of ["0", "-1", "abc", "1.5"]) {
      expect(() => loadLoginPolicy({ LOGIN_MAX_FAILED_ATTEMPTS: bad, LOGIN_LOCKOUT_SECONDS: "600" })).toThrow();
    }
  });
});

// Needs `npm install @node-rs/argon2`.
describe("createArgon2Hasher", () => {
  const h = createArgon2Hasher();
  it("produces an Argon2id hash that verifies only the right password", async () => {
    const stored = await h.hash("correct-horse");
    expect(stored.startsWith("$argon2id$")).toBe(true);
    expect(stored).not.toContain("correct-horse");
    expect(await h.verify(stored, "correct-horse")).toBe(true);
    expect(await h.verify(stored, "wrong")).toBe(false);
  });
  it("salts every hash differently", async () => {
    expect(await h.hash("same")).not.toBe(await h.hash("same"));
  });
  it("treats a malformed stored hash as a non-match instead of throwing", async () => {
    expect(await h.verify("not-a-hash", "x")).toBe(false);
  });
});
