// PD-6: MedicalRecordsController (V1.2 s.10). API-08 GET /api/patient/records, API-09 GET /api/patient/records/:id.
// Thin: guard, query parsing, the M04 module for the rows, M01 and M02's public queries for the doctor and hospital names, fixed-message answer. No rule lives here.
// The patient id is the session's; a patient_id or hospital id in the request is never read. A missing id, a malformed id, another patient's id and a record that
// is not released yet give the SAME 404. Only API-09 carries a signed file link (15 minutes, a new one on every call, V1.2 s.5); the list never does.
import type { getOwnRecord, listOwnRecords, OwnRecord, OwnRecordFile } from "@/modules/patient-care";
import type { listUserNames } from "@/modules/identity-access";
import type { getPlaceNames } from "@/modules/hospital-registry";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin } from "@/lib/patient-api/http";
import { inclusiveDateRange } from "./date-range";
import { listBody, listMeta, successBody } from "./envelope";
import { parseListQuery, RESOURCE_LISTS } from "./list-query";
import { notFound, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

export interface RecordsHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: {
    listOwnRecords: typeof listOwnRecords;
    /** The signer and the clock are bound in server.ts. */
    getOwnRecord: (tx: SqlDb, patientId: string, recordId: string) => ReturnType<typeof getOwnRecord>;
    listUserNames: typeof listUserNames;
    getPlaceNames: typeof getPlaceNames;
  };
}
const METHODS = "GET";

/** What the API shows for one record. `doctor` and `hospital` are null when the name cannot be found. */
export interface RecordView {
  id: string;
  type: string;
  recordDate: string;
  contentType: string;
  createdAt: string;
  doctor: { id: string; fullName: string } | null;
  hospital: { id: string; name: string } | null;
}
export interface RecordDetailView extends RecordView {
  /** A fresh signed link. The storage key is never shown. */
  file: { url: string; expiresAt: string };
}

/** Adds the names. One query per source for the whole page, never one per row. */
async function toViews(tx: SqlDb, deps: RecordsHandlerDeps, items: readonly OwnRecord[]): Promise<RecordView[]> {
  const doctors = await deps.commands.listUserNames(tx, items.flatMap((r) => (r.authorUserId ? [r.authorUserId] : [])));
  const places = await deps.commands.getPlaceNames(tx, { hospitalIds: items.map((r) => r.hospitalId), departmentIds: [] });
  const doctorOf = new Map(doctors.map((d) => [d.userId, d.fullName]));
  const hospitalOf = new Map(places.hospitals.map((h) => [h.hospitalId, h.name]));
  return items.map((r) => {
    const doctor = r.authorUserId ? doctorOf.get(r.authorUserId) : undefined;
    const hospital = hospitalOf.get(r.hospitalId);
    return {
      id: r.recordId,
      type: r.type,
      recordDate: r.recordDate,
      contentType: r.contentType,
      createdAt: r.createdAt,
      doctor: doctor === undefined || !r.authorUserId ? null : { id: r.authorUserId, fullName: doctor },
      hospital: hospital === undefined ? null : { id: r.hospitalId, name: hospital },
    };
  });
}

export function createRecordsHandlers(deps: RecordsHandlerDeps) {
  return {
    /** API-08. Only the global (IP) limit applies. */
    list: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const parsed = parseListQuery(params, RESOURCE_LISTS.records);
      if (!parsed.ok) return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", parsed.errors);
      const q = parsed.query;
      try {
        const range = inclusiveDateRange(q, params);
        const r = await deps.db.transaction(async (tx) => {
          const page = await deps.commands.listOwnRecords(tx, g.ctx.patientId, {
            sort: { field: q.sort.field === "created_at" ? "created_at" : "record_date", direction: q.sort.direction },
            limit: q.limit,
            offset: q.offset,
            ...(typeof q.filters.type === "string" ? { type: q.filters.type } : {}),
            ...(typeof q.filters.doctor_id === "string" ? { doctorId: q.filters.doctor_id } : {}),
            ...(range.from ? { recordFrom: range.from } : {}),
            ...(range.before ? { recordBefore: range.before } : {}),
          });
          return { views: await toViews(tx, deps, page.items), total: page.total };
        });
        return portalResponse(g.ctx, METHODS, 200, listBody(r.views, listMeta(q.page, q.limit, r.total)));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** API-09. `rawId` is the path segment, untrusted. Every call signs a NEW link. */
    get: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      try {
        const view = await deps.db.transaction(async (tx): Promise<RecordDetailView | null> => {
          const found = await deps.commands.getOwnRecord(tx, g.ctx.patientId, rawId);
          if (!found) return null;
          const file: OwnRecordFile = found.file;
          return { ...(await toViews(tx, deps, [found.record]))[0]!, file: { url: file.url, expiresAt: file.expiresAt } };
        });
        if (!view) return notFound(g.ctx, METHODS);
        return portalResponse(g.ctx, METHODS, 200, successBody(view));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },
    /** Preflight: an allowed origin gets the CORS headers, no Origin gets a bare 204, any other origin gets 403. */
    options: async (req: Request): Promise<Response> => {
      const headers = baseHeaders();
      const origin = checkOrigin(req, deps.allowedOrigins);
      if (origin.kind === "denied") return new Response(null, { status: 403, headers });
      applyCors(headers, origin, `${METHODS}, OPTIONS`);
      return new Response(null, { status: 204, headers });
    },
  };
}
export type RecordsHandlers = ReturnType<typeof createRecordsHandlers>;
