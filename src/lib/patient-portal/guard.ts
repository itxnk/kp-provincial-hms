// PD-1 (b) and (c): the patient guard, the ownership helper and the response writer of the dashboard API. No database import: the session check is
// the injected `getCurrentPatient` (the M01 command built in PA-4, which checks token signature, live session row and ACTIVE patient on every call, D-52).
import { randomUUID } from "node:crypto";
import type { getCurrentPatient } from "@/modules/identity-access";
import { applyCors, baseHeaders, bearerToken, checkOrigin, clientKeyOf, jsonResponse, type OriginDecision } from "@/lib/patient-api/http";
import { errorBody, PORTAL_ERRORS, type FieldError, type PortalErrorCode } from "./envelope";
import { enforceIp, enforcePatient, type PortalLimiterStore, type PortalLimitName } from "./limiter";

export interface PortalDeps {
  getCurrentPatient: typeof getCurrentPatient;
  /** The same deps the PA handlers use for `getCurrentPatient` (db, keys, policy, sessionSecret). */
  sessionDeps: Parameters<typeof getCurrentPatient>[0];
  limiter: PortalLimiterStore;
  allowedOrigins: readonly string[];
  newId?: () => string;
}

/** What a route handler gets once the request is authenticated. `patientId` comes ONLY from the verified session, never from the request. */
export interface PortalCtx {
  patientId: string;
  patientSessionId: string;
  ip: string;
  userAgent: string | null;
  correlationId: string;
  origin: OriginDecision;
  headers: Headers;
}

export type GuardResult = { ok: true; ctx: PortalCtx } | { ok: false; response: Response };

/** Writes any portal response: no-store headers, CORS for an allowed origin, X-Request-Id, and Retry-After when given. */
export function portalResponse(c: { headers: Headers; origin: OriginDecision; correlationId: string }, methods: string, status: number, payload: unknown, retryAfterSeconds?: number): Response {
  applyCors(c.headers, c.origin, `${methods}, OPTIONS`);
  c.headers.set("X-Request-Id", c.correlationId);
  if (retryAfterSeconds !== undefined) c.headers.set("Retry-After", String(Math.max(1, Math.ceil(retryAfterSeconds))));
  return jsonResponse(status, payload, c.headers);
}

export function portalFailure(c: { headers: Headers; origin: OriginDecision; correlationId: string }, methods: string, code: PortalErrorCode, errors: FieldError[] = [], fixedMessage?: string, retryAfterSeconds?: number): Response {
  return portalResponse(c, methods, PORTAL_ERRORS[code].status, errorBody(code, errors, fixedMessage), retryAfterSeconds);
}

/**
 * Order: browser origin, IP limit, bearer token, live session, then the route's patient limit. An unauthenticated request is counted only against the
 * IP. Every failure to authenticate is the same 401 body (no hint whether the token was missing, forged, expired or revoked).
 * `route` selects the V1.2 section 2 patient limit; routes with only the global limit omit it.
 */
export async function requirePatient(deps: PortalDeps, req: Request, opts: { methods: string; route?: PortalLimitName }): Promise<GuardResult> {
  const correlationId = (deps.newId ?? randomUUID)();
  const origin = checkOrigin(req, deps.allowedOrigins);
  const base = { headers: baseHeaders(), origin, correlationId };
  const ip = clientKeyOf(req);
  if (origin.kind === "denied") return { ok: false, response: portalFailure(base, opts.methods, "UNAUTHENTICATED") };

  const ipOnly = await enforceIp(deps.limiter, ip);
  if (!ipOnly.allowed) return { ok: false, response: portalFailure(base, opts.methods, "RATE_LIMITED", [], undefined, ipOnly.retryAfterSeconds) };

  const token = bearerToken(req);
  const who = token ? await deps.getCurrentPatient(deps.sessionDeps, { accessToken: token }).catch(() => null) : null;
  if (!who || !who.ok) return { ok: false, response: portalFailure(base, opts.methods, "UNAUTHENTICATED") };

  if (opts.route) {
    const p = await enforcePatient(deps.limiter, who.patientId, opts.route);
    if (!p.allowed) return { ok: false, response: portalFailure(base, opts.methods, "RATE_LIMITED", [], undefined, p.retryAfterSeconds) };
  }
  return { ok: true, ctx: { patientId: who.patientId, patientSessionId: who.patientSessionId, ip, userAgent: (req.headers.get("user-agent") ?? "").slice(0, 256) || null, correlationId, origin, headers: base.headers } };
}

/**
 * Ownership (V1.2 section 10): a row that is missing and a row that belongs to someone else must be indistinguishable. Call it on every `:id` read:
 * `ownedOrNull(row, ctx.patientId)`; `null` becomes `notFound(ctx)`, one body for both cases.
 */
export function ownedOrNull<T extends { patientId: string }>(row: T | null | undefined, patientId: string): T | null {
  return row && row.patientId === patientId ? row : null;
}
export const notFound = (c: PortalCtx, methods: string): Response => portalFailure(c, methods, "NOT_FOUND");
