// Step 5 (D-86): production wiring of the demo download. Server-only: imported by src/app/dev-files/[id]/route.ts and nowhere else.
// Built on the first request so `next build` needs no environment; production never builds it (it answers 404 first).
import { downloadRecordFile, loadDevFileUrlSigner, loadLocalFileStore } from "@/modules/patient-care";
import { getTxRunner } from "@/shared/db";
import { createDevFileHandler } from "./handler";

const production = (): boolean => process.env.NODE_ENV === "production";
const g = globalThis as unknown as { __kpDevFiles?: ReturnType<typeof createDevFileHandler> };

function build() {
  const signer = loadDevFileUrlSigner(process.env);
  const store = loadLocalFileStore(process.env);
  return createDevFileHandler({ db: getTxRunner(), production: false, download: (tx, id, url) => downloadRecordFile(tx, { signer, store }, id, url) });
}

export async function devFileRoute(req: Request, recordId: string): Promise<Response> {
  if (production()) return new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" } });
  try {
    g.__kpDevFiles ??= build();
  } catch (e) {
    console.error(JSON.stringify({ event: "dev_file_configuration_error", message: e instanceof Error ? e.message : "unknown" }));
    return new Response("Something went wrong", { status: 500, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
  return g.__kpDevFiles(req, recordId);
}
