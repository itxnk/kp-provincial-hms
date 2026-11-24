// C-8: the cookie that carries the "password step done, second step pending" token. The cookie jar is faked; no server is needed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = { set: vi.fn(), get: vi.fn(), delete: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("@/modules/identity-access", () => ({ MFA_CHALLENGE_SECONDS: 300 }));

import { MFA_COOKIE, clearMfaChallenge, readMfaChallenge, setMfaChallenge } from "../src/lib/mfa-challenge";

beforeEach(() => {
  jar.set.mockClear();
  jar.get.mockReset();
  jar.delete.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("MFA challenge cookie", () => {
  it("is stored httpOnly, lax, site-wide and for the challenge lifetime", async () => {
    await setMfaChallenge("token-1");
    expect(jar.set).toHaveBeenCalledTimes(1);
    expect(jar.set).toHaveBeenCalledWith(MFA_COOKIE, "token-1", { httpOnly: true, sameSite: "lax", secure: false, path: "/", maxAge: 300 });
  });

  it("is read back, or undefined when the cookie is absent", async () => {
    jar.get.mockReturnValueOnce({ name: MFA_COOKIE, value: "token-2" });
    expect(await readMfaChallenge()).toBe("token-2");
    expect(jar.get).toHaveBeenCalledWith(MFA_COOKIE);
    jar.get.mockReturnValueOnce(undefined);
    expect(await readMfaChallenge()).toBeUndefined();
  });

  it("is deleted by name", async () => {
    await clearMfaChallenge();
    expect(jar.delete).toHaveBeenCalledWith(MFA_COOKIE);
  });

  it("uses the __Host- prefix and the secure flag in production only", async () => {
    expect(MFA_COOKIE).toBe("kp_mfa");
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const prod = await import("../src/lib/mfa-challenge");
    expect(prod.MFA_COOKIE).toBe("__Host-kp_mfa");
    await prod.setMfaChallenge("token-3");
    expect(jar.set).toHaveBeenCalledWith("__Host-kp_mfa", "token-3", expect.objectContaining({ secure: true, httpOnly: true, path: "/" }));
  });
});
