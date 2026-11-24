import Link from "next/link";

// Shown inside the shell for an unknown address, or a hospital or area the person cannot open (the same screen for both).
export default function PortalNotFound() {
  return (
    <>
      <h1 className="page-title">Page not found</h1>
      <p className="page-lead">This page doesn't exist, or you don't have access to it.</p>
      <Link href="/home" className="btn-secondary">
        Go to home
      </Link>
    </>
  );
}
