// C-2: the protected cleanup endpoint. Handler tests need no database: the cleanup itself is injected.
import { afterEach, describe, expect, it, vi } from "vitest";
import { MIN_CRON_SECRET_LENGTH, createCleanupHandler } from "../src/lib/cron/cleanup-handler";

const SECRET = "synthetic-cron-secret-0123456789abcdef";
const RESULT = { removed: 3, rounds: 1, more: false };
const URL_ = "https://x.test/api/internal/cron/pa-cleanup";

function setup(over: { secret?: string | undefined; run?: () => Promise<typeof RESULT> } = {}) {
  const run = vi.fn(over.run ?? (async () => RESULT));
  const h = createCleanupHandler({ secret: "secret" in over ? over.secret : SECRET, run, newId: () => "corr-1" });
  return { h, run };
}
const post = (headers: Record<string, string> = {}, url = URL_) => new Request(url, { method: "POST", headers });

afterEach(() => vi.restoreAllMocks());

describe("POST /api/internal/cron/pa-cleanup: who may call it", () => {
  it("runs with the secret in x-cron-secret and returns counts only", async () => {
    const { h, run } = setup();
    const res = await h.post(post({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: RESULT, correlationId: "corr-1" });
    expect(run).toHaveBeenCalledTimes(1);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("also accepts Authorization: Bearer <secret>", async () => {
    const { h, run } = setup();
    expect((await h.post(post({ authorization: `Bearer ${SECRET}` }))).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no header", {}],
    ["a wrong secret", { "x-cron-secret": SECRET + "x" }],
    ["a shorter secret", { "x-cron-secret": SECRET.slice(0, -1) }],
    ["an empty secret", { "x-cron-secret": "" }],
    ["a wrong bearer token", { authorization: "Bearer nope" }],
    ["a non-bearer authorization header", { authorization: `Basic ${SECRET}` }],
  ])("401 and no cleanup for %s", async (_n, headers) => {
    const { h, run } = setup();
    const res = await h.post(post(headers as Record<string, string>));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
    expect(run).not.toHaveBeenCalled();
  });

  it("a secret in the URL is never accepted", async () => {
    const { h, run } = setup();
    const res = await h.post(post({}, `${URL_}?secret=${SECRET}&x-cron-secret=${SECRET}`));
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("the 401 body does not echo the secret that was sent", async () => {
    const { h } = setup();
    const text = await (await h.post(post({ "x-cron-secret": "attacker-guess-1234" }))).text();
    expect(text).not.toContain("attacker-guess-1234");
    expect(text).not.toContain(SECRET);
  });
});

describe("fail closed when the secret is not configured", () => {
  it.each([["unset", undefined], ["empty", ""], ["too short", "x".repeat(MIN_CRON_SECRET_LENGTH - 1)]])("503 when the secret is %s, even for a caller that sends the same short value", async (_n, secret) => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { h, run } = setup({ secret });
    const res = await h.post(post({ "x-cron-secret": secret ?? "", authorization: `Bearer ${secret ?? ""}` }));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("CRON_NOT_CONFIGURED");
    expect(run).not.toHaveBeenCalled();
    expect(err).toHaveBeenCalledTimes(1);
  });

  it("accepts a secret of exactly the minimum length", async () => {
    const s = "k".repeat(MIN_CRON_SECRET_LENGTH);
    const { h } = setup({ secret: s });
    expect((await h.post(post({ "x-cron-secret": s }))).status).toBe(200);
  });
});

describe("failures and other methods", () => {
  it("a failing cleanup gives a generic 500: the cause is logged, never returned, and no secret is logged", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { h } = setup({ run: async () => { throw new Error("PATIENT_PENDING_RETENTION_SECONDS must be at least 3600"); } });
    const res = await h.post(post({ "x-cron-secret": SECRET }));
    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toContain("INTERNAL_ERROR");
    expect(body).not.toContain("PATIENT_PENDING");
    const logged = err.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("PATIENT_PENDING_RETENTION_SECONDS");
    expect(logged).toContain("corr-1");
    expect(logged).not.toContain(SECRET);
  });

  it("any method other than POST is 405 with Allow: POST and runs nothing", async () => {
    const { h, run } = setup();
    const res = await h.other(new Request(URL_, { method: "GET", headers: { "x-cron-secret": SECRET } }));
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    expect(run).not.toHaveBeenCalled();
  });
});
