/**
 * Error types shared by every module's commands and queries.
 * Server Actions / route handlers translate these into responses; modules never return raw DB errors.
 */
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "TENANT_VIOLATION";

export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** No valid session, or the session is expired/revoked (stale sessionVersion). */
export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication required", details?: Record<string, unknown>) {
    super("UNAUTHENTICATED", message, details);
  }
}

/** Authenticated, but no current permission/scope for the action. */
export class ForbiddenError extends AppError {
  constructor(message = "Not permitted", details?: Record<string, unknown>) {
    super("FORBIDDEN", message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found", details?: Record<string, unknown>) {
    super("NOT_FOUND", message, details);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("VALIDATION", message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("CONFLICT", message, details);
  }
}

/** A query or command tried to touch another hospital's data. Always a bug or an attack; log it. */
export class TenantViolationError extends AppError {
  constructor(message = "Cross-tenant access blocked", details?: Record<string, unknown>) {
    super("TENANT_VIOLATION", message, details);
  }
}
