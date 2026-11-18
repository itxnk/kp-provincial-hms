import Link from "next/link";

export default function NotFound() {
  return (
    <main className="standalone">
      <h1 className="page-title">Page not found</h1>
      <p className="page-lead">The page you asked for doesn't exist, or the address is wrong.</p>
      <Link href="/" className="btn-secondary">
        Go to home
      </Link>
    </main>
  );
}
