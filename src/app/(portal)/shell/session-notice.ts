// Pure helper for the "session ending" banner. The server still decides whether a session is valid on every request.
export const NOTICE_WINDOW_MS = 5 * 60_000;

export type SessionNoticeState =
  | { kind: "none" }
  | { kind: "ending"; minutesLeft: number }
  | { kind: "ended" };

export function sessionNoticeState(nowMs: number, expiresAtMs: number): SessionNoticeState {
  const left = expiresAtMs - nowMs;
  if (left <= 0) return { kind: "ended" };
  if (left <= NOTICE_WINDOW_MS) return { kind: "ending", minutesLeft: Math.max(1, Math.ceil(left / 60_000)) };
  return { kind: "none" };
}
