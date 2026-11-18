// Browser-side caller for the Patient Dashboard API (/api/patient/*, PD-8). It holds the access token in MODULE MEMORY only (never browser storage: report 6),
// shares ONE refresh between parallel calls, retries a 401 once after renewing the session from the HttpOnly refresh cookie, and turns every answer into a
// small tagged result so a screen never has to read a status code. Messages shown to people are the server's fixed ones or fixed texts here; never a raw error.
import { callApi } from "@/lib/patient-client";
import { takeAccessToken } from "@/lib/patient-session-store";

export interface PortalMeta { page: number; limit: number; total: number; pages: number }
export interface FieldIssue { field: string; message: string }
export type PortalResult<T> =
  | { kind: "ok"; data: T; meta?: PortalMeta; message?: string; status: number }
  | { kind: "unauthenticated" }
  | { kind: "rate_limited"; retryAfter: number; message: string }
  | { kind: "invalid"; message: string; errors: FieldIssue[] }
  | { kind: "not_found" }
  | { kind: "conflict"; message: string }
  | { kind: "error"; message: string; status: number };
export type Failure = Exclude<PortalResult<unknown>, { kind: "ok" }>;

export interface CallOptions {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
}
export interface Me { patientId?: string; authMethod?: string }

const GENERIC = "Something went wrong. Try again later.";
const OFFLINE = "Can't reach the server. Check your connection and try again.";

let token: string | null = null;
let pending: Promise<string | null> | null = null;
let me: Promise<Me | null> | null = null;

/** Test hook and sign-out: forget everything held in memory. */
export function resetPortalSession(): void {
  token = null;
  pending = null;
  me = null;
}

function renew(forceRefresh: boolean): Promise<string | null> {
  if (pending) return pending;
  pending = (async () => {
    // Straight after login the token is handed over in memory (no cookie rotation); otherwise it is exchanged for the refresh cookie.
    let t = forceRefresh ? null : takeAccessToken();
    if (!t) {
      const r = await callApi<{ accessToken?: string }>("auth/refresh");
      t = r.ok && typeof r.data.accessToken === "string" ? r.data.accessToken : null;
    }
    token = t;
    return t;
  })().finally(() => { pending = null; });
  return pending;
}

/** The current access token, starting the session from the handoff or the refresh cookie when there is none yet. null = not signed in. */
export function getAccessToken(): Promise<string | null> {
  return token ? Promise.resolve(token) : renew(false);
}

/** Who is signed in (the server's `auth/me`), asked once per page load. */
export function getMe(): Promise<Me | null> {
  if (!me) {
    me = (async () => {
      const t = await getAccessToken();
      if (!t) return null;
      const r = await callApi<Me>("auth/me", { method: "GET", token: t });
      return r.ok ? r.data : null;
    })();
  }
  return me;
}

export function buildQuery(q: CallOptions["query"]): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q ?? {})) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s === "" ? "" : `?${s}`;
}

interface Raw { status: number; retryAfter: string | null; json: unknown }
async function send(path: string, t: string, o: CallOptions): Promise<Raw | null> {
  const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${t}`, ...(o.headers ?? {}) };
  if (o.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`/api/patient/${path}${buildQuery(o.query)}`, { method: o.method ?? "GET", headers, body: o.body === undefined ? undefined : JSON.stringify(o.body), credentials: "same-origin", cache: "no-store" });
  } catch {
    return null;
  }
  let json: unknown = null;
  try { json = JSON.parse(await res.text()); } catch { /* not JSON */ }
  return { status: res.status, retryAfter: res.headers.get("Retry-After"), json };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() !== "" ? v : fallback);

function map<T>(r: Raw): PortalResult<T> {
  const j = isObj(r.json) ? r.json : {};
  if (r.status >= 200 && r.status < 300 && j.success === true) {
    const meta = isObj(j.meta) ? (j.meta as unknown as PortalMeta) : undefined;
    return { kind: "ok", status: r.status, data: j.data as T, ...(meta ? { meta } : {}), ...(typeof j.message === "string" ? { message: j.message } : {}) };
  }
  if (r.status === 400) {
    const errors = Array.isArray(j.errors) ? j.errors.filter((e): e is Obj => isObj(e)).map((e) => ({ field: text(e.field, ""), message: text(e.message, "Not valid.") })) : [];
    return { kind: "invalid", message: text(j.message, "Some details are missing or not valid."), errors };
  }
  if (r.status === 404) return { kind: "not_found" };
  if (r.status === 409) return { kind: "conflict", message: text(j.message, "This can't be done right now.") };
  if (r.status === 429) {
    const n = Number(r.retryAfter);
    return { kind: "rate_limited", retryAfter: Number.isFinite(n) && n > 0 ? Math.ceil(n) : 30, message: "Too many requests." };
  }
  return { kind: "error", message: GENERIC, status: r.status };
}

/** One call to /api/patient/<path>. Never throws. */
export async function portalFetch<T = unknown>(path: string, o: CallOptions = {}): Promise<PortalResult<T>> {
  let t = await getAccessToken();
  if (!t) return { kind: "unauthenticated" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await send(path, t, o);
    if (!raw) return { kind: "error", message: OFFLINE, status: 0 };
    if (raw.status !== 401) return map<T>(raw);
    if (attempt === 1) break;
    // Another call may already have renewed the session while this one was in flight: use that token before refreshing again.
    if (token && token !== t) { t = token; continue; }
    token = null;
    t = await renew(true);
    if (!t) break;
  }
  return { kind: "unauthenticated" };
}

/** Ends the session on the server (the refresh token is revoked) and forgets the token. */
export async function signOut(): Promise<void> {
  const t = token ?? (await getAccessToken());
  resetPortalSession();
  if (t) await callApi("auth/logout", { token: t });
}
