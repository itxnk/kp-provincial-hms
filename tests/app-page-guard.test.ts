import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to), notFound: () => notFound() }));

import { guardPage } from "../src/lib/page-guard";
import { ForbiddenError, NotFoundError, TenantViolationError, UnauthenticatedError, ValidationError } from "../src/shared/errors";

beforeEach(() => {
  redirect.mockClear();
  notFound.mockClear();
});

describe("guardPage", () => {
  it("returns the loaded value", async () => {
    expect(await guardPage(async () => 42)).toBe(42);
  });
  it("sends UNAUTHENTICATED to the login page", async () => {
    await expect(guardPage(async () => { throw new UnauthenticatedError(); })).rejects.toThrow("NEXT_REDIRECT:/login?reason=ended");
  });
  it("sends FORBIDDEN and TENANT_VIOLATION to /access-denied", async () => {
    await expect(guardPage(async () => { throw new ForbiddenError(); })).rejects.toThrow("NEXT_REDIRECT:/access-denied");
    await expect(guardPage(async () => { throw new TenantViolationError(); })).rejects.toThrow("NEXT_REDIRECT:/access-denied");
  });
  it("turns NOT_FOUND into the 404 page", async () => {
    await expect(guardPage(async () => { throw new NotFoundError(); })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(redirect).not.toHaveBeenCalled();
  });
  it("rethrows other errors untouched", async () => {
    const e = new ValidationError("x");
    await expect(guardPage(async () => { throw e; })).rejects.toBe(e);
    expect(redirect).not.toHaveBeenCalled();
    expect(notFound).not.toHaveBeenCalled();
  });
});
