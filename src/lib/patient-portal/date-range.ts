// PD-4: the `from` / `to` filters of a list, as a half-open UTC range. Pure.
// `from` is inclusive. `to` is inclusive too: a date-only `to` (2026-11-16) means the end of that UTC day, so it becomes "before the next day starts";
// a `to` with a time means up to and including that instant. Days are UTC (D-70, D-71).
import type { ListQuery } from "./list-query";

export function inclusiveDateRange(q: ListQuery, params: URLSearchParams): { from?: Date; before?: Date } {
  const from = q.filters.from instanceof Date ? q.filters.from : undefined;
  const to = q.filters.to instanceof Date ? q.filters.to : undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(params.get("to") ?? "");
  return { ...(from ? { from } : {}), ...(to ? { before: new Date(to.getTime() + (dateOnly ? 86_400_000 : 1)) } : {}) };
}
