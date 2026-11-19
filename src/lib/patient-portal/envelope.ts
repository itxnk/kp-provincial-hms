// PD-1 (a): the Patient Dashboard response envelope (PM V1.2 section 1, D-62). Pure: no Next.js, no database.
// Success: { success: true, message?, data, meta? }  (meta ONLY on lists).  Error: { success: false, message, errors[{field,message}], statusCode }.
// Every message is a fixed string chosen here, never text taken from the request or from a thrown error (same rule as D-59).

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}
export interface FieldError {
  field: string;
  message: string;
}
export interface PortalSuccess<T> {
  success: true;
  message?: string;
  data: T;
  meta?: ListMeta;
}
export interface PortalError {
  success: false;
  message: string;
  errors: FieldError[];
  statusCode: number;
}

export const PORTAL_ERRORS = {
  VALIDATION_ERROR: { status: 400, message: "Some details are missing or not valid." },
  UNAUTHENTICATED: { status: 401, message: "Your session has ended. Sign in again." },
  NOT_FOUND: { status: 404, message: "Not found." },
  PAYLOAD_TOO_LARGE: { status: 413, message: "The request is too large." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "Send the request as application/json." },
  CONFLICT: { status: 409, message: "This can't be done right now." },
  RATE_LIMITED: { status: 429, message: "Too many requests. Try again later." },
  INTERNAL_ERROR: { status: 500, message: "Something went wrong. Try again later." },
} as const;
export type PortalErrorCode = keyof typeof PORTAL_ERRORS;

export function successBody<T>(data: T, message?: string): PortalSuccess<T> {
  return message === undefined ? { success: true, data } : { success: true, message, data };
}

export function listMeta(page: number, limit: number, total: number): ListMeta {
  return { page, limit, total, pages: total === 0 ? 0 : Math.ceil(total / limit) };
}

/** A list answer: the only place `meta` appears. */
export function listBody<T>(items: readonly T[], meta: ListMeta): PortalSuccess<T[]> {
  return { success: true, data: [...items], meta };
}

/**
 * An error answer. `errors` is always present (empty unless it is a 400 with field problems). `message` may be overridden only with a
 * fixed literal from the code (e.g. the 409 "This slot is no longer available" of V1.2 section 3), never with request or error text.
 */
export function errorBody(code: PortalErrorCode, errors: FieldError[] = [], fixedMessage?: string): PortalError {
  const spec = PORTAL_ERRORS[code];
  return { success: false, message: fixedMessage ?? spec.message, errors, statusCode: spec.status };
}
