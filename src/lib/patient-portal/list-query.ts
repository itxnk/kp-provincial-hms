// PD-1 (d): list-query parser (PM V1.2 section 7). Pure.
// page default 1, limit default 10, max 50 (G-9: a larger limit is REJECTED with a field error, not capped); sort=field:asc|desc against a per-resource
// whitelist; filters typed and whitelisted; any unknown query parameter is a 400. Nothing is passed on from the request that is not on the whitelist.
import type { FieldError } from "./envelope";

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

export type FilterType = "string" | "boolean" | "uuid" | "date" | readonly string[];
export interface ListSpec {
  /** Allowed filter names (as in the API, snake_case) and their type. `from` / `to` are dates and are checked as a pair. */
  filters: Readonly<Record<string, FilterType>>;
  /** Allowed sort fields. */
  sorts: readonly string[];
  /** Used when `sort` is absent. */
  defaultSort: { field: string; direction: "asc" | "desc" };
}
export interface ListQuery {
  page: number;
  limit: number;
  offset: number;
  sort: { field: string; direction: "asc" | "desc" };
  filters: Record<string, string | boolean | Date>;
}
export type ListQueryResult = { ok: true; query: ListQuery } | { ok: false; errors: FieldError[] };

export const RESOURCE_LISTS = {
  appointments: { filters: { status: ["booked", "cancelled", "completed"], doctor_id: "uuid", from: "date", to: "date" }, sorts: ["scheduled_at", "created_at", "status"], defaultSort: { field: "scheduled_at", direction: "desc" } },
  records: { filters: { type: "string", doctor_id: "uuid", from: "date", to: "date" }, sorts: ["record_date", "created_at"], defaultSort: { field: "record_date", direction: "desc" } },
  prescriptions: { filters: { doctor_id: "uuid", from: "date", to: "date" }, sorts: ["issued_at"], defaultSort: { field: "issued_at", direction: "desc" } },
  notifications: { filters: { is_read: "boolean", from: "date", to: "date" }, sorts: ["created_at", "is_read"], defaultSort: { field: "created_at", direction: "desc" } },
} as const satisfies Record<string, ListSpec>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSITIVE_INT = /^[1-9][0-9]{0,8}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;

function parseDate(v: string): Date | null {
  if (!ISO_DATE.test(v)) return null;
  const d = new Date(v.length === 10 ? `${v}T00:00:00.000Z` : v);
  if (Number.isNaN(d.getTime())) return null;
  // new Date rolls 2026-02-31 over to March: a calendar date must come back unchanged.
  if (v.length === 10 && d.toISOString().slice(0, 10) !== v) return null;
  return d;
}

export function parseListQuery(params: URLSearchParams, spec: ListSpec): ListQueryResult {
  const errors: FieldError[] = [];
  const allowed = new Set<string>(["page", "limit", "sort", ...Object.keys(spec.filters)]);
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) continue; // a repeated name is reported once
    seen.add(key);
    if (!allowed.has(key)) errors.push({ field: key, message: "This parameter is not supported." });
    else if (params.getAll(key).length > 1) errors.push({ field: key, message: "Send this parameter once." });
  }

  let page = DEFAULT_PAGE;
  const rawPage = params.get("page");
  if (rawPage !== null) {
    if (POSITIVE_INT.test(rawPage)) page = Number(rawPage);
    else errors.push({ field: "page", message: "Page must be a whole number of 1 or more." });
  }
  let limit = DEFAULT_LIMIT;
  const rawLimit = params.get("limit");
  if (rawLimit !== null) {
    if (!POSITIVE_INT.test(rawLimit)) errors.push({ field: "limit", message: "Limit must be a whole number of 1 or more." });
    else if (Number(rawLimit) > MAX_LIMIT) errors.push({ field: "limit", message: `Limit must be at most ${MAX_LIMIT}.` });
    else limit = Number(rawLimit);
  }

  let sort = spec.defaultSort;
  const rawSort = params.get("sort");
  if (rawSort !== null) {
    const m = /^([a-z_]+):(asc|desc)$/.exec(rawSort);
    if (!m || !spec.sorts.includes(m[1]!)) errors.push({ field: "sort", message: `Use sort=field:asc or sort=field:desc with one of: ${spec.sorts.join(", ")}.` });
    else sort = { field: m[1]!, direction: m[2] as "asc" | "desc" };
  }

  const filters: Record<string, string | boolean | Date> = {};
  for (const [name, type] of Object.entries(spec.filters)) {
    const raw = params.get(name);
    if (raw === null) continue;
    if (type === "string") {
      if (raw.length >= 1 && raw.length <= 60) filters[name] = raw;
      else errors.push({ field: name, message: "This value is not valid." });
    } else if (type === "uuid") {
      if (UUID.test(raw)) filters[name] = raw.toLowerCase();
      else errors.push({ field: name, message: "This value is not valid." });
    } else if (type === "boolean") {
      if (raw === "true" || raw === "false") filters[name] = raw === "true";
      else errors.push({ field: name, message: "Use true or false." });
    } else if (type === "date") {
      const d = parseDate(raw);
      if (d) filters[name] = d;
      else errors.push({ field: name, message: "Use a date such as 2026-11-16." });
    } else if ((type as readonly string[]).includes(raw)) filters[name] = raw;
    else errors.push({ field: name, message: `Use one of: ${(type as readonly string[]).join(", ")}.` });
  }
  const from = filters.from;
  const to = filters.to;
  if (from instanceof Date && to instanceof Date && from.getTime() > to.getTime()) errors.push({ field: "from", message: "From must not be after to." });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, query: { page, limit, offset: (page - 1) * limit, sort, filters } };
}
