// The one place where thrown module errors become what a screen may see (API contracts 4.3, 4.5; M01-TRACKS section 2).
// Commands and queries throw the shared errors in src/shared/errors.ts. Nothing that reaches a screen may carry a
// permission code, whether a target exists, a lock reason, a stack, SQL or the original error message.
import { AppError, type AppErrorCode } from "@/shared/errors";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL_ERROR";

export type ActionResult<T> =
  | {
      ok: true;
      data: T;
      meta: { commandId: string; correlationId: string; completedAt: string; resourceVersion?: number };
    }
  | {
      ok: false;
      error: {
        code: ErrorCode;
        message: string;
        fieldErrors?: Record<string, string[]>;
        retryable: boolean;
        correlationId: string;
      };
    };

export type ActionFailure = Extract<ActionResult<never>, { ok: false }>["error"];

/** Fixed, user-facing text per code. The thrown message is never used, except as a field-level validation hint. */
const SAFE_MESSAGE: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Your session has ended. Sign in again to continue.",
  FORBIDDEN: "You don't have access to do this.",
  NOT_FOUND: "We couldn't find what you were looking for.",
  VALIDATION_ERROR: "Some details need to be corrected.",
  CONFLICT: "This can't be done in the current state. Refresh the page and try again.",
  INTERNAL_ERROR: "Something went wrong. Try again, and give the reference code to support if it keeps happening.",
};

const CODE_MAP: Record<AppErrorCode, ErrorCode> = {
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  // A cross-tenant attempt looks exactly like a refusal to the person (it is logged, never explained).
  TENANT_VIOLATION: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION_ERROR",
  CONFLICT: "CONFLICT",
};

const MAX_FIELD_MESSAGE = 200;

/**
 * Field errors from a ValidationError. M01 and M02 throw `details: { field }` with a short rule message ("End date must
 * be after the start date"); a future `details.fieldErrors` record is accepted too. Only plain strings are kept.
 */
export function fieldErrorsOf(err: AppError): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {};
  const details = err.details;
  const add = (field: unknown, msg: unknown) => {
    if (typeof field !== "string" || !field || typeof msg !== "string" || !msg) return;
    (out[field] ??= []).push(msg.slice(0, MAX_FIELD_MESSAGE));
  };
  if (details && typeof details.field === "string") add(details.field, err.message);
  const many = details?.fieldErrors;
  if (many && typeof many === "object" && !Array.isArray(many)) {
    for (const [field, msgs] of Object.entries(many as Record<string, unknown>)) {
      if (Array.isArray(msgs)) for (const m of msgs) add(field, m);
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export interface ToActionResultOptions {
  correlationId?: string;
  /** Test seams. */
  now?: () => Date;
  newId?: () => string;
  /** Server-side log. Defaults to console.error. Never reaches the screen. */
  log?: (entry: { correlationId: string; code: AppErrorCode | "UNEXPECTED"; error: unknown }) => void;
}

const defaultLog: NonNullable<ToActionResultOptions["log"]> = ({ correlationId, code, error }) => {
  // Tenant violations are always a bug or an attack and unexpected errors need a stack: both are logged here only.
  console.error(`[action ${correlationId}] ${code}`, error);
};

/** Turns any thrown value into the failure a screen may show. */
export function toActionFailure(err: unknown, opts: ToActionResultOptions = {}): ActionFailure {
  const correlationId = opts.correlationId ?? (opts.newId ?? (() => crypto.randomUUID()))();
  const log = opts.log ?? defaultLog;

  if (!(err instanceof AppError)) {
    log({ correlationId, code: "UNEXPECTED", error: err });
    return { code: "INTERNAL_ERROR", message: SAFE_MESSAGE.INTERNAL_ERROR, retryable: false, correlationId };
  }
  if (err.code === "TENANT_VIOLATION") log({ correlationId, code: err.code, error: err });

  const code = CODE_MAP[err.code] ?? "INTERNAL_ERROR";
  const failure: ActionFailure = { code, message: SAFE_MESSAGE[code], retryable: false, correlationId };
  if (code === "VALIDATION_ERROR" || code === "CONFLICT") {
    const fieldErrors = fieldErrorsOf(err);
    if (fieldErrors) {
      failure.fieldErrors = fieldErrors;
      // A conflict that names the field (for example a CNIC already in use) reads as a correctable form error, not "refresh the page".
      if (code === "CONFLICT") failure.message = "This already exists or overlaps with something that does. Check the highlighted details.";
    }
  }
  return failure;
}

/** Runs a module command or query and returns the standard result. Never throws. */
export async function toActionResult<T>(fn: () => Promise<T>, opts: ToActionResultOptions = {}): Promise<ActionResult<T>> {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const correlationId = opts.correlationId ?? newId();
  try {
    const data = await fn();
    return { ok: true, data, meta: { commandId: newId(), correlationId, completedAt: (opts.now ?? (() => new Date()))().toISOString() } };
  } catch (err) {
    return { ok: false, error: toActionFailure(err, { ...opts, correlationId }) };
  }
}

export type PageGuardTarget = { kind: "redirect"; to: string } | { kind: "not-found" };

/**
 * Where a page guard sends a thrown error. UNAUTHENTICATED goes to the login page (same "session ended" notice as
 * requireUser). FORBIDDEN and TENANT_VIOLATION go to /access-denied, which never names a permission or scope.
 * NOT_FOUND is the same 404 the workspace guards give. Anything else returns null: the caller rethrows it.
 */
export function pageGuardTarget(err: unknown): PageGuardTarget | null {
  if (!(err instanceof AppError)) return null;
  switch (err.code) {
    case "UNAUTHENTICATED":
      return { kind: "redirect", to: "/login?reason=ended" };
    case "FORBIDDEN":
    case "TENANT_VIOLATION":
      return { kind: "redirect", to: "/access-denied" };
    case "NOT_FOUND":
      return { kind: "not-found" };
    default:
      return null;
  }
}
