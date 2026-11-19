/**
 * Per-request context, built server-side by M01 after authentication and tenant resolution.
 * Nothing in it may come from client-supplied values except the credential used to look the session up.
 */

/** Matches the AuditEvent.actorType catalogue. PATIENT (D-48): an acting patient has no GlobalUser row, so `userId` stays null and the patient id goes in the audit resourceId. */
export type PrincipalKind = "USER" | "SERVICE" | "SYSTEM" | "PATIENT";

export interface Principal {
  kind: PrincipalKind;
  /** GlobalUser.userId; null for SYSTEM (and for a SERVICE that has no user row). */
  userId: string | null;
  /** GlobalUser.sessionVersion seen when the session was loaded; compared on each request. */
  sessionVersion: bigint | null;
}

export interface RequestContext {
  principal: Principal;
  /**
   * The hospital resolved server-side from the route slug + current assignments/deployment.
   * null for province-level or system work. Never trust a hospital id sent by the client.
   */
  activeHospitalId: string | null;
  /** UUID tying together the request, its audit events and its outbox events. */
  correlationId: string;
  /** Caller address and user agent for the audit trail (PD-1, PM V1.2 s.9). Set by the HTTP layer; absent for jobs and server actions. */
  client?: { ipAddress?: string | null; userAgent?: string | null };
}

export const systemContext = (correlationId: string): RequestContext => ({
  principal: { kind: "SYSTEM", userId: null, sessionVersion: null },
  activeHospitalId: null,
  correlationId,
});
