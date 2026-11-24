// PD-2: ProfileController (V1.2 s.10), API-02 GET /api/patient/profile and API-03 PATCH /api/patient/profile. Thin: guard, body, ONE call to the M03
// module, fixed-message answer. No rule lives here (rules are in M03). The patient id is the session's; a patient_id or hospital id in the request is never read.
import type { getPatientProfile, updatePatientContact } from "@/modules/patient-identity";
import type { ChangePatientPasswordInput, ChangePatientPasswordResult, RequestPatientPhoneChangeInput, RequestPatientPhoneChangeResult, VerifyPatientPhoneChangeInput, VerifyPatientPhoneChangeResult } from "@/modules/identity-access";
import type { TxRunner } from "@/shared/sql";
import type { PatientProtectionKeys } from "@/modules/patient-identity";
import { applyCors, baseHeaders, checkOrigin, readJsonBody } from "@/lib/patient-api/http";
import { successBody } from "./envelope";
import { notFound, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface ProfileHandlerDeps extends PortalDeps {
  db: TxRunner;
  keys: PatientProtectionKeys;
  commands: { getPatientProfile: typeof getPatientProfile; updatePatientContact: typeof updatePatientContact };
  /** Signed-in change of the patient's own password (M01). Injected so this file imports no module command. */
  changePassword: (input: ChangePatientPasswordInput) => Promise<ChangePatientPasswordResult>;
  /** C-5 (D-78): change the mobile number with a code sent to the NEW number (M01). Injected so this file imports no module command. */
  phoneChange: {
    request: (input: RequestPatientPhoneChangeInput) => Promise<RequestPatientPhoneChangeResult>;
    verify: (input: VerifyPatientPhoneChangeInput) => Promise<VerifyPatientPhoneChangeResult>;
  };
  now?: () => Date;
}
const METHODS = "GET, PATCH";

export function createProfileHandlers(deps: ProfileHandlerDeps) {
  return {
    /** API-02. Only the global (IP) limit applies. */
    get: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      try {
        const profile = await deps.db.transaction((tx) => deps.commands.getPatientProfile(tx, deps.keys, g.ctx.patientId));
        if (!profile) return notFound(g.ctx, METHODS);
        return portalResponse(g.ctx, METHODS, 200, successBody(profile));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-03. 5 per minute per patient id (checked in the guard, after the IP limit). */
    patch: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS, route: "profile.update" });
      if (!g.ok) return g.response;
      const body = await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, METHODS, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      // C-5 (D-78): the number changes ONLY through the two code routes, so a stolen session cannot redirect login and recovery codes.
      if (body.body && typeof body.body === "object" && !Array.isArray(body.body) && "phone" in (body.body as Record<string, unknown>)) {
        return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", [{ field: "phone", message: "Change your mobile number with the code sent to the new number." }]);
      }
      try {
        const r = await deps.commands.updatePatientContact(
          { db: deps.db, keys: deps.keys, ...(deps.now ? { now: deps.now } : {}) },
          { patientId: g.ctx.patientId, body: body.body, correlationId: g.ctx.correlationId, ipAddress: g.ctx.ip, userAgent: g.ctx.userAgent },
        );
        if (r.ok) return portalResponse(g.ctx, METHODS, 200, successBody(r.profile, "Profile updated"));
        if (r.code === "VALIDATION") return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", r.errors);
        return notFound(g.ctx, METHODS);
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** POST /api/patient/profile/password. Needs the CURRENT password. Same 5 per minute per patient limit as the profile update. */
    changePassword: async (req: Request): Promise<Response> => {
      const m = "POST";
      const g = await requirePatient(deps, req, { methods: m, route: "profile.update" });
      if (!g.ok) return g.response;
      const body = await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, m, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      const b = (body.body && typeof body.body === "object" ? body.body : {}) as Record<string, unknown>;
      try {
        const r = await deps.changePassword({
          patientId: g.ctx.patientId, patientSessionId: g.ctx.patientSessionId,
          currentPassword: b.currentPassword, password: b.password, confirmPassword: b.confirmPassword, correlationId: g.ctx.correlationId,
        });
        if (r.ok) return portalResponse(g.ctx, m, 200, successBody({ otherSessionsEnded: r.otherSessionsEnded }, "Your password was changed."));
        if (r.code === "INVALID_PASSWORD") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: r.field, message: r.message }]);
        if (r.code === "WRONG_CURRENT_PASSWORD") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: "currentPassword", message: "Your current password is not correct." }]);
        if (r.code === "SAME_PASSWORD") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: "password", message: "The new password must be different from your current password." }]);
        if (r.code === "ACCOUNT_LOCKED") return portalFailure(g.ctx, m, "RATE_LIMITED", [], "Too many wrong passwords. Your account is locked for a short time. Try again later.");
        return notFound(g.ctx, m);
      } catch {
        return portalFailure(g.ctx, m, "INTERNAL_ERROR");
      }
    },
    /** POST /api/patient/profile/phone/request. Same 5 per minute per patient limit as the other profile writes (the 60 s code cooldown is stricter). */
    phoneRequest: async (req: Request): Promise<Response> => {
      const m = "POST";
      const g = await requirePatient(deps, req, { methods: m, route: "profile.update" });
      if (!g.ok) return g.response;
      const body = await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, m, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      const b = (body.body && typeof body.body === "object" ? body.body : {}) as Record<string, unknown>;
      try {
        const r = await deps.phoneChange.request({ patientId: g.ctx.patientId, phone: b.phone, correlationId: g.ctx.correlationId, ipAddress: g.ctx.ip, userAgent: g.ctx.userAgent });
        if (r.ok) return portalResponse(g.ctx, m, 200, successBody({ validSeconds: r.validSeconds, cooldownSeconds: r.cooldownSeconds }, "A code was sent to the new number."));
        if (r.code === "RATE_LIMITED") return portalFailure(g.ctx, m, "RATE_LIMITED", [], undefined, r.retryAfterSeconds);
        if (r.code === "INVALID_PHONE") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: "phone", message: "Phone number is invalid" }]);
        if (r.code === "SAME_PHONE") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: "phone", message: "This is already the number on your account." }]);
        if (r.code === "OTP_SEND_FAILED") return portalFailure(g.ctx, m, "CONFLICT", [], "We could not send the code. Try again later.");
        return notFound(g.ctx, m);
      } catch {
        return portalFailure(g.ctx, m, "INTERNAL_ERROR");
      }
    },
    /** POST /api/patient/profile/phone/verify. The pending number is held on the server; the body carries only the code. */
    phoneVerify: async (req: Request): Promise<Response> => {
      const m = "POST";
      const g = await requirePatient(deps, req, { methods: m, route: "profile.update" });
      if (!g.ok) return g.response;
      const body = await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, m, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      const b = (body.body && typeof body.body === "object" ? body.body : {}) as Record<string, unknown>;
      try {
        const r = await deps.phoneChange.verify({ patientId: g.ctx.patientId, patientSessionId: g.ctx.patientSessionId, code: b.code, correlationId: g.ctx.correlationId, ipAddress: g.ctx.ip, userAgent: g.ctx.userAgent });
        if (r.ok) {
          const profile = await deps.db.transaction((tx) => deps.commands.getPatientProfile(tx, deps.keys, g.ctx.patientId));
          if (!profile) return notFound(g.ctx, m);
          return portalResponse(g.ctx, m, 200, successBody(profile, "Your mobile number was changed."));
        }
        if (r.code === "INVALID_CODE") return portalFailure(g.ctx, m, "VALIDATION_ERROR", [{ field: "code", message: "The code is not correct." }]);
        if (r.code === "CODE_UNAVAILABLE") return portalFailure(g.ctx, m, "CONFLICT", [], "This code can no longer be used. Request a new code.");
        return notFound(g.ctx, m);
      } catch {
        return portalFailure(g.ctx, m, "INTERNAL_ERROR");
      }
    },
    optionsPhone: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === "denied") return new Response(null, { status: 403, headers });
      applyCors(headers, origin, "POST, OPTIONS");
      return new Response(null, { status: 204, headers });
    },
    optionsPassword: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === "denied") return new Response(null, { status: 403, headers });
      applyCors(headers, origin, "POST, OPTIONS");
      return new Response(null, { status: 204, headers });
    },
    /** Preflight: an allowed origin gets the CORS headers, no Origin gets a bare 204, any other origin gets 403. */
    options: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === "denied") return new Response(null, { status: 403, headers });
      applyCors(headers, origin, `${METHODS}, OPTIONS`);
      return new Response(null, { status: 204, headers });
    },
  };
}
export type ProfileHandlers = ReturnType<typeof createProfileHandlers>;
