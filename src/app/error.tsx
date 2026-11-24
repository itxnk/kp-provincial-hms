"use client";

// Last-resort boundary for an unexpected failure. It shows no error details: they stay in the server logs.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="standalone">
      <h1 className="page-title">Something went wrong</h1>
      <p className="page-lead">The page could not be loaded. Try again. If it keeps happening, contact your hospital administrator.</p>
      <button type="button" className="btn-secondary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
