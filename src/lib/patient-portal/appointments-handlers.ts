// PD-4: AppointmentsController, read side (V1.2 s.10). API-05 GET /api/patient/appointments, API-06 GET /api/patient/appointments/:id.
// PD-5 adds API-06 POST (book) and API-07 PATCH .../cancel. Thin: guard, query parsing, the M06 module for the rows, M01 and M02's public
// queries for the doctor, department and hospital names, fixed-message answer. No rule lives here. The patient id is the session's; a patient_id or
// hospital id in the request is never read. A missing id, a malformed id and another patient's id give the SAME 404.
import type { bookOwnAppointment, cancelOwnAppointment, getOwnAppointment, listOwnAppointments, OwnAppointment } from "@/modules/opd-scheduling";
import { SLOT_TAKEN_MESSAGE } from "@/modules/opd-scheduling";
import type { listDeploymentIdsForUser, listDoctorsByDeploymentIds } from "@/modules/identity-access";
import type { getPlaceNames } from "@/modules/hospital-registry";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin, readJsonBody } from "@/lib/patient-api/http";
import { inclusiveDateRange } from "./date-range";
import { listBody, listMeta, successBody } from "./envelope";
import { parseListQuery, RESOURCE_LISTS } from "./list-query";
import { notFound, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface AppointmentsHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: {
    listOwnAppointments: typeof listOwnAppointments;
    getOwnAppointment: typeof getOwnAppointment;
    listDeploymentIdsForUser: typeof listDeploymentIdsForUser;
    listDoctorsByDeploymentIds: typeof listDoctorsByDeploymentIds;
    getPlaceNames: typeof getPlaceNames;
    /** PD-5. The deps they need (target resolver, notice writer) are bound in server.ts. */
    bookOwnAppointment: (input: Parameters<typeof bookOwnAppointment>[1]) => ReturnType<typeof bookOwnAppointment>;
    cancelOwnAppointment: (input: Parameters<typeof cancelOwnAppointment>[1]) => ReturnType<typeof cancelOwnAppointment>;
  };
}
const METHODS = "GET";
const COLLECTION_METHODS = "GET, POST";
const CANCEL_METHODS = "PATCH";
const IDEMPOTENCY_KEY_HEADERS = "Content-Type, Authorization, Idempotency-Key";
const CANCEL_WINDOW_MESSAGE = "Appointments can only be cancelled at least 24 hours before they start.";
const NOT_CANCELLABLE_MESSAGE = "This appointment can no longer be cancelled.";

/** What the API shows for one appointment. `doctor`, `department` and `hospital` are null when the name cannot be found (for example no doctor assigned yet). */
export interface AppointmentView {
  id: string;
  status: string;
  scheduledAt: string;
  scheduledEndAt: string | null;
  reason: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  doctor: { id: string; fullName: string } | null;
  department: { id: string; name: string } | null;
  hospital: { id: string; name: string } | null;
}

/** Adds the names. One query per source for the whole page, never one per row. */
async function toViews(tx: SqlDb, deps: AppointmentsHandlerDeps, items: readonly OwnAppointment[]): Promise<AppointmentView[]> {
  const doctors = await deps.commands.listDoctorsByDeploymentIds(tx, items.flatMap((a) => (a.staffDeploymentId ? [a.staffDeploymentId] : [])));
  const places = await deps.commands.getPlaceNames(tx, { hospitalIds: items.map((a) => a.hospitalId), departmentIds: items.map((a) => a.hospitalDepartmentId) });
  const doctorOf = new Map(doctors.map((d) => [d.staffDeploymentId, d]));
  const hospitalOf = new Map(places.hospitals.map((h) => [h.hospitalId, h.name]));
  const departmentOf = new Map(places.departments.map((d) => [d.hospitalDepartmentId, d.name]));
  return items.map((a) => {
    const d = a.staffDeploymentId ? doctorOf.get(a.staffDeploymentId) : undefined;
    const hospital = hospitalOf.get(a.hospitalId);
    const department = departmentOf.get(a.hospitalDepartmentId);
    return {
      id: a.appointmentId,
      status: a.status,
      scheduledAt: a.scheduledAt,
      scheduledEndAt: a.scheduledEndAt,
      reason: a.reason,
      cancelReason: a.cancelReason,
      cancelledAt: a.cancelledAt,
      createdAt: a.createdAt,
      doctor: d ? { id: d.userId, fullName: d.fullName } : null,
      department: department === undefined ? null : { id: a.hospitalDepartmentId, name: department },
      hospital: hospital === undefined ? null : { id: a.hospitalId, name: hospital },
    };
  });
}

export function createAppointmentsHandlers(deps: AppointmentsHandlerDeps) {
  const preflight = async (req: Request, methods: string, allowHeaders?: string): Promise<Response> => {
    const headers = baseHeaders();
    const origin = checkOrigin(req, deps.allowedOrigins);
    if (origin.kind === "denied") return new Response(null, { status: 403, headers });
    applyCors(headers, origin, `${methods}, OPTIONS`, allowHeaders);
    return new Response(null, { status: 204, headers });
  };
  return {
    /** API-05. Only the global (IP) limit applies. */
    list: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: COLLECTION_METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const parsed = parseListQuery(params, RESOURCE_LISTS.appointments);
      if (!parsed.ok) return portalFailure(g.ctx, COLLECTION_METHODS, "VALIDATION_ERROR", parsed.errors);
      const q = parsed.query;
      try {
        const sortField = q.sort.field === "created_at" ? "created_at" : q.sort.field === "status" ? "status" : "scheduled_at";
        const range = inclusiveDateRange(q, params);
        const r = await deps.db.transaction(async (tx) => {
          // doctor_id is a user id; the appointment rows hold deployment ids.
          const doctorId = q.filters.doctor_id;
          const staffDeploymentIds = typeof doctorId === "string" ? await deps.commands.listDeploymentIdsForUser(tx, doctorId) : undefined;
          const page = await deps.commands.listOwnAppointments(tx, g.ctx.patientId, {
            sort: { field: sortField, direction: q.sort.direction },
            limit: q.limit,
            offset: q.offset,
            ...(typeof q.filters.status === "string" ? { status: q.filters.status } : {}),
            ...(staffDeploymentIds ? { staffDeploymentIds } : {}),
            ...(range.from ? { startFrom: range.from } : {}),
            ...(range.before ? { startBefore: range.before } : {}),
          });
          return { views: await toViews(tx, deps, page.items), total: page.total };
        });
        return portalResponse(g.ctx, COLLECTION_METHODS, 200, listBody(r.views, listMeta(q.page, q.limit, r.total)));
      } catch {
        return portalFailure(g.ctx, COLLECTION_METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-06. `rawId` is the path segment, untrusted. */
    get: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      try {
        const view = await deps.db.transaction(async (tx) => {
          const a = await deps.commands.getOwnAppointment(tx, g.ctx.patientId, rawId);
          return a ? (await toViews(tx, deps, [a]))[0]! : null;
        });
        if (!view) return notFound(g.ctx, METHODS);
        return portalResponse(g.ctx, METHODS, 200, successBody(view));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-06 (POST). 10 per minute per patient id. The body names the doctor and the time only; the patient, hospital and department are never read from it. */
    book: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: COLLECTION_METHODS, route: "appointments.book" });
      if (!g.ok) return g.response;
      const body = await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, COLLECTION_METHODS, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      const key = req.headers.get("idempotency-key")?.trim();
      try {
        const r = await deps.commands.bookOwnAppointment({
          patientId: g.ctx.patientId,
          body: body.body,
          ...(key ? { idempotencyKey: key } : {}),
          correlationId: g.ctx.correlationId,
          ipAddress: g.ctx.ip,
          userAgent: g.ctx.userAgent,
        });
        if (!r.ok) {
          if (r.code === "VALIDATION") return portalFailure(g.ctx, COLLECTION_METHODS, "VALIDATION_ERROR", r.errors);
          if (r.code === "SLOT_TAKEN") return portalFailure(g.ctx, COLLECTION_METHODS, "CONFLICT", [], SLOT_TAKEN_MESSAGE);
          return portalFailure(g.ctx, COLLECTION_METHODS, "CONFLICT");
        }
        const view = await deps.db.transaction(async (tx) => (await toViews(tx, deps, [r.appointment]))[0]!);
        // 201 for a new booking; 200 when the same Idempotency-Key and request came again and the first answer is returned.
        return portalResponse(g.ctx, COLLECTION_METHODS, r.created ? 201 : 200, successBody(view, r.created ? "Appointment booked" : "Appointment already booked"));
      } catch {
        return portalFailure(g.ctx, COLLECTION_METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-07 (PATCH .../cancel). 10 per minute per patient id. `rawId` is the path segment, untrusted. */
    cancel: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: CANCEL_METHODS, route: "appointments.cancel" });
      if (!g.ok) return g.response;
      // The reason is optional (V1.2 s.4), so a request with no body and no Content-Type is a cancel with no reason; any body must be JSON.
      const body = (req.headers.get("content-type") ?? "") === "" ? ((await req.text()).trim() === "" ? { ok: true as const, body: {} as Record<string, unknown> } : { ok: false as const, status: 415 }) : await readJsonBody(req);
      if (!body.ok) return portalFailure(g.ctx, CANCEL_METHODS, body.status === 413 ? "PAYLOAD_TOO_LARGE" : body.status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "VALIDATION_ERROR");
      try {
        const r = await deps.commands.cancelOwnAppointment({ patientId: g.ctx.patientId, appointmentId: rawId, body: body.body, correlationId: g.ctx.correlationId, ipAddress: g.ctx.ip, userAgent: g.ctx.userAgent });
        if (!r.ok) {
          if (r.code === "VALIDATION") return portalFailure(g.ctx, CANCEL_METHODS, "VALIDATION_ERROR", r.errors);
          if (r.code === "NOT_FOUND") return notFound(g.ctx, CANCEL_METHODS);
          return portalFailure(g.ctx, CANCEL_METHODS, "CONFLICT", [], r.code === "CANCELLATION_WINDOW_CLOSED" ? CANCEL_WINDOW_MESSAGE : NOT_CANCELLABLE_MESSAGE);
        }
        const view = await deps.db.transaction(async (tx) => (await toViews(tx, deps, [r.appointment]))[0]!);
        return portalResponse(g.ctx, CANCEL_METHODS, 200, successBody(view, "Appointment cancelled"));
      } catch {
        return portalFailure(g.ctx, CANCEL_METHODS, "INTERNAL_ERROR");
      }
    },
    /** Preflight of the collection (GET, POST): an allowed origin gets the CORS headers, no Origin gets a bare 204, any other origin gets 403. */
    options: (req: Request): Promise<Response> => preflight(req, "GET, POST", IDEMPOTENCY_KEY_HEADERS),
    /** Preflight of /appointments/:id (GET). */
    optionsOne: (req: Request): Promise<Response> => preflight(req, METHODS),
    /** Preflight of /appointments/:id/cancel (PATCH). */
    optionsCancel: (req: Request): Promise<Response> => preflight(req, CANCEL_METHODS),
  };
}
export type AppointmentsHandlers = ReturnType<typeof createAppointmentsHandlers>;
