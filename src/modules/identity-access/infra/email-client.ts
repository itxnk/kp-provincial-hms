// C-7: email over HTTPS (Resend-style API: POST {from,to,subject,text} with a Bearer key). Default URL is Resend's; EMAIL_API_URL can point to a
// compatible gateway. No new npm dependency. The recipient, the subject and the text are never logged and never put in an Error.

export interface EmailClient {
  send(to: string, subject: string, text: string): Promise<void>;
}
export interface EmailConfig { url: string; apiKey: string; from: string; timeoutMs: number }
type Env = Record<string, string | undefined>;
const val = (env: Env, k: string) => env[k]?.trim() || undefined;

export function loadEmailConfig(env: Env = process.env): EmailConfig {
  const apiKey = val(env, "EMAIL_API_KEY");
  const from = val(env, "EMAIL_FROM");
  const missing = [!apiKey && "EMAIL_API_KEY", !from && "EMAIL_FROM"].filter(Boolean);
  if (missing.length) throw new Error(`Email provider is not configured: set ${missing.join(", ")}`);
  const url = val(env, "EMAIL_API_URL") ?? "https://api.resend.com/emails";
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && env.NODE_ENV !== "production")) throw new Error("EMAIL_API_URL must be https in production");
  const timeoutMs = Number(val(env, "EMAIL_API_TIMEOUT_MS") ?? 8000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new Error("EMAIL_API_TIMEOUT_MS must be 1000 to 30000");
  return { url, apiKey: apiKey!, from: from!, timeoutMs };
}

export function createHttpEmailClient(cfg: EmailConfig, fetchFn: typeof fetch = fetch): EmailClient {
  return {
    async send(to, subject, text) {
      let res: Response;
      try {
        res = await fetchFn(cfg.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({ from: cfg.from, to: [to], subject, text }),
          signal: AbortSignal.timeout(cfg.timeoutMs),
        });
      } catch {
        throw new Error("Email provider unreachable or timed out");
      }
      if (!res.ok) throw new Error(`Email provider rejected the message (HTTP ${res.status})`);
    },
  };
}
