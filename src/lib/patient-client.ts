// Browser-side caller for the patient API (PA-6 routes). Holds no state and stores nothing: tokens live in React memory and the
// refresh token is an HttpOnly cookie that script cannot read (D-59). Never log a request or a response from here.

export type ApiOk<T> = { ok: true; data: T };
export interface ApiFail {
  ok: false;
  code: string;
  message: string;
  status: number;
  correlationId?: string;
  invalidFields?: string[];
  retryAfterSeconds?: number;
}
export type ApiResult<T> = ApiOk<T> | ApiFail;

const GENERIC = "Something went wrong. Try again later.";
const FIELD_LABELS: Record<string, string> = { cnic: "CNIC", fullName: "full name", phone: "mobile number", dateOfBirth: "date of birth", genderCode: "gender", address: "address", code: "code", password: "password" };

export async function callApi<T = Record<string, unknown>>(path: string, opts: { method?: "GET" | "POST"; body?: unknown; token?: string } = {}): Promise<ApiResult<T>> {
  const method = opts.method ?? "POST";
  const headers: Record<string, string> = { Accept: "application/json" };
  // The server accepts a POST only as application/json, so a POST with nothing to say (refresh, logout) still sends an empty object.
  const body = opts.body !== undefined ? opts.body : method === "POST" ? {} : undefined;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let res: Response;
  try {
    res = await fetch(`/api/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "same-origin", cache: "no-store" });
  } catch {
    return { ok: false, code: "NETWORK", message: "Can't reach the server. Check your connection and try again.", status: 0 };
  }
  let json: unknown = null;
  try {
    json = JSON.parse(await res.text());
  } catch {
    /* not JSON */
  }
  const j = json as { ok?: boolean; data?: T; error?: { code?: string; message?: string; correlationId?: string; invalidFields?: unknown } } | null;
  if (res.ok && j && j.ok === true) return { ok: true, data: (j.data ?? {}) as T };
  if (j && j.ok === false && j.error) {
    const e = j.error;
    return {
      ok: false,
      status: res.status,
      code: typeof e.code === "string" ? e.code : "INTERNAL_ERROR",
      message: typeof e.message === "string" ? e.message : GENERIC,
      correlationId: typeof e.correlationId === "string" ? e.correlationId : undefined,
      retryAfterSeconds: typeof (e as { retryAfterSeconds?: unknown }).retryAfterSeconds === "number" ? (e as { retryAfterSeconds: number }).retryAfterSeconds : undefined,
      invalidFields: Array.isArray(e.invalidFields) ? e.invalidFields.filter((x): x is string => typeof x === "string") : undefined,
    };
  }
  return { ok: false, code: "INTERNAL_ERROR", message: GENERIC, status: res.status };
}

/** The sentence a person sees: the server's fixed message, plus which fields to check when it names them, plus a short reference. */
export function describeFailure(f: ApiFail): string {
  let t = f.message;
  if (f.invalidFields && f.invalidFields.length > 0) t += ` Check: ${f.invalidFields.map((x) => FIELD_LABELS[x] ?? x).join(", ")}.`;
  if (f.retryAfterSeconds) t += ` Try again in ${f.retryAfterSeconds} second${f.retryAfterSeconds === 1 ? "" : "s"}.`;
  if (f.correlationId) t += ` (Reference ${f.correlationId.slice(0, 8)})`;
  return t;
}
