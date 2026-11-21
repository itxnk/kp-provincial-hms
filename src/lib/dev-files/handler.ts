// Step 5 (D-86): GET /dev-files/:id?e=&n=&s= : the DEMO file download behind the signed link of API-09. Thin: the rules live in M04 `downloadRecordFile`.
// Development only: in production this route answers 404 and the storage provider's own signed URL takes its place (step 9). The link is the credential,
// so there is no session and no CORS; the file is sent with headers that stop a browser from running it as a page.
import type { DownloadOutcome } from "@/modules/patient-care";
import type { SqlDb, TxRunner } from "@/shared/sql";

export interface DevFileHandlerDeps {
  db: TxRunner;
  download: (tx: SqlDb, recordId: string, url: string) => Promise<DownloadOutcome>;
  production: boolean;
}

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;
const plain = (status: number, text: string): Response => new Response(text, { status, headers: { ...BASE_HEADERS, "Content-Type": "text/plain; charset=utf-8" } });

/** A file the browser can display safely opens in place, everything else downloads. */
const EXTENSION: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "text/plain": "txt" };
const INLINE = new Set(["application/pdf", "image/png", "image/jpeg"]);

export function createDevFileHandler(deps: DevFileHandlerDeps) {
  return async function GET(req: Request, recordId: string): Promise<Response> {
    if (deps.production) return plain(404, "Not found");
    let outcome: DownloadOutcome;
    try {
      outcome = await deps.db.transaction((tx) => deps.download(tx, recordId, req.url));
    } catch (e) {
      // Never log the link or the storage key: the message of the error only.
      console.error(JSON.stringify({ event: "dev_file_download_error", message: e instanceof Error ? e.message : "unknown" }));
      return plain(500, "Something went wrong");
    }
    if (outcome.kind === "not_found") return plain(404, "Not found");
    if (outcome.kind === "expired") return plain(410, "This link has expired. Open the record again to get a new one.");
    const type = outcome.contentType.toLowerCase();
    const ext = EXTENSION[type];
    const disposition = `${INLINE.has(type) ? "inline" : "attachment"}; filename="record-${recordId.toLowerCase()}${ext ? `.${ext}` : ""}"`;
    return new Response(new Uint8Array(outcome.bytes), {
      status: 200,
      headers: {
        ...BASE_HEADERS,
        "Content-Type": outcome.contentType,
        "Content-Length": String(outcome.bytes.length),
        "Content-Disposition": disposition,
        "Content-Security-Policy": "sandbox; default-src 'none'",
      },
    });
  };
}
