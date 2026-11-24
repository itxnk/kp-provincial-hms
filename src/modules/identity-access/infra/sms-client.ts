// C-7: generic HTTP SMS client. Works with any gateway that accepts one HTTP request per message; the request shape is set in the
// environment (no provider contract is hard-coded). The message text and the phone number are never logged and never put in an Error.

export interface SmsClient {
  send(toE164: string, text: string): Promise<void>;
}

export type SmsPhoneFormat = "e164" | "digits" | "local";

export interface SmsConfig {
  url: string;
  authHeader?: { name: string; value: string };
  contentType: "json" | "form";
  /** JSON object text (json) or a query string (form), with {{to}}, {{message}}, {{sender}} placeholders. */
  bodyTemplate: string;
  sender: string;
  phoneFormat: SmsPhoneFormat;
  timeoutMs: number;
  /** Optional: the response body must contain this text, for gateways that answer 200 even on failure. */
  successContains?: string;
}

type Env = Record<string, string | undefined>;
const val = (env: Env, k: string) => env[k]?.trim() || undefined;

/** Reads SMS_* settings. Throws an Error naming the missing or bad variable (never its value). */
export function loadSmsConfig(env: Env = process.env): SmsConfig {
  const url = val(env, "SMS_API_URL");
  const bodyTemplate = val(env, "SMS_API_BODY_TEMPLATE");
  const missing = [!url && "SMS_API_URL", !bodyTemplate && "SMS_API_BODY_TEMPLATE"].filter(Boolean);
  if (missing.length) throw new Error(`SMS provider is not configured: set ${missing.join(", ")}`);
  const parsed = new URL(url!);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && env.NODE_ENV !== "production"))
    throw new Error("SMS_API_URL must be https in production");

  const contentType = (val(env, "SMS_API_CONTENT_TYPE") ?? "json").toLowerCase();
  if (contentType !== "json" && contentType !== "form") throw new Error("SMS_API_CONTENT_TYPE must be json or form");
  if (contentType === "json") {
    try {
      const o: unknown = JSON.parse(bodyTemplate!);
      if (typeof o !== "object" || o === null || Array.isArray(o)) throw new Error();
    } catch {
      throw new Error("SMS_API_BODY_TEMPLATE must be a JSON object when SMS_API_CONTENT_TYPE=json");
    }
  }
  const phoneFormat = (val(env, "SMS_PHONE_FORMAT") ?? "e164").toLowerCase();
  if (phoneFormat !== "e164" && phoneFormat !== "digits" && phoneFormat !== "local") throw new Error("SMS_PHONE_FORMAT must be e164, digits or local");

  let authHeader: SmsConfig["authHeader"];
  const rawAuth = val(env, "SMS_API_AUTH_HEADER");
  if (rawAuth) {
    const i = rawAuth.indexOf(":");
    if (i < 1 || !rawAuth.slice(i + 1).trim()) throw new Error('SMS_API_AUTH_HEADER must look like "Authorization: Bearer <key>"');
    authHeader = { name: rawAuth.slice(0, i).trim(), value: rawAuth.slice(i + 1).trim() };
  }
  const timeoutMs = Number(val(env, "SMS_API_TIMEOUT_MS") ?? 8000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new Error("SMS_API_TIMEOUT_MS must be 1000 to 30000");
  const successContains = val(env, "SMS_API_SUCCESS_CONTAINS");
  return { url: url!, authHeader, contentType, bodyTemplate: bodyTemplate!, sender: val(env, "SMS_SENDER_ID") ?? "", phoneFormat, timeoutMs, ...(successContains ? { successContains } : {}) };
}

/** Standard form +923XXXXXXXXX -> what the gateway wants. */
export function formatSmsPhone(e164: string, format: SmsPhoneFormat): string {
  if (format === "e164") return e164;
  if (format === "digits") return e164.replace(/^\+/, "");
  return e164.startsWith("+92") ? `0${e164.slice(3)}` : e164;
}

const PLACEHOLDER = /\{\{(to|message|sender)\}\}/g;

function fillJson(node: unknown, v: Record<string, string>): unknown {
  if (typeof node === "string") return node.replace(PLACEHOLDER, (_m, k: string) => v[k] ?? "");
  if (Array.isArray(node)) return node.map((n) => fillJson(n, v));
  if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([k, x]) => [k, fillJson(x, v)]));
  return node;
}

/** Builds the request body. Values are inserted into parsed JSON strings (no escaping bugs) or URL-encoded (form). Exported for tests. */
export function renderSmsBody(cfg: SmsConfig, toE164: string, text: string): string {
  const v = { to: formatSmsPhone(toE164, cfg.phoneFormat), message: text, sender: cfg.sender };
  if (cfg.contentType === "json") return JSON.stringify(fillJson(JSON.parse(cfg.bodyTemplate), v));
  return cfg.bodyTemplate.replace(PLACEHOLDER, (_m, k: string) => encodeURIComponent(v[k as keyof typeof v]));
}

export function createHttpSmsClient(cfg: SmsConfig, fetchFn: typeof fetch = fetch): SmsClient {
  return {
    async send(toE164, text) {
      const headers: Record<string, string> = { "Content-Type": cfg.contentType === "json" ? "application/json" : "application/x-www-form-urlencoded" };
      if (cfg.authHeader) headers[cfg.authHeader.name] = cfg.authHeader.value;
      let res: Response;
      try {
        res = await fetchFn(cfg.url, { method: "POST", headers, body: renderSmsBody(cfg, toE164, text), signal: AbortSignal.timeout(cfg.timeoutMs) });
      } catch {
        throw new Error("SMS provider unreachable or timed out");
      }
      if (!res.ok) throw new Error(`SMS provider rejected the message (HTTP ${res.status})`);
      if (cfg.successContains) {
        const body = await res.text().catch(() => "");
        if (!body.includes(cfg.successContains)) throw new Error("SMS provider did not confirm the message");
      }
    },
  };
}
