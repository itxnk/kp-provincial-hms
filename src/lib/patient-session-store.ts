// In-memory handoff of the access token from the patient login screen to the dashboard (same browser tab, client-side navigation).
// Nothing is written to browser storage. A full page reload empties it, and the dashboard then renews the session from the
// HttpOnly refresh cookie instead.
let handoff: { token: string; at: number } | null = null;

export function rememberAccessToken(token: string): void {
  handoff = { token, at: Date.now() };
}

/** Returns the token once (it is cleared on read) and only if it is fresh. */
export function takeAccessToken(maxAgeMs = 60_000): string | null {
  const h = handoff;
  handoff = null;
  return h && Date.now() - h.at <= maxAgeMs ? h.token : null;
}
