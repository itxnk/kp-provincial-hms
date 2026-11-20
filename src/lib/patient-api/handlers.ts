// The 14 patient REST handlers (PA-6, D-59): thin wrappers over the M01 commands. No rule lives here: validation, limits, lockout, audit and
// outbox are in the commands. This file only (1) checks the browser origin, (2) reads a small JSON body, (3) calls ONE command, (4) turns the
// command's result into an HTTP status with a fixed generic message, and (5) carries the refresh token in an HttpOnly cookie.
import { randomUUID } from 'node:crypto';
import type {
  claimPatientAccount,
  forgotPatientPassword,
  getCurrentPatient,
  loginPatientWithPassword,
  logoutPatient,
  lookupPatient,
  PasswordHasher,
  PatientAuthDeps,
  PatientOtpSender,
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
} from '@/modules/identity-access';
import { AppError } from '@/shared/errors';
import {
  applyCors,
  baseHeaders,
  bearerToken,
  checkOrigin,
  clearRefreshCookieHeader,
  clientKeyOf,
  failurePayload,
  jsonResponse,
  readCookie,
  readJsonBody,
  refreshCookieHeader,
  refreshCookieName,
  type OriginDecision,
} from './http';

/** The commands, injected so tests can run the HTTP layer without a database. Production passes the real ones (see `server.ts`). */
export interface PatientApiCommands {
  lookupPatient: typeof lookupPatient;
  claimPatientAccount: typeof claimPatientAccount;
  registerPatient: typeof registerPatient;
  resendRegistrationOtp: typeof resendRegistrationOtp;
  verifyRegistrationOtp: typeof verifyRegistrationOtp;
  setPatientPassword: typeof setPatientPassword;
  loginPatientWithPassword: typeof loginPatientWithPassword;
  requestPatientLoginOtp: typeof requestPatientLoginOtp;
  verifyPatientLoginOtp: typeof verifyPatientLoginOtp;
  refreshPatientSession: typeof refreshPatientSession;
  logoutPatient: typeof logoutPatient;
  getCurrentPatient: typeof getCurrentPatient;
  forgotPatientPassword: typeof forgotPatientPassword;
  verifyForgotPasswordOtp: typeof verifyForgotPasswordOtp;
  verifyAssistedRecovery: typeof verifyAssistedRecovery;
  resetPatientPassword: typeof resetPatientPassword;
}

/** One log line, ids and names only: never a request body, header, token, CNIC, phone or error message (report 7: no sensitive data in logs). */
export interface ApiLogEntry {
  correlationId: string;
  route: string;
  event: 'unexpected_error' | 'origin_denied';
  errorName?: string;
  errorCode?: string;
}

export interface PatientApiDeps {
  commands: PatientApiCommands;
  base: PatientAuthDeps;
  sender: PatientOtpSender;
  hasher: PasswordHasher;
  sessionSecret: string;
  allowedOrigins: readonly string[];
  /** True in production: `Secure` cookie and the `__Secure-` name. */
  secureCookies: boolean;
  log?: (entry: ApiLogEntry) => void;
  newId?: () => string;
  now?: () => Date;
}

/** The caller's User-Agent, cut to what the audit column holds; used for the audit trail only. */
const userAgentOf = (req: Request): string | undefined => req.headers.get('user-agent')?.slice(0, 256) || undefined;

const defaultLog = (e: ApiLogEntry): void => console.error(JSON.stringify(e));

type Method = 'POST' | 'GET';
interface Ctx {
  req: Request;
  body: Record<string, unknown>;
  clientKey: string;
  correlationId: string;
  origin: OriginDecision;
  now: Date;
  headers: Headers;
}
type Run = (c: Ctx) => Promise<Response>;

export function createPatientApi(deps: PatientApiDeps) {
  const log = deps.log ?? defaultLog;
  const newId = deps.newId ?? randomUUID;
  const nowOf = deps.now ?? (() => new Date());
  const cmd = deps.commands;
  const sessionDeps = { ...deps.base, sessionSecret: deps.sessionSecret };

  const finish = (
    c: { headers: Headers; origin: OriginDecision; correlationId: string },
    method: Method,
    status: number,
    payload: unknown,
  ): Response => {
    applyCors(c.headers, c.origin, `${method}, OPTIONS`);
    c.headers.set('X-Request-Id', c.correlationId);
    return jsonResponse(status, payload, c.headers);
  };
  const ok = (c: Ctx, method: Method, data: unknown = {}): Response =>
    finish(c, method, 200, {
      ok: true,
      data,
      meta: { correlationId: c.correlationId },
    });
  const fail = (
    c: Ctx,
    method: Method,
    code: string,
    extra: Record<string, unknown> = {},
  ): Response => {
    const f = failurePayload(code, c.correlationId, extra);
    return finish(c, method, f.status, f.payload);
  };
  /** Maps a command's `{ ok: false, code }` to the response. `INVALID_PASSWORD` is the only result that carries text from the command (its policy message is public). */
  const failed = (
    c: Ctx,
    method: Method,
    r: {
      code: string;
      field?: string;
      message?: string;
      invalidFields?: string[];
      retryAfterSeconds?: number;
    },
  ): Response => {
    if (r.code === 'OTP_COOLDOWN' && typeof r.retryAfterSeconds === 'number')
      return fail(c, method, r.code, { retryAfterSeconds: r.retryAfterSeconds });
    if (r.code === 'INVALID_PASSWORD')
      return fail(c, method, r.code, { field: r.field, message: r.message });
    if (r.code === 'INVALID_INPUT' && r.invalidFields)
      return fail(c, method, r.code, { invalidFields: r.invalidFields });
    return fail(c, method, r.code);
  };

  /** Runs one route: origin check, body, handler, and a catch-all that never lets an error text reach the caller or the log. */
  const route =
    (name: string, method: Method, run: Run) =>
    async (req: Request): Promise<Response> => {
      const correlationId = newId();
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      const base = { headers, origin, correlationId };
      if (origin.kind === 'denied') {
        log({ correlationId, route: name, event: 'origin_denied' });
        const f = failurePayload('FORBIDDEN_ORIGIN', correlationId);
        headers.set('X-Request-Id', correlationId);
        return jsonResponse(f.status, f.payload, headers);
      }
      try {
        let body: Record<string, unknown> = {};
        if (method === 'POST') {
          const parsed = await readJsonBody(req);
          if (!parsed.ok) {
            const f = failurePayload(parsed.code, correlationId);
            return finish(base, method, f.status, f.payload);
          }
          body = parsed.body;
        }
        return await run({
          req,
          body,
          clientKey: clientKeyOf(req),
          correlationId,
          origin,
          now: nowOf(),
          headers,
        });
      } catch (e) {
        log({
          correlationId,
          route: name,
          event: 'unexpected_error',
          errorName: e instanceof Error ? e.name : typeof e,
          errorCode: e instanceof AppError ? e.code : undefined,
        });
        const code =
          e instanceof AppError ? appErrorCode(e.code) : 'INTERNAL_ERROR';
        const f = failurePayload(code, correlationId);
        return finish(base, method, f.status, f.payload);
      }
    };

  /** A session result becomes: access token in the body, refresh token ONLY in the cookie. */
  const sessionResponse = (
    c: Ctx,
    r: {
      accessToken: string;
      accessExpiresAt: Date;
      refreshToken: string;
      refreshExpiresAt: Date;
      sessionExpiresAt?: Date;
    },
  ): Response => {
    c.headers.append(
      'Set-Cookie',
      refreshCookieHeader({
        secure: deps.secureCookies,
        token: r.refreshToken,
        expiresAt: r.refreshExpiresAt,
        now: c.now,
      }),
    );
    return ok(c, 'POST', {
      accessToken: r.accessToken,
      accessExpiresAt: r.accessExpiresAt.toISOString(),
      ...(r.sessionExpiresAt
        ? { sessionExpiresAt: r.sessionExpiresAt.toISOString() }
        : {}),
    });
  };

  return {
    // ---- registration (report 3.1, 3.4, 3.5)
    lookup: route('patients/lookup', 'POST', async (c) => {
      const r = await cmd.lookupPatient(deps.base, {
        cnic: c.body.cnic,
        clientKey: c.clientKey,
      });
      return r.ok ? ok(c, 'POST', { proceed: true }) : failed(c, 'POST', r);
    }),
    register: route('patients/register', 'POST', async (c) => {
      const r = await cmd.registerPatient(
        { ...deps.base, sender: deps.sender },
        {
          cnic: c.body.cnic,
          fullName: c.body.fullName,
          phone: c.body.phone,
          dateOfBirth: c.body.dateOfBirth,
          genderCode: c.body.genderCode,
          address: c.body.address,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok
        ? ok(c, 'POST', {
            otpValidSeconds: r.otpValidSeconds,
            resendCooldownSeconds: r.resendCooldownSeconds,
          })
        : failed(c, 'POST', r);
    }),
    // Existing hospital patient claims a portal account (PA-9). The code check and password step are the registration ones (otp/verify, auth/set-password).
    claimRequest: route('patients/claim/request', 'POST', async (c) => {
      const r = await cmd.claimPatientAccount(
        { ...deps.base, sender: deps.sender },
        { cnic: c.body.cnic, dateOfBirth: c.body.dateOfBirth, clientKey: c.clientKey, correlationId: c.correlationId },
      );
      return r.ok
        ? ok(c, 'POST', { otpValidSeconds: r.otpValidSeconds, resendCooldownSeconds: r.resendCooldownSeconds })
        : failed(c, 'POST', r);
    }),
    otpResend: route('otp/resend', 'POST', async (c) => {
      const r = await cmd.resendRegistrationOtp(
        { ...deps.base, sender: deps.sender },
        {
          cnic: c.body.cnic,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok
        ? ok(c, 'POST', {
            otpValidSeconds: r.otpValidSeconds,
            resendCooldownSeconds: r.resendCooldownSeconds,
          })
        : failed(c, 'POST', r);
    }),
    otpVerify: route('otp/verify', 'POST', async (c) => {
      const r = await cmd.verifyRegistrationOtp(deps.base, {
        cnic: c.body.cnic,
        code: c.body.code,
        clientKey: c.clientKey,
        correlationId: c.correlationId,
      });
      return r.ok
        ? ok(c, 'POST', {
            setupToken: r.setupToken,
            expiresAt: r.expiresAt.toISOString(),
          })
        : failed(c, 'POST', r);
    }),
    setPassword: route('auth/set-password', 'POST', async (c) => {
      const r = await cmd.setPatientPassword(
        { ...deps.base, hasher: deps.hasher },
        {
          setupToken: c.body.setupToken,
          password: c.body.password,
          confirmPassword: c.body.confirmPassword,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok ? ok(c, 'POST') : failed(c, 'POST', r);
    }),

    // ---- login and session (report 3.7, 4D)
    login: route('auth/login', 'POST', async (c) => {
      const r = await cmd.loginPatientWithPassword(
        { ...sessionDeps, hasher: deps.hasher },
        {
          cnic: c.body.cnic,
          password: c.body.password,
          clientKey: c.clientKey,
          userAgent: userAgentOf(c.req),
          correlationId: c.correlationId,
        },
      );
      return r.ok ? sessionResponse(c, r) : failed(c, 'POST', r);
    }),
    loginOtpRequest: route('auth/login/otp/request', 'POST', async (c) => {
      const r = await cmd.requestPatientLoginOtp(
        { ...deps.base, sender: deps.sender },
        {
          cnic: c.body.cnic,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok
        ? ok(c, 'POST', {
            otpValidSeconds: r.otpValidSeconds,
            resendCooldownSeconds: r.resendCooldownSeconds,
          })
        : failed(c, 'POST', r);
    }),
    loginOtpVerify: route('auth/login/otp/verify', 'POST', async (c) => {
      const r = await cmd.verifyPatientLoginOtp(sessionDeps, {
        cnic: c.body.cnic,
        code: c.body.code,
        clientKey: c.clientKey,
        userAgent: userAgentOf(c.req),
        correlationId: c.correlationId,
      });
      return r.ok ? sessionResponse(c, r) : failed(c, 'POST', r);
    }),
    /** The refresh token is read from the cookie ONLY (never from the body or a header), so script on a page cannot read it and a stolen access token cannot renew itself. */
    refresh: route('auth/refresh', 'POST', async (c) => {
      const token = readCookie(c.req, refreshCookieName(deps.secureCookies));
      const r = await cmd.refreshPatientSession(sessionDeps, {
        refreshToken: token,
        clientKey: c.clientKey,
        userAgent: userAgentOf(c.req),
        correlationId: c.correlationId,
      });
      if (r.ok) return sessionResponse(c, r);
      // A refresh the server will never accept again must not leave the dead cookie in the browser. A throttled one may still be good later.
      if (r.code !== 'RATE_LIMITED')
        c.headers.append(
          'Set-Cookie',
          clearRefreshCookieHeader(deps.secureCookies),
        );
      return failed(c, 'POST', r);
    }),
    /** Logout is idempotent: whatever the answer of the command, the browser's refresh cookie is cleared. */
    logout: route('auth/logout', 'POST', async (c) => {
      c.headers.append(
        'Set-Cookie',
        clearRefreshCookieHeader(deps.secureCookies),
      );
      await cmd.logoutPatient(sessionDeps, {
        accessToken: bearerToken(c.req),
        refreshToken: readCookie(c.req, refreshCookieName(deps.secureCookies)),
        clientKey: c.clientKey,
        userAgent: userAgentOf(c.req),
        correlationId: c.correlationId,
      });
      return ok(c, 'POST');
    }),
    me: route('auth/me', 'GET', async (c) => {
      const r = await cmd.getCurrentPatient(sessionDeps, {
        accessToken: bearerToken(c.req),
      });
      if (!r.ok) {
        c.headers.set('WWW-Authenticate', 'Bearer');
        return fail(c, 'GET', 'UNAUTHENTICATED');
      }
      return ok(c, 'GET', { patientId: r.patientId, authMethod: r.authMethod });
    }),

    // ---- recovery (report 3.8)
    forgot: route('auth/forgot-password', 'POST', async (c) => {
      const r = await cmd.forgotPatientPassword(
        { ...deps.base, sender: deps.sender },
        {
          cnic: c.body.cnic,
          phone: c.body.phone,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok
        ? ok(c, 'POST', {
            otpValidSeconds: r.otpValidSeconds,
            resendCooldownSeconds: r.resendCooldownSeconds,
          })
        : failed(c, 'POST', r);
    }),
    forgotVerify: route('auth/forgot-password/verify', 'POST', async (c) => {
      const r = await cmd.verifyForgotPasswordOtp(deps.base, {
        cnic: c.body.cnic,
        code: c.body.code,
        clientKey: c.clientKey,
        correlationId: c.correlationId,
      });
      return r.ok
        ? ok(c, 'POST', {
            resetToken: r.resetToken,
            expiresAt: r.expiresAt.toISOString(),
          })
        : failed(c, 'POST', r);
    }),
    assistedVerify: route('auth/assisted-recovery/verify', 'POST', async (c) => {
      const r = await cmd.verifyAssistedRecovery(deps.base, {
        cnic: c.body.cnic,
        code: c.body.code,
        clientKey: c.clientKey,
        correlationId: c.correlationId,
      });
      return r.ok
        ? ok(c, 'POST', {
            resetToken: r.resetToken,
            expiresAt: r.expiresAt.toISOString(),
          })
        : failed(c, 'POST', r);
    }),
    reset: route('auth/reset-password', 'POST', async (c) => {
      const r = await cmd.resetPatientPassword(
        { ...deps.base, hasher: deps.hasher },
        {
          resetToken: c.body.resetToken,
          password: c.body.password,
          confirmPassword: c.body.confirmPassword,
          clientKey: c.clientKey,
          correlationId: c.correlationId,
        },
      );
      return r.ok ? ok(c, 'POST') : failed(c, 'POST', r);
    }),

    /** Preflight for every route. An allowed origin gets the CORS headers; a request with no Origin gets a bare 204; any other origin gets 403 and no CORS headers. */
    options: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === 'denied')
        return new Response(null, { status: 403, headers });
      applyCors(headers, origin, 'GET, POST, OPTIONS');
      return new Response(null, { status: 204, headers });
    },
  };
}

export type PatientApi = ReturnType<typeof createPatientApi>;

function appErrorCode(code: AppError['code']): string {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 'UNAUTHENTICATED';
    case 'FORBIDDEN':
    case 'TENANT_VIOLATION':
      return 'FORBIDDEN';
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION':
      return 'VALIDATION_ERROR';
    case 'CONFLICT':
      return 'CONFLICT';
    default:
      return 'INTERNAL_ERROR';
  }
}
