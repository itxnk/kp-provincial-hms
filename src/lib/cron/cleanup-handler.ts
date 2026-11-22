// C-2: the protected endpoint a scheduler calls to remove abandoned patient registrations (report 3.6, D-61).
// Pure and injectable (no Next, no database import) so it is tested without a server. The secret is a deployment setting, never a user credential.
import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_CRON_SECRET_LENGTH = 32;

export interface CleanupHandlerDeps {
  /** Value of CRON_SECRET. Missing or shorter than 32 characters means "not configured": the endpoint refuses every call (fail closed). */
  secret: string | undefined;
  /** Runs the cleanup and returns counts only. A thrown error becomes a generic 500. */
  run: () => Promise<{ removed: number; rounds: number; more: boolean }>;
  newId?: () => string;
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } as const;
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });

/** Compares digests, so the length of the real secret is not revealed and the comparison takes the same time for any input. */
function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** The secret may arrive as `x-cron-secret: <secret>` or `Authorization: Bearer <secret>` (what common schedulers send). Never in the URL. */
function givenSecret(req: Request): string | null {
  const direct = req.headers.get("x-cron-secret");
  if (direct) return direct.trim();
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  // "Bearer" (any case), at least one whitespace character, then the secret. Plain string steps, no regular expression on header input.
  const t = auth.trim();
  if (t.length < 8 || t.slice(0, 6).toLowerCase() !== "bearer" || !/\s/.test(t.charAt(6))) return null;
  const secret = t.slice(7).trim();
  return secret === "" ? null : secret;
}

export function createCleanupHandler(deps: CleanupHandlerDeps) {
  const newId = deps.newId ?? (() => crypto.randomUUID());
  return {
    post: async (req: Request): Promise<Response> => {
      const correlationId = newId();
      if (!deps.secret || deps.secret.length < MIN_CRON_SECRET_LENGTH) {
        console.error(JSON.stringify({ correlationId, event: "cron_cleanup_not_configured", message: `CRON_SECRET must be set (at least ${MIN_CRON_SECRET_LENGTH} characters)` }));
        return reply(503, { error: { code: "CRON_NOT_CONFIGURED", message: "This endpoint is not configured.", correlationId } });
      }
      const given = givenSecret(req);
      if (!given || !sameSecret(given, deps.secret)) {
        // Nothing is audited or counted here: an unauthenticated caller must not be able to write to the database.
        return reply(401, { error: { code: "UNAUTHORIZED", message: "Missing or wrong secret.", correlationId } });
      }
      try {
        const r = await deps.run();
        return reply(200, { data: { removed: r.removed, rounds: r.rounds, more: r.more }, correlationId });
      } catch (e) {
        console.error(JSON.stringify({ correlationId, event: "cron_cleanup_failed", message: e instanceof Error ? e.message : "unknown" }));
        return reply(500, { error: { code: "INTERNAL_ERROR", message: "The cleanup could not run.", correlationId } });
      }
    },
    /** Only POST is accepted (the call changes data; a GET could be fired by a link prefetch). */
    other: async (_req: Request): Promise<Response> => reply(405, { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } }, { allow: "POST" }),
  };
}
export type CleanupHandler = ReturnType<typeof createCleanupHandler>;
