// Production wiring of the patient REST API (PA-6, D-59). Server-only: imported by the route files under src/app/api/v1 and nowhere else.
import { randomUUID } from "node:crypto";
import {
  createArgon2Hasher,
  createPatientOtpSender,
  forgotPatientPassword,
  getCurrentPatient,
  loadPatientAuthPolicy,
  loadPatientRequestLimits,
  loadSessionSecret,
  loginPatientWithPassword,
  logoutPatient,
  lookupPatient,
  claimPatientAccount,
  refreshPatientSession,
  registerPatient,
  requestPatientLoginOtp,
  resendRegistrationOtp,
  resetPatientPassword,
  setPatientPassword,
  verifyAssistedRecovery,
  verifyForgotPasswordOtp,
  verifyPatientLoginOtp,
  verifyRegistrationOtp,
} from "@/modules/identity-access";
import { loadPatientProtectionKeys } from "@/modules/patient-identity";
import { getRateLimiter } from "@/lib/staff-auth";
import { getTxRunner } from "@/shared/db";
import { createPatientApi, type PatientApi } from "./handlers";
import { baseHeaders, failurePayload, jsonResponse, parseAllowedOrigins } from "./http";

const isProduction = (): boolean => process.env.NODE_ENV === "production";

function build(): PatientApi {
  return createPatientApi({
    commands: {
      lookupPatient,
      claimPatientAccount,
      registerPatient,
      resendRegistrationOtp,
      verifyRegistrationOtp,
      setPatientPassword,
      loginPatientWithPassword,
      requestPatientLoginOtp,
      verifyPatientLoginOtp,
      refreshPatientSession,
      logoutPatient,
      getCurrentPatient,
      forgotPatientPassword,
      verifyForgotPasswordOtp,
      verifyAssistedRecovery,
      resetPatientPassword,
    },
    base: {
      db: getTxRunner(),
      keys: loadPatientProtectionKeys(),
      policy: loadPatientAuthPolicy(),
      limits: loadPatientRequestLimits(),
      // One limiter per server process (see src/lib/staff-auth.ts): with several instances it must become a shared store (Redis) before production.
      limiter: getRateLimiter(),
    },
    // C-7: real SMS when SMS_PROVIDER=http, else the DEV sender (which refuses to send in production).
    sender: createPatientOtpSender(),
    hasher: createArgon2Hasher(),
    sessionSecret: loadSessionSecret(),
    allowedOrigins: parseAllowedOrigins(process.env.PATIENT_API_ALLOWED_ORIGINS, isProduction()),
    secureCookies: isProduction(),
  });
}

// Built on the first request, not at import, so `next build` does not need the production environment. A failed build is retried on the next request.
const g = globalThis as unknown as { __kpPatientApi?: PatientApi };
const patientApi = (): PatientApi => (g.__kpPatientApi ??= build());

/**
 * What a route file exports. A missing or invalid setting (keys, limits, origins, secret) is a configuration fault: the caller gets the same generic 500
 * as any other failure and the log gets the setting's message (which names the setting, never a value).
 */
export const patientRoute = (name: keyof PatientApi) => async (req: Request): Promise<Response> => {
  let api: PatientApi;
  try {
    api = patientApi();
  } catch (e) {
    const correlationId = randomUUID();
    console.error(JSON.stringify({ correlationId, event: "patient_api_configuration_error", message: e instanceof Error ? e.message : "unknown" }));
    const f = failurePayload("INTERNAL_ERROR", correlationId);
    return jsonResponse(f.status, f.payload, baseHeaders());
  }
  return api[name](req);
};
