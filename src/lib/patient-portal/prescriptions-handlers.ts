// PD-6: PrescriptionsController (V1.2 s.10). API-10 GET /api/patient/prescriptions, API-11 GET /api/patient/prescriptions/:id.
// Thin: guard, query parsing, the M12 module for the rows, M01 and M02's public queries for the doctor and hospital names, fixed-message answer. No rule lives here.
// The patient id is the session's. A missing id, a malformed id, another patient's id and a prescription that is not released yet give the SAME 404.
import type { getOwnPrescription, listOwnPrescriptions, OwnPrescription, PrescribedMedicine } from "@/modules/pharmacy-stores";
import type { listUserNames } from "@/modules/identity-access";
import type { getPlaceNames } from "@/modules/hospital-registry";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin } from "@/lib/patient-api/http";
import { inclusiveDateRange } from "./date-range";
import { listBody, listMeta, successBody } from "./envelope";
import { parseListQuery, RESOURCE_LISTS } from "./list-query";
import { notFound, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface PrescriptionsHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: {
    listOwnPrescriptions: typeof listOwnPrescriptions;
    getOwnPrescription: typeof getOwnPrescription;
    listUserNames: typeof listUserNames;
    getPlaceNames: typeof getPlaceNames;
  };
}
const METHODS = "GET";

/** What the API shows for one prescription. `doctor` and `hospital` are null when the name cannot be found. */
export interface PrescriptionView {
  id: string;
  status: string;
  issuedAt: string;
  createdAt: string;
  doctor: { id: string; fullName: string } | null;
  hospital: { id: string; name: string } | null;
  medicines: PrescribedMedicine[];
}

async function toViews(tx: SqlDb, deps: PrescriptionsHandlerDeps, items: readonly OwnPrescription[]): Promise<PrescriptionView[]> {
  const doctors = await deps.commands.listUserNames(tx, items.map((p) => p.prescriberUserId));
  const places = await deps.commands.getPlaceNames(tx, { hospitalIds: items.map((p) => p.hospitalId), departmentIds: [] });
  const doctorOf = new Map(doctors.map((d) => [d.userId, d.fullName]));
  const hospitalOf = new Map(places.hospitals.map((h) => [h.hospitalId, h.name]));
  return items.map((p) => {
    const doctor = doctorOf.get(p.prescriberUserId);
    const hospital = hospitalOf.get(p.hospitalId);
    return {
      id: p.prescriptionId,
      status: p.status,
      issuedAt: p.issuedAt,
      createdAt: p.createdAt,
      doctor: doctor === undefined ? null : { id: p.prescriberUserId, fullName: doctor },
      hospital: hospital === undefined ? null : { id: p.hospitalId, name: hospital },
      medicines: p.medicines,
    };
  });
}

export function createPrescriptionsHandlers(deps: PrescriptionsHandlerDeps) {
  return {
    /** API-10. Only the global (IP) limit applies. */
    list: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const parsed = parseListQuery(params, RESOURCE_LISTS.prescriptions);
      if (!parsed.ok) return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", parsed.errors);
      const q = parsed.query;
      try {
        const range = inclusiveDateRange(q, params);
        const r = await deps.db.transaction(async (tx) => {
          const page = await deps.commands.listOwnPrescriptions(tx, g.ctx.patientId, {
            sort: { field: "issued_at", direction: q.sort.direction },
            limit: q.limit,
            offset: q.offset,
            ...(typeof q.filters.doctor_id === "string" ? { doctorId: q.filters.doctor_id } : {}),
            ...(range.from ? { issuedFrom: range.from } : {}),
            ...(range.before ? { issuedBefore: range.before } : {}),
          });
          return { views: await toViews(tx, deps, page.items), total: page.total };
        });
        return portalResponse(g.ctx, METHODS, 200, listBody(r.views, listMeta(q.page, q.limit, r.total)));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-11. `rawId` is the path segment, untrusted. */
    get: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      try {
        const view = await deps.db.transaction(async (tx) => {
          const p = await deps.commands.getOwnPrescription(tx, g.ctx.patientId, rawId);
          return p ? (await toViews(tx, deps, [p]))[0]! : null;
        });
        if (!view) return notFound(g.ctx, METHODS);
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
export type PrescriptionsHandlers = ReturnType<typeof createPrescriptionsHandlers>;
