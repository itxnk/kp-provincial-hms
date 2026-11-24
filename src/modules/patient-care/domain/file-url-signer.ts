// PD-6 (V1.2 s.5, D-73): the signed file link. A PORT (`FileUrlSigner`) plus the DEV adapter. The real storage provider is an open infrastructure
// decision, so nothing here talks to storage: the dev adapter only makes and checks a link. Pure apart from the clock and the nonce, both injectable.
//
// A link is bound to the PATIENT, the RECORD and the stored file (they are inside the signature, so a link for one record or one patient cannot be reused
// for another), it expires exactly 15 minutes after it is made (V1.2 s.5), and every call makes a NEW link (a fresh nonce), so the frontend asks again
// whenever the patient wants to view or download. The storage key is never in the link and never in an answer.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** V1.2 s.5: 15 minutes. */
export const FILE_URL_TTL_SECONDS = 15 * 60;

export interface SignInput {
  patientId: string;
  recordId: string;
  storageKey: string;
  now: Date;
}
export interface SignedFileUrl {
  url: string;
  /** ISO instant: `now` + 15 minutes. */
  expiresAt: string;
}
/** What the rest of the system sees. A real provider (an object store's own signed URL) implements the same one method. */
export interface FileUrlSigner {
  sign(input: SignInput): SignedFileUrl;
}

export type VerifyOutcome = "ok" | "expired" | "invalid";
export interface DevFileUrlSigner extends FileUrlSigner {
  /** Dev and tests only: checks a link made by `sign`. Expired means `now >= expiresAt`. */
  verify(url: string, input: SignInput): VerifyOutcome;
}

const DEV_KEY = "dev-only-file-url-signing-key-not-for-production";
const mac = (key: Buffer, parts: readonly string[]): Buffer => createHmac("sha256", key).update(parts.join("\n")).digest();

export function createDevFileUrlSigner(opts: { key: Buffer; baseUrl: string; nonce?: () => string }): DevFileUrlSigner {
  if (opts.key.length < 32) throw new Error("FILE_URL_SIGNING_KEY must be at least 32 bytes");
  let base = opts.baseUrl;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const nonce = opts.nonce ?? (() => randomBytes(8).toString("hex"));
  const material = (i: SignInput, e: string, n: string) => ["v1", i.patientId, i.recordId, i.storageKey, e, n];
  return {
    sign(i) {
      const expires = Math.floor(i.now.getTime() / 1000) + FILE_URL_TTL_SECONDS;
      const n = nonce();
      const s = mac(opts.key, material(i, String(expires), n)).toString("hex");
      return { url: `${base}/${i.recordId}?e=${expires}&n=${n}&s=${s}`, expiresAt: new Date(expires * 1000).toISOString() };
    },
    verify(url, i) {
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        return "invalid";
      }
      const e = u.searchParams.get("e") ?? "";
      const n = u.searchParams.get("n") ?? "";
      const s = u.searchParams.get("s") ?? "";
      if (!/^\d{1,12}$/.test(e) || !/^[0-9a-f]{16}$/.test(n) || !/^[0-9a-f]{64}$/.test(s)) return "invalid";
      if (!u.pathname.endsWith(`/${i.recordId}`)) return "invalid";
      const want = mac(opts.key, material(i, e, n));
      if (!timingSafeEqual(want, Buffer.from(s, "hex"))) return "invalid";
      return i.now.getTime() >= Number(e) * 1000 ? "expired" : "ok";
    },
  };
}

/**
 * Settings for the dev signer. In production this adapter must be replaced by the real storage provider's signer, so production refuses to start the
 * dev one rather than sign links nobody can serve.
 */
export function loadDevFileUrlSigner(env: Record<string, string | undefined>): DevFileUrlSigner {
  if (env.NODE_ENV === "production") throw new Error("FILE_URL_SIGNER: the dev signer must not run in production; configure the storage provider's signer");
  const key = env.FILE_URL_SIGNING_KEY ?? DEV_KEY;
  return createDevFileUrlSigner({ key: Buffer.from(key, "utf8"), baseUrl: env.FILE_URL_BASE ?? "http://localhost:3000/dev-files" });
}
