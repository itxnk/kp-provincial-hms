// A deterministic UUID from a text (name-based, SHA-256, laid out as a version-5 UUID). Used so a retried command derives the SAME idempotency key for the
// notification it creates (PD-5): a replay can never put a second notification in the inbox.
import { createHash } from "node:crypto";

export function deterministicUuid(name: string): string {
  const h = createHash("sha256").update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}
