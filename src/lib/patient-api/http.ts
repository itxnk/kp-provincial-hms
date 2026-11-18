// HTTP plumbing for the patient REST API (PA-6, D-59). Pure: no Next.js, no database, no module imports, so it is unit tested without a server.
// Rules from the PM report 5 and 7: JSON only, small bodies, restricted CORS, generic errors, no secrets in logs, secure cookie for the refresh token.

/** Largest request body accepted (bytes). Every PA request is a handful of short fields. */
export const MAX_BODY_BYTES = 8 * 1024;

export const API_BASE = "/api/v1";
/** The refresh cookie is only sent to the auth endpoints (refresh and logout), never to the rest of the site. */
export const REFRESH_COOKIE_PATH = `${API_BASE}/auth`;

export const refreshCookieName = (secure: boolean): string => (secure ? "__Secure-kp_patient_refresh" : "kp_patient_refresh");

/** The caller's address for the per-client limits. Only a trusted reverse proxy may set x-forwarded-for: the deployment must overwrite it at the edge. */
export function clientKeyOf(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const raw = forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
  return raw.slice(0, 64);
}

// ---------------------------------------------------------------- CORS

/** Parses `PATIENT_API_ALLOWED_ORIGINS` (comma separated). `*` and `null` are refused: credentials are sent, so only exact origins are allowed. */
export function parseAllowedOrigins(raw: string | undefined, isProduction: boolean): string[] {
  const list = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of list) {
    if (o === "*" || o === "null" || !/^https?:\/\/[^/\s]+$/.test(o)) throw new Error(`PATIENT_API_ALLOWED_ORIGINS: "${o}" is not an exact origin such as https://portal.example.pk`);
    if (isProduction && !o.startsWith("https://")) throw new Error("PATIENT_API_ALLOWED_ORIGINS: production origins must use https");
  }
  if (list.length === 0) {
    if (isProduction) throw new Error("PATIENT_API_ALLOWED_ORIGINS must be set in production");
    return ["http://localhost:3000"];
  }
  return list;
}

export type OriginDecision = { kind: "none" } | { kind: "allowed"; origin: string } | { kind: "denied" };

/** A request without an Origin header (a native app, a server, curl) is not a browser cross-site request, so it is let through; a browser origin must be on the list. */
export function checkOrigin(req: Request, allowed: readonly string[]): OriginDecision {
  const origin = req.headers.get("origin");
  if (origin === null) return { kind: "none" };
  return allowed.includes(origin) ? { kind: "allowed", origin } : { kind: "denied" };
}

// ---------------------------------------------------------------- cookies

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function refreshCookieHeader(a: { secure: boolean; token: string; expiresAt: Date; now: Date }): string {
  const maxAge = Math.max(0, Math.floor((a.expiresAt.getTime() - a.now.getTime()) / 1000));
  return [`${refreshCookieName(a.secure)}=${encodeURIComponent(a.token)}`, `Path=${REFRESH_COOKIE_PATH}`, "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`, ...(a.secure ? ["Secure"] : [])].join("; ");
}

export function clearRefreshCookieHeader(secure: boolean): string {
  return [`${refreshCookieName(secure)}=`, `Path=${REFRESH_COOKIE_PATH}`, "HttpOnly", "SameSite=Strict", "Max-Age=0", ...(secure ? ["Secure"] : [])].join("; ");
}

/** `Authorization: Bearer <token>` only; any other shape is "no token". */
export function bearerToken(req: Request): string | undefined {
  const m = /^Bearer ([A-Za-z0-9._~+/=-]{1,2048})$/.exec(req.headers.get("authorization") ?? "");
  return m?.[1];
}

// ---------------------------------------------------------------- body

export type BodyResult = { ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 413 | 415; code: "INVALID_INPUT" | "PAYLOAD_TOO_LARGE" | "UNSUPPORTED_MEDIA_TYPE" };

/** JSON object bodies only. An empty body is the empty object (refresh and logout carry their secret in the cookie or header). */
export async function readJsonBody(req: Request, maxBytes: number = MAX_BODY_BYTES): Promise<BodyResult> {
  const type = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (type !== "application/json") return { ok: false, status: 415, code: "UNSUPPORTED_MEDIA_TYPE" };
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, code: "PAYLOAD_TOO_LARGE" };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, code: "INVALID_INPUT" };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, status: 413, code: "PAYLOAD_TOO_LARGE" };
  if (text.trim() === "") return { ok: true, body: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, code: "INVALID_INPUT" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ok: false, status: 400, code: "INVALID_INPUT" };
  return { ok: true, body: parsed as Record<string, unknown> };
}

// ---------------------------------------------------------------- responses

/** Headers on EVERY response: nothing here may be cached by a browser or proxy (tokens, codes, session answers). */
export function baseHeaders(): Headers {
  const h = new Headers();
  h.set("Cache-Control", "no-store");
  h.set("Pragma", "no-cache");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Vary", "Origin");
  return h;
}

export function applyCors(h: Headers, origin: OriginDecision, methods: string, allowHeaders = "Content-Type, Authorization"): void {
  if (origin.kind !== "allowed") return;
  h.set("Access-Control-Allow-Origin", origin.origin);
  h.set("Access-Control-Allow-Credentials", "true");
  h.set("Access-Control-Expose-Headers", "X-Request-Id");
  h.set("Access-Control-Allow-Methods", methods);
  h.set("Access-Control-Allow-Headers", allowHeaders);
  h.set("Access-Control-Max-Age", "600");
}

export function jsonResponse(status: number, payload: unknown, headers: Headers): Response {
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(payload), { status, headers });
}

// ---------------------------------------------------------------- error vocabulary

export interface FailureSpec {
  status: number;
  message: string;
}

/**
 * ONE fixed message per code, never built from the request or from the thrown error. Several internal reasons share a code on purpose
 * (unknown CNIC, wrong password, locked, pending... are all AUTHENTICATION_FAILED), so a response never says which one happened.
 */
export const FAILURES: Record<string, FailureSpec> = {
  INVALID_INPUT: { status: 400, message: "Some details are missing or not valid." },
  INVALID_PASSWORD: { status: 422, message: "The new password does not meet the rules." },
  AUTHENTICATION_FAILED: { status: 401, message: "The CNIC or password is not correct, or this account cannot sign in right now. Check your details and try again." },
  VERIFICATION_FAILED: { status: 400, message: "The code is not correct or has expired." },
  SETUP_FAILED: { status: 400, message: "This setup link can no longer be used. Start again." },
  RESET_FAILED: { status: 400, message: "This reset link can no longer be used. Start again." },
  REFRESH_FAILED: { status: 401, message: "Your session has ended. Sign in again." },
  UNAUTHENTICATED: { status: 401, message: "Your session has ended. Sign in again." },
  CNIC_ALREADY_REGISTERED: { status: 409, message: "This CNIC is already registered. Each CNIC can have only one account. Sign in instead, or use Forgot password." },
  HOSPITAL_RECORD_EXISTS: { status: 409, message: "The hospital already has a record with this CNIC. Use \"Claim your account\" to set up your online access." },
  OTP_COOLDOWN: { status: 429, message: "A code was sent a moment ago. Please wait before asking for another one." },
  OTP_SEND_FAILED: { status: 503, message: "We could not send the code. Please try again in a moment." },
  RATE_LIMITED: { status: 429, message: "Too many attempts. Please wait a few minutes and try again." },
  FORBIDDEN_ORIGIN: { status: 403, message: "This request is not allowed from here." },
  PAYLOAD_TOO_LARGE: { status: 413, message: "The request is too large." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "Send the request as application/json." },
  // AppError codes thrown by a command (mapped by the handler)
  VALIDATION_ERROR: { status: 400, message: "Some details are missing or not valid." },
  FORBIDDEN: { status: 403, message: "This request is not allowed." },
  NOT_FOUND: { status: 404, message: "Not found." },
  CONFLICT: { status: 409, message: "This can't be done right now. Try again." },
  INTERNAL_ERROR: { status: 500, message: "Something went wrong. Try again later." },
};

export function failurePayload(code: string, correlationId: string, extra: Record<string, unknown> = {}): { status: number; payload: unknown } {
  const spec = FAILURES[code] ?? FAILURES.INTERNAL_ERROR!;
  const finalCode = FAILURES[code] ? code : "INTERNAL_ERROR";
  return { status: spec.status, payload: { ok: false, error: { code: finalCode, message: spec.message, correlationId, ...extra } } };
}
