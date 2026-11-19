"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sessionNoticeState, type SessionNoticeState } from "./session-notice";

export function SessionNotice({ expiresAtMs }: { expiresAtMs: number }) {
  // Starts as "none" so the server and first client render match; the timer fills it in.
  const [state, setState] = useState<SessionNoticeState>({ kind: "none" });
  useEffect(() => {
    const tick = () => setState(sessionNoticeState(Date.now(), expiresAtMs));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, [expiresAtMs]);

  if (state.kind === "none") return null;
  return (
    <div className={state.kind === "ended" ? "session-notice session-notice-ended" : "session-notice"} role="status">
      {state.kind === "ending" ? (
        <p>
          Your session ends in {state.minutesLeft} {state.minutesLeft === 1 ? "minute" : "minutes"}. Finish what you are doing, then sign in again.
        </p>
      ) : (
        <p>
          Your session has ended. <Link href="/login">Sign in again</Link> to continue.
        </p>
      )}
    </div>
  );
}
