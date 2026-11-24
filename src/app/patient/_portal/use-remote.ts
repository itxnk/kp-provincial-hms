"use client";
import { useEffect, useRef, useState } from "react";
import type { PortalResult } from "@/lib/patient-portal-client";

const LOAD_FAILED = "Something went wrong. Please try again.";

export type Remote<T> = { state: "loading" } | { state: "done"; result: PortalResult<T> };

/** Runs `load` when `key` changes (or `reload()` is called) and keeps the latest answer. A stale answer from an earlier key is dropped. */
export function useRemote<T>(load: () => Promise<PortalResult<T>>, key: string): { remote: Remote<T>; reload: () => void; setData: (data: T) => void } {
  const [remote, setRemote] = useState<Remote<T>>({ state: "loading" });
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let live = true;
    setRemote({ state: "loading" });
    // A loader that rejects must not leave the screen on "loading" for ever: the person gets the same error box as for any failed call.
    loader.current().then(
      (result) => { if (live) setRemote({ state: "done", result }); },
      () => { if (live) setRemote({ state: "done", result: { kind: "error", message: LOAD_FAILED, status: 0 } }); },
    );
    return () => { live = false; };
  }, [key, tick]);
  return {
    remote,
    reload: () => setTick((n) => n + 1),
    // Replace the data of a successful answer in place (after a cancel or a mark-as-read) without asking again.
    setData: (data) => setRemote((r) => (r.state === "done" && r.result.kind === "ok" ? { state: "done", result: { ...r.result, data } } : r)),
  };
}
