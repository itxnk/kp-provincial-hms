// Step 5 (D-86): the demo file download behind the signed link. No database: the SQL layer is stubbed, the file store is a real temp folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createDevFileUrlSigner, createLocalFileStore, downloadRecordFile, isSafeStorageKey, loadLocalFileStore, type FileStore } from "@/modules/patient-care";
import { createDevFileHandler } from "@/lib/dev-files/handler";
import type { SqlDb, TxRunner } from "@/shared/sql";

const PATIENT = "11111111-1111-4111-8111-111111111111";
const OTHER_PATIENT = "22222222-2222-4222-8222-222222222222";
const RECORD = "33333333-3333-4333-8333-333333333333";
const OTHER_RECORD = "44444444-4444-4444-8444-444444444444";
const KEY = "lab/report-1.pdf";
const NOW = new Date("2026-11-20T10:00:00.000Z");
const signer = createDevFileUrlSigner({ key: Buffer.from("k".repeat(40)), baseUrl: "http://localhost:3000/dev-files" });

let root = "";
beforeAll(() => {
  const base = mkdtempSync(join(tmpdir(), "kp-dev-files-"));
  root = join(base, "store");
  mkdirSync(join(root, "lab"), { recursive: true });
  writeFileSync(join(root, KEY), "PDF-BYTES");
  writeFileSync(join(base, "secret.txt"), "TOP SECRET");
});
afterAll(() => rmSync(join(root, ".."), { recursive: true, force: true }));

const row = (over: Record<string, unknown> = {}) => ({
  patientRecordFileId: RECORD, hospitalId: "55555555-5555-4555-8555-555555555555", authorUserId: null, recordType: "LAB_REPORT",
  recordDate: NOW, contentType: "application/pdf", createdAt: NOW, patientId: PATIENT, storageKey: KEY, ...over,
});
const stubTx = (rows: unknown[]): SqlDb & { sql: string[] } => {
  const sql: string[] = [];
  return { sql, $executeRawUnsafe: async () => 0, $queryRawUnsafe: (async (q: string) => (sql.push(q), rows)) as SqlDb["$queryRawUnsafe"] };
};
const link = (over: { patientId?: string; recordId?: string; storageKey?: string } = {}) =>
  signer.sign({ patientId: PATIENT, recordId: RECORD, storageKey: KEY, now: NOW, ...over }).url;
const store: FileStore = { read: (k) => createLocalFileStore({ root }).read(k) };
const run = (rows: unknown[], url: string, o: { now?: Date; store?: FileStore; id?: string } = {}) =>
  downloadRecordFile(stubTx(rows), { signer, store: o.store ?? store, now: () => o.now ?? new Date(NOW.getTime() + 60_000) }, o.id ?? RECORD, url);

describe("local file store", () => {
  it("reads a stored file and answers null for a missing one or a folder", async () => {
    expect((await store.read(KEY))?.toString()).toBe("PDF-BYTES");
    expect(await store.read("lab/nope.pdf")).toBeNull();
    expect(await store.read("lab")).toBeNull();
  });
  it.each(["../secret.txt", "lab/../../secret.txt", "/etc/passwd", "lab\\report-1.pdf", "lab/./report-1.pdf", "lab//report-1.pdf", "lab/report-1.pdf\0.png", ""])(
    "refuses an unsafe key: %j", async (key) => {
      expect(isSafeStorageKey(key)).toBe(false);
      expect(await store.read(key)).toBeNull();
    });
  it("accepts ordinary keys", () => {
    for (const k of ["a.pdf", "lab/report-1.pdf", "2026/11/x_y.png"]) expect(isSafeStorageKey(k)).toBe(true);
  });
  it("is refused in production", () => {
    expect(() => loadLocalFileStore({ NODE_ENV: "production" })).toThrow(/production/);
    expect(loadLocalFileStore({ NODE_ENV: "development", DEV_FILE_STORE_DIR: root })).toBeDefined();
  });
});

describe("downloadRecordFile", () => {
  it("serves the file for a genuine link", async () => {
    const r = await run([row()], link());
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.contentType).toBe("application/pdf");
      expect(r.bytes.toString()).toBe("PDF-BYTES");
    }
  });
  it("looks the record up with the release gate", async () => {
    const tx = stubTx([row()]);
    await downloadRecordFile(tx, { signer, store, now: () => NOW }, RECORD, link());
    expect(tx.sql[0]).toMatch(/"releasedToPatientAt" IS NOT NULL AND "releasedToPatientAt" <= now\(\)/);
  });
  it("expires exactly at 15 minutes", async () => {
    expect((await run([row()], link(), { now: new Date(NOW.getTime() + 15 * 60_000 - 1000) })).kind).toBe("ok");
    expect((await run([row()], link(), { now: new Date(NOW.getTime() + 15 * 60_000) })).kind).toBe("expired");
  });
  it("missing, unreleased or malformed ids are not_found", async () => {
    expect((await run([], link())).kind).toBe("not_found");
    expect((await run([row()], link(), { id: "not-a-uuid" })).kind).toBe("not_found");
  });
  it("a tampered signature, expiry, nonce or no signature is not_found, not expired", async () => {
    const u = new URL(link());
    const bad = (k: string, v: string) => { const c = new URL(u); c.searchParams.set(k, v); return c.toString(); };
    expect((await run([row()], bad("s", "0".repeat(64)))).kind).toBe("not_found");
    expect((await run([row()], bad("e", String(Number(u.searchParams.get("e")) + 600)))).kind).toBe("not_found");
    expect((await run([row()], bad("n", "0".repeat(16)))).kind).toBe("not_found");
    expect((await run([row()], "http://localhost:3000/dev-files/" + RECORD)).kind).toBe("not_found");
  });
  it("a link made for another record, patient or file does not open this one", async () => {
    expect((await run([row()], link({ recordId: OTHER_RECORD }))).kind).toBe("not_found");
    expect((await run([row()], link({ patientId: OTHER_PATIENT }))).kind).toBe("not_found");
    expect((await run([row()], link({ storageKey: "lab/other.pdf" }))).kind).toBe("not_found");
    expect((await run([row({ patientId: OTHER_PATIENT })], link())).kind).toBe("not_found");
  });
  it("never reads the store for a bad or expired link", async () => {
    const spy = vi.fn(async () => Buffer.from("x"));
    await run([row()], link({ recordId: OTHER_RECORD }), { store: { read: spy } });
    await run([row()], link(), { store: { read: spy }, now: new Date(NOW.getTime() + 16 * 60_000) });
    expect(spy).not.toHaveBeenCalled();
  });
  it("a valid link to a file missing from the store is not_found", async () => {
    expect((await run([row({ storageKey: "lab/gone.pdf" })], link({ storageKey: "lab/gone.pdf" }))).kind).toBe("not_found");
  });
});

describe("GET /dev-files handler", () => {
  const db: TxRunner = { transaction: (fn) => fn(stubTx([])) };
  const mk = (outcome: Awaited<ReturnType<typeof downloadRecordFile>> | Error, production = false) => {
    const download = vi.fn(async () => { if (outcome instanceof Error) throw outcome; return outcome; });
    return { download, GET: createDevFileHandler({ db, download, production }) };
  };
  const req = () => new Request(link());

  it("sends the file with safe headers (pdf opens in place)", async () => {
    const res = await mk({ kind: "ok", contentType: "application/pdf", bytes: Buffer.from("PDF-BYTES") }).GET(req(), RECORD);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("PDF-BYTES");
    expect(res.headers.get("content-length")).toBe("9");
    expect(res.headers.get("content-disposition")).toBe(`inline; filename="record-${RECORD}.pdf"`);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
  });
  it("makes a page-like file a download, never inline", async () => {
    const res = await mk({ kind: "ok", contentType: "text/html", bytes: Buffer.from("<script>1</script>") }).GET(req(), RECORD);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment;/);
  });
  it("404 not found, 410 expired, generic 500 with no link or key in the log", async () => {
    expect((await mk({ kind: "not_found" }).GET(req(), RECORD)).status).toBe(404);
    expect((await mk({ kind: "expired" }).GET(req(), RECORD)).status).toBe(410);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await mk(new Error("disk failure")).GET(req(), RECORD);
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("Something went wrong");
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain("s=");
    log.mockRestore();
  });
  it("in production it is always 404 and never touches the database or the store", async () => {
    const { GET, download } = mk({ kind: "ok", contentType: "application/pdf", bytes: Buffer.from("x") }, true);
    expect((await GET(req(), RECORD)).status).toBe(404);
    expect(download).not.toHaveBeenCalled();
  });
});
