// Liveness check for the Docker HEALTHCHECK and the host platform. Public on purpose: no session, no database.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" });
}
