// Server-side session helpers for the app layer: cookie handling and the per-request principal (D-25, D-30).
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getCurrentPrincipal,
  issueSessionToken,
  loadSessionPolicy,
  loadSessionSecret,
  type CurrentPrincipalResult,
} from "@/modules/identity-access";
import { getTxRunner } from "@/shared/db";

const isProd = process.env.NODE_ENV === "production";
// The __Host- prefix makes browsers insist on Secure, Path=/ and no Domain, so it only applies in production.
export const SESSION_COOKIE = isProd ? "__Host-kp_session" : "kp_session";

export const sessionSecret = () => loadSessionSecret();

export async function startSession(userId: string, sessionVersion: bigint): Promise<void> {
  const policy = loadSessionPolicy();
  const token = issueSessionToken({ userId, sessionVersion }, policy, sessionSecret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: isProd, path: "/", maxAge: policy.maxAgeSeconds });
}

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Call this at the top of every protected page and Server Action. */
export async function getCurrentUser(): Promise<CurrentPrincipalResult> {
  return getCurrentPrincipal({ db: getTxRunner(), secret: sessionSecret() }, { sessionToken: await readSessionToken() });
}

export type SignedInUser = Extract<CurrentPrincipalResult, { ok: true }>;

/**
 * For protected pages and layouts: returns the signed-in user or redirects to /login. Cached per request, so the layout
 * and the page can both call it with one database check. A layout does not re-run on client-side navigation, so every
 * protected page must call this itself (D-30, D-31).
 */
export const requireUser = cache(async (): Promise<SignedInUser> => {
  const session = await getCurrentUser();
  if (!session.ok) redirect(session.code === "NO_SESSION" ? "/login" : "/login?reason=ended");
  return session;
});
