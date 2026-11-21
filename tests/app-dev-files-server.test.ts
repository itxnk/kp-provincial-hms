// Step 5: the demo-download wiring. The handler and the module services are faked; this checks the wiring, not the download itself.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const handler = vi.fn(async (_req: Request, _id: string) => new Response("file-bytes", { status: 200 }));
const createDevFileHandler = vi.fn((_o: unknown) => handler);
vi.mock("../src/lib/dev-files/handler", () => ({ createDevFileHandler: (o: unknown) => createDevFileHandler(o) }));

const SIGNER = { signer: true };
const STORE = { store: true };
const loadDevFileUrlSigner = vi.fn((_env: unknown): unknown => SIGNER);
const loadLocalFileStore = vi.fn((_env: unknown): unknown => STORE);
const downloadRecordFile = vi.fn(async (..._a: unknown[]) => new Response("x"));
vi.mock("@/modules/patient-care", () => ({
  loadDevFileUrlSigner: (e: unknown) => loadDevFileUrlSigner(e),
  loadLocalFileStore: (e: unknown) => loadLocalFileStore(e),
  downloadRecordFile: (...a: unknown[]) => downloadRecordFile(...a),
}));
vi.mock("@/shared/db", () => ({ getTxRunner: () => "tx-runner" }));

import { devFileRoute } from "../src/lib/dev-files/server";

const cache = () => globalThis as unknown as { __kpDevFiles?: unknown };
const REQ = new Request("https://x.test/dev-files/rec-1?exp=1&sig=2");

beforeEach(() => {
  delete cache().__kpDevFiles;
  for (const m of [handler, createDevFileHandler, loadDevFileUrlSigner, loadLocalFileStore, downloadRecordFile]) m.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("devFileRoute", () => {
  it("answers 404 in production, uncached, and builds nothing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await devFileRoute(REQ, "rec-1");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.text()).toBe("Not found");
    expect(createDevFileHandler).not.toHaveBeenCalled();
    expect(loadDevFileUrlSigner).not.toHaveBeenCalled();
  });

  it("outside production builds the handler once and reuses it", async () => {
    const a = await devFileRoute(REQ, "rec-1");
    const b = await devFileRoute(REQ, "rec-2");
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(createDevFileHandler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenNthCalledWith(1, REQ, "rec-1");
    expect(handler).toHaveBeenNthCalledWith(2, REQ, "rec-2");
  });

  it("wires the database, the signer and the store into the download", async () => {
    await devFileRoute(REQ, "rec-1");
    const opts = createDevFileHandler.mock.calls[0]![0] as { db: unknown; production: boolean; download: (tx: unknown, id: string, url: string) => Promise<unknown> };
    expect(opts.db).toBe("tx-runner");
    expect(opts.production).toBe(false);
    await opts.download("tx-1", "rec-9", "https://x.test/u");
    expect(downloadRecordFile).toHaveBeenCalledWith("tx-1", { signer: SIGNER, store: STORE }, "rec-9", "https://x.test/u");
  });

  it("a configuration error is a plain 500 that is logged and retried on the next request", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    loadDevFileUrlSigner.mockImplementationOnce(() => {
      throw new Error("DEV_FILE_URL_KEY missing");
    });
    const res = await devFileRoute(REQ, "rec-1");
    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.text()).toBe("Something went wrong");
    expect(JSON.parse(String(log.mock.calls[0]![0]))).toEqual({ event: "dev_file_configuration_error", message: "DEV_FILE_URL_KEY missing" });
    expect(handler).not.toHaveBeenCalled();
    expect((await devFileRoute(REQ, "rec-1")).status).toBe(200);
  });

  it("logs a non-Error failure as unknown", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    loadLocalFileStore.mockImplementationOnce(() => {
      throw "boom";
    });
    expect((await devFileRoute(REQ, "rec-1")).status).toBe(500);
    expect(JSON.parse(String(log.mock.calls[0]![0])).message).toBe("unknown");
  });
});
