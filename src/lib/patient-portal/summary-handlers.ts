// PD-7: DashboardController (V1.2 s.10). API-01 GET /api/patient/dashboard/summary. A COMPOSITION: it owns no table and no rule. It calls the owners'
// public queries (M06 appointments, M18 notifications, M04 records, M12 prescriptions) in ONE read transaction, and M01 / M02 for the names of the next
// visit's doctor, department and hospital. Proposed fields (G-8, not final until the PM answers): the four counts, `nextVisit` = earliest BOOKED
// appointment that has not started, `alerts` = the latest unread notifications. Only the global (IP) limit applies; no audit; no `meta` (V1.2: not a list).
// The patient id is the session's; nothing in the request (query string included) is read. Every count is the owner's own total, so the release gate of
// records and prescriptions (G-7) and the patient scope of every owner are applied by the owners, not repeated here.
import type { listOwnAppointments } from "@/modules/opd-scheduling";
import type { listOwnNotifications } from "@/modules/integrations-outbox";
import type { listOwnRecords } from "@/modules/patient-care";
import type { listOwnPrescriptions } from "@/modules/pharmacy-stores";
import type { listDoctorsByDeploymentIds } from "@/modules/identity-access";
import type { getPlaceNames } from "@/modules/hospital-registry";
import type { TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin } from "@/lib/patient-api/http";
import { successBody } from "./envelope";
import { portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface SummaryHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: {
    listOwnAppointments: typeof listOwnAppointments;
    listOwnNotifications: typeof listOwnNotifications;
    listOwnRecords: typeof listOwnRecords;
    listOwnPrescriptions: typeof listOwnPrescriptions;
    listDoctorsByDeploymentIds: typeof listDoctorsByDeploymentIds;
    getPlaceNames: typeof getPlaceNames;
  };
  now?: () => Date;
}
const METHODS = "GET";
/** How many unread notifications the summary lists (the count is the real total). */
export const SUMMARY_ALERT_LIMIT = 5;

export interface SummaryView {
  stats: { upcomingAppointments: number; unreadNotifications: number; records: number; prescriptions: number };
  nextVisit: { id: string; status: string; scheduledAt: string; doctorName: string | null; departmentName: string | null; hospitalName: string | null } | null;
  alerts: { id: string; title: string | null; body: string | null; createdAt: string }[];
}

export function createSummaryHandlers(deps: SummaryHandlerDeps) {
  const clock = deps.now ?? (() => new Date());
  return {
    /** API-01. */
    get: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      const pid = g.ctx.patientId;
      const c = deps.commands;
      try {
        const now = clock();
        const view = await deps.db.transaction(async (tx): Promise<SummaryView> => {
          // Upcoming = BOOKED and not yet started (the same rule as cancel: a started appointment is not "ahead"). `total` is the count, the one row is the next visit.
          const upcoming = await c.listOwnAppointments(tx, pid, { status: "booked", startFrom: now, sort: { field: "scheduled_at", direction: "asc" }, limit: 1, offset: 0 });
          const unread = await c.listOwnNotifications(tx, pid, { isRead: false, sort: { field: "created_at", direction: "desc" }, limit: SUMMARY_ALERT_LIMIT, offset: 0 });
          const records = await c.listOwnRecords(tx, pid, { sort: { field: "record_date", direction: "desc" }, limit: 1, offset: 0 });
          const prescriptions = await c.listOwnPrescriptions(tx, pid, { sort: { field: "issued_at", direction: "desc" }, limit: 1, offset: 0 });
          const next = upcoming.items[0] ?? null;
          let nextVisit: SummaryView["nextVisit"] = null;
          if (next) {
            const doctors = next.staffDeploymentId ? await c.listDoctorsByDeploymentIds(tx, [next.staffDeploymentId]) : [];
            const places = await c.getPlaceNames(tx, { hospitalIds: [next.hospitalId], departmentIds: [next.hospitalDepartmentId] });
            nextVisit = {
              id: next.appointmentId,
              status: next.status,
              scheduledAt: next.scheduledAt,
              doctorName: doctors.find((d) => d.staffDeploymentId === next.staffDeploymentId)?.fullName ?? null,
              departmentName: places.departments.find((d) => d.hospitalDepartmentId === next.hospitalDepartmentId)?.name ?? null,
              hospitalName: places.hospitals.find((h) => h.hospitalId === next.hospitalId)?.name ?? null,
            };
          }
          return {
            stats: { upcomingAppointments: upcoming.total, unreadNotifications: unread.total, records: records.total, prescriptions: prescriptions.total },
            nextVisit,
            // title and body stay null until the template wording is approved (G-5); the id and date are always real.
            alerts: unread.items.map((n) => ({ id: n.notificationId, title: n.title, body: n.body, createdAt: n.createdAt })),
          };
        });
        return portalResponse(g.ctx, METHODS, 200, successBody(view));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    options: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === "denied") return new Response(null, { status: 403, headers });
      applyCors(headers, origin, `${METHODS}, OPTIONS`);
      return new Response(null, { status: 204, headers });
    },
  };
}
export type SummaryHandlers = ReturnType<typeof createSummaryHandlers>;
