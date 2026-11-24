import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Access denied | KP Provincial HMS" };

// Shown when a server-side permission check refuses a request (requirePermission, not built yet). It never says which
// permission or scope was missing, so it does not reveal what exists.
export default async function AccessDeniedPage() {
  await requireUser();
  return (
    <>
      <h1 className="page-title">You don't have access to this page</h1>
      <p className="page-lead">Your account's roles don't include this area. If you need it, ask your hospital administrator to review your access.</p>
      <p>
        <Link href="/home" className="btn-secondary">
          Go to home
        </Link>
      </p>
    </>
  );
}
