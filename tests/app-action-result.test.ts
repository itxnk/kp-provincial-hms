import { describe, expect, it } from "vitest";
import { toActionFailure, toActionResult, pageGuardTarget, fieldErrorsOf } from "../src/lib/action-result";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TenantViolationError,
  UnauthenticatedError,
  ValidationError,
} from "../src/shared/errors";

const opts = { correlationId: "corr-1", newId: () => "cmd-1", now: () => new Date("2026-11-14T10:00:00.000Z"), log: () => {} };

// Things a screen must never learn from a message.
const LEAKS = ["role.assignment.manage", "user.account.manage", "session.revoke", "locked", "exists", "hospital 1234", "SELECT", "stack"];
const noLeak = (r: unknown) => {
  const text = JSON.stringify(r);
  for (const l of LEAKS) expect(text.toLowerCase()).not.toContain(l.toLowerCase());
};

describe("toActionResult", () => {
  it("wraps a result with meta", async () => {
    const r = await toActionResult(async () => ({ assignmentId: "a1" }), opts);
    expect(r).toEqual({
      ok: true,
      data: { assignmentId: "a1" },
      meta: { commandId: "cmd-1", correlationId: "corr-1", completedAt: "2026-11-14T10:00:00.000Z" },
    });
  });

  it("generates ids when none are given", async () => {
    const r = await toActionResult(async () => 1);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.meta.correlationId).toMatch(/^[0-9a-f-]{36}$/);
      expect(r.meta.commandId).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it("maps UNAUTHENTICATED", async () => {
    const r = await toActionResult(async () => { throw new UnauthenticatedError("session 9f stale sessionVersion"); }, opts);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("UNAUTHENTICATED");
      expect(r.error.retryable).toBe(false);
      expect(r.error.correlationId).toBe("corr-1");
    }
    noLeak(r);
    expect(JSON.stringify(r)).not.toContain("sessionVersion");
  });

  it("maps FORBIDDEN without the permission code or scope", async () => {
    const r = await toActionResult(async () => {
      throw new ForbiddenError("Missing role.assignment.manage at HOSPITAL hospital 1234", { permission: "role.assignment.manage" });
    }, opts);
    if (!r.ok) expect(r.error.code).toBe("FORBIDDEN");
    noLeak(r);
  });

  it("shows a tenant violation as FORBIDDEN and logs it", async () => {
    const logged: string[] = [];
    const r = await toActionResult(async () => { throw new TenantViolationError("hospital 1234 belongs to someone else"); }, {
      ...opts,
      log: (e) => logged.push(`${e.code}:${e.correlationId}`),
    });
    if (!r.ok) expect(r.error.code).toBe("FORBIDDEN");
    noLeak(r);
    expect(logged).toEqual(["TENANT_VIOLATION:corr-1"]);
  });

  it("gives NOT_FOUND and CONFLICT fixed messages, not the thrown ones", async () => {
    const nf = await toActionResult(async () => { throw new NotFoundError("User exists but is locked"); }, opts);
    const cf = await toActionResult(async () => { throw new ConflictError("Account locked until 12:00"); }, opts);
    if (!nf.ok) expect(nf.error.code).toBe("NOT_FOUND");
    if (!cf.ok) expect(cf.error.code).toBe("CONFLICT");
    noLeak(nf);
    noLeak(cf);
  });

  it("maps VALIDATION to VALIDATION_ERROR with field errors", async () => {
    const r = await toActionResult(async () => { throw new ValidationError("End date must be after the start date", { field: "validTo" }); }, opts);
    expect(r).toEqual({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Some details need to be corrected.",
        fieldErrors: { validTo: ["End date must be after the start date"] },
        retryable: false,
        correlationId: "corr-1",
      },
    });
  });

  it("validation without a field has no fieldErrors", async () => {
    const r = await toActionResult(async () => { throw new ValidationError("bad"); }, opts);
    if (!r.ok) expect(r.error.fieldErrors).toBeUndefined();
  });

  it("turns an unexpected error into INTERNAL_ERROR with no detail, and logs it", async () => {
    const logged: unknown[] = [];
    const r = await toActionResult(async () => { throw new Error('duplicate key value violates unique constraint "SELECT * FROM stack"'); }, {
      ...opts,
      log: (e) => logged.push(e.code),
    });
    if (!r.ok) {
      expect(r.error.code).toBe("INTERNAL_ERROR");
      expect(r.error.retryable).toBe(false);
    }
    noLeak(r);
    expect(JSON.stringify(r)).not.toContain("duplicate key");
    expect(logged).toEqual(["UNEXPECTED"]);
  });

  it("never throws, even for a non-Error value", async () => {
    const r = await toActionResult(async () => { throw "boom"; }, opts);
    expect(r.ok).toBe(false);
  });
});

describe("fieldErrorsOf", () => {
  it("accepts a fieldErrors record and keeps only strings", () => {
    const e = new ValidationError("x", { fieldErrors: { a: ["one", 2, "three"], b: "nope" } });
    expect(fieldErrorsOf(e)).toEqual({ a: ["one", "three"] });
  });
  it("cuts long messages", () => {
    const e = new ValidationError("y".repeat(500), { field: "f" });
    expect(fieldErrorsOf(e)?.f?.[0]?.length).toBe(200);
  });
});

describe("toActionFailure", () => {
  it("uses the given correlation id", () => {
    expect(toActionFailure(new ForbiddenError(), opts).correlationId).toBe("corr-1");
  });
});

describe("pageGuardTarget", () => {
  it("UNAUTHENTICATED goes to the login page", () => {
    expect(pageGuardTarget(new UnauthenticatedError())).toEqual({ kind: "redirect", to: "/login?reason=ended" });
  });
  it("FORBIDDEN and TENANT_VIOLATION go to /access-denied", () => {
    expect(pageGuardTarget(new ForbiddenError())).toEqual({ kind: "redirect", to: "/access-denied" });
    expect(pageGuardTarget(new TenantViolationError())).toEqual({ kind: "redirect", to: "/access-denied" });
  });
  it("NOT_FOUND is a 404", () => {
    expect(pageGuardTarget(new NotFoundError())).toEqual({ kind: "not-found" });
  });
  it("validation, conflict and unknown errors are not handled here", () => {
    expect(pageGuardTarget(new ValidationError("x"))).toBeNull();
    expect(pageGuardTarget(new ConflictError("x"))).toBeNull();
    expect(pageGuardTarget(new Error("x"))).toBeNull();
    expect(pageGuardTarget(undefined)).toBeNull();
  });
  it("the target never contains a permission code or scope", () => {
    const t = pageGuardTarget(new ForbiddenError("Missing role.assignment.manage", { permission: "role.assignment.manage" }));
    expect(JSON.stringify(t)).not.toContain("role.assignment");
  });
});
