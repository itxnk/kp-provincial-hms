// PD-3: NotificationsController (V1.2 s.10). API-12 GET /api/patient/notifications, API-13 PATCH /api/patient/notifications/:id/read,
// API-14 PATCH /api/patient/notifications/read-all. Thin: guard, query parsing, ONE call to the M18 module, fixed-message answer. No rule lives here.
// The patient id is the session's; a patient_id, hospital id or body in the request is never read. The PATCH routes use the "notifications.write" limit
// (30 per minute per patient, checked in the guard after the IP limit). A missing id, a malformed id and another patient's id give the SAME 404.
import type { listOwnNotifications, markAllNotificationsRead, markNotificationRead, OwnNotification } from "@/modules/integrations-outbox";
import type { TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin } from "@/lib/patient-api/http";
import { listBody, listMeta, successBody } from "./envelope";
import { parseListQuery, RESOURCE_LISTS, type ListQuery } from "./list-query";
import { notFound, ownedOrNull, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface NotificationsHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: { listOwnNotifications: typeof listOwnNotifications; markNotificationRead: typeof markNotificationRead; markAllNotificationsRead: typeof markAllNotificationsRead };
  now?: () => Date;
}
const LIST_METHODS = "GET";
const WRITE_METHODS = "PATCH";

/** What the API shows for one notification. `title` and `body` are null until the template wording is approved (G-5). */
export const notificationView = (n: OwnNotification) => ({
  id: n.notificationId,
  templateCode: n.templateCode,
  title: n.title,
  body: n.body,
  payload: n.payload,
  isRead: n.isRead,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

/**
 * `from` is inclusive. `to` is inclusive too: a date-only `to` (2026-11-16) means the end of that UTC day, so it becomes "before the next day starts";
 * a `to` with a time means up to and including that instant. Days are UTC (D-70).
 */
export function notificationDateRange(q: ListQuery, params: URLSearchParams): { createdFrom?: Date; createdBefore?: Date } {
  const from = q.filters.from instanceof Date ? q.filters.from : undefined;
  const to = q.filters.to instanceof Date ? q.filters.to : undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(params.get("to") ?? "");
  return { ...(from ? { createdFrom: from } : {}), ...(to ? { createdBefore: new Date(to.getTime() + (dateOnly ? 86_400_000 : 1)) } : {}) };
}

export function createNotificationsHandlers(deps: NotificationsHandlerDeps) {
  const clock = deps.now ? { now: deps.now } : {};
  const preflight = (methods: string) => async (req: Request): Promise<Response> => {
    const headers = baseHeaders();
    const origin = checkOrigin(req, deps.allowedOrigins);
    if (origin.kind === "denied") return new Response(null, { status: 403, headers });
    applyCors(headers, origin, `${methods}, OPTIONS`);
    return new Response(null, { status: 204, headers });
  };
  return {
    /** API-12. Only the global (IP) limit applies. */
    list: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: LIST_METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const parsed = parseListQuery(params, RESOURCE_LISTS.notifications);
      if (!parsed.ok) return portalFailure(g.ctx, LIST_METHODS, "VALIDATION_ERROR", parsed.errors);
      const q = parsed.query;
      try {
        const sortField = q.sort.field === "is_read" ? "is_read" : "created_at";
        const r = await deps.db.transaction((tx) =>
          deps.commands.listOwnNotifications(tx, g.ctx.patientId, {
            sort: { field: sortField, direction: q.sort.direction },
            limit: q.limit,
            offset: q.offset,
            ...(typeof q.filters.is_read === "boolean" ? { isRead: q.filters.is_read } : {}),
            ...notificationDateRange(q, params),
          }),
        );
        return portalResponse(g.ctx, LIST_METHODS, 200, listBody(r.items.map(notificationView), listMeta(q.page, q.limit, r.total)));
      } catch {
        return portalFailure(g.ctx, LIST_METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-13. 30 per minute per patient. `rawId` is the path segment, untrusted. */
    markRead: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: WRITE_METHODS, route: "notifications.write" });
      if (!g.ok) return g.response;
      try {
        const r = await deps.commands.markNotificationRead({ db: deps.db, ...clock }, { patientId: g.ctx.patientId, notificationId: rawId });
        // Defence in depth: even if the module returned a row, it must belong to the session's patient, else the same 404 as a missing id.
        const owned = r.ok ? ownedOrNull(r, g.ctx.patientId) : null;
        if (!owned) return notFound(g.ctx, WRITE_METHODS);
        return portalResponse(g.ctx, WRITE_METHODS, 200, successBody(notificationView(owned.notification), "Notification marked as read"));
      } catch {
        return portalFailure(g.ctx, WRITE_METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-14. 30 per minute per patient. Idempotent: 200 with `updated: 0` when nothing was unread. */
    markAllRead: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: WRITE_METHODS, route: "notifications.write" });
      if (!g.ok) return g.response;
      try {
        const r = await deps.commands.markAllNotificationsRead({ db: deps.db, ...clock }, { patientId: g.ctx.patientId });
        if (!r.ok) return notFound(g.ctx, WRITE_METHODS);
        return portalResponse(g.ctx, WRITE_METHODS, 200, successBody({ updated: r.updated }, "Notifications marked as read"));
      } catch {
        return portalFailure(g.ctx, WRITE_METHODS, "INTERNAL_ERROR");
      }
    },
    /** Preflight: an allowed origin gets the CORS headers, no Origin gets a bare 204, any other origin gets 403. */
    optionsList: preflight(LIST_METHODS),
    optionsWrite: preflight(WRITE_METHODS),
  };
}
export type NotificationsHandlers = ReturnType<typeof createNotificationsHandlers>;
