// C-6 (D-79, PROPOSED answer to G-1): DoctorsController, read side. GET /api/patient/doctors lists the doctors a patient can book and
// GET /api/patient/doctors/:id/slots lists one doctor's free slots. Thin composition: M06 says who has a schedule and which slots are free, M01 says which
// deployments are active and the doctors' names, M02 says which departments are open for booking and the place names. No rule lives here.
// Only the global (IP) limit applies. The patient id is never read: these are catalogue reads, the same for every signed-in patient.
// A doctor id that is malformed, unknown, or not bookable gives the SAME 404 (the patient cannot probe who works where).
import type { SlotPolicy, listFreeSlots, listSchedulableDeployments } from "@/modules/opd-scheduling";
import { addDays, isCalendarDay, localToUtc, parseSlotRange } from "@/modules/opd-scheduling";
import type { filterActiveDeploymentIds, listDoctorsByDeploymentIds } from "@/modules/identity-access";
import type { getPlaceNames, listBookableDepartmentIds } from "@/modules/hospital-registry";
import type { SqlDb, TxRunner } from "@/shared/sql";
import { applyCors, baseHeaders, checkOrigin } from "@/lib/patient-api/http";
import { listBody, listMeta, successBody, type FieldError } from "./envelope";
import { createTargetResolver } from "./booking-target";
import { notFound, portalFailure, portalResponse, requirePatient, type PortalDeps } from "./guard";

type Resolver = ReturnType<typeof createTargetResolver>;
export interface DoctorsHandlerDeps extends PortalDeps {
  db: TxRunner;
  commands: {
    listSchedulableDeployments: typeof listSchedulableDeployments;
    listFreeSlots: typeof listFreeSlots;
    filterActiveDeploymentIds: typeof filterActiveDeploymentIds;
    listBookableDepartmentIds: typeof listBookableDepartmentIds;
    listDoctorsByDeploymentIds: typeof listDoctorsByDeploymentIds;
    getPlaceNames: typeof getPlaceNames;
    /** The same resolver the booking command uses, so a listed slot and a booking can never disagree about where the doctor sits. */
    resolveTarget: Resolver;
  };
  slotPolicy: SlotPolicy;
  now?: () => Date;
}
const METHODS = "GET";
/** The most doctors one answer lists. */
export const DOCTOR_LIST_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DoctorView {
  /** The `doctorId` of the booking body. */
  id: string;
  fullName: string;
  hospital: { id: string; name: string };
  department: { id: string; name: string };
}
export interface SlotsView {
  doctor: { id: string; fullName: string };
  hospital: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  slotMinutes: number;
  from: string;
  to: string;
  /** Free slots in time order. Book one with `scheduledAt` = `startsAt`. */
  slots: { startsAt: string; endsAt: string }[];
}

export function createDoctorsHandlers(deps: DoctorsHandlerDeps) {
  const now = () => (deps.now ?? (() => new Date()))();
  const preflight = async (req: Request): Promise<Response> => {
    const headers = baseHeaders();
    const origin = checkOrigin(req, deps.allowedOrigins);
    if (origin.kind === "denied") return new Response(null, { status: 403, headers });
    applyCors(headers, origin, `${METHODS}, OPTIONS`);
    return new Response(null, { status: 204, headers });
  };

  return {
    /** GET /doctors?hospital_id=&department_id= (both optional uuids; any other parameter is a 400). */
    list: async (req: Request): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const errors: FieldError[] = [];
      const seen = new Set<string>();
      for (const k of params.keys()) {
        if (seen.has(k)) continue;
        seen.add(k);
        if (k !== "hospital_id" && k !== "department_id") errors.push({ field: k, message: "This parameter is not supported." });
        else if (params.getAll(k).length > 1) errors.push({ field: k, message: "Send this parameter once." });
        else if (!UUID.test(params.get(k) ?? "")) errors.push({ field: k, message: "This value is not valid." });
      }
      if (errors.length > 0) return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", errors);
      const hospitalId = params.get("hospital_id")?.toLowerCase();
      const departmentId = params.get("department_id")?.toLowerCase();
      try {
        const items = await deps.db.transaction(async (tx: SqlDb): Promise<DoctorView[]> => {
          const at = now();
          const utcDay = at.toISOString().slice(0, 10);
          const found = await deps.commands.listSchedulableDeployments(tx, utcDay); // NOT filtered yet: "two bookable deployments" must be judged on all of them
          const active = new Set(await deps.commands.filterActiveDeploymentIds(tx, found.map((d) => d.staffDeploymentId), utcDay));
          const open = new Set(await deps.commands.listBookableDepartmentIds(tx, found.map((d) => d.hospitalDepartmentId)));
          const usable = found.filter((d) => active.has(d.staffDeploymentId) && open.has(d.hospitalDepartmentId));
          if (usable.length === 0) return [];
          const doctors = await deps.commands.listDoctorsByDeploymentIds(tx, usable.map((d) => d.staffDeploymentId));
          const doctorOf = new Map(doctors.map((d) => [d.staffDeploymentId, d]));
          // A doctor with two bookable deployments cannot be booked by id (the booking would have to guess the hospital): leave such a doctor out.
          const perDoctor = new Map<string, number>();
          for (const d of usable) { const u = doctorOf.get(d.staffDeploymentId)?.userId; if (u) perDoctor.set(u, (perDoctor.get(u) ?? 0) + 1); }
          const places = await deps.commands.getPlaceNames(tx, { hospitalIds: usable.map((d) => d.hospitalId), departmentIds: usable.map((d) => d.hospitalDepartmentId) });
          const hospitalName = new Map(places.hospitals.map((h) => [h.hospitalId, h.name]));
          const departmentName = new Map(places.departments.map((d) => [d.hospitalDepartmentId, d.name]));
          const out: DoctorView[] = [];
          for (const d of usable) {
            if ((hospitalId && d.hospitalId !== hospitalId) || (departmentId && d.hospitalDepartmentId !== departmentId)) continue;
            const doc = doctorOf.get(d.staffDeploymentId);
            const hn = hospitalName.get(d.hospitalId);
            const dn = departmentName.get(d.hospitalDepartmentId);
            if (!doc || hn === undefined || dn === undefined || perDoctor.get(doc.userId) !== 1) continue;
            out.push({ id: doc.userId, fullName: doc.fullName, hospital: { id: d.hospitalId, name: hn }, department: { id: d.hospitalDepartmentId, name: dn } });
          }
          out.sort((a, b) => a.hospital.name.localeCompare(b.hospital.name) || a.department.name.localeCompare(b.department.name) || a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id));
          return out.slice(0, DOCTOR_LIST_LIMIT);
        });
        return portalResponse(g.ctx, METHODS, 200, listBody(items, listMeta(1, Math.max(1, items.length), items.length)));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },

    /** GET /doctors/:id/slots?from=YYYY-MM-DD&to=YYYY-MM-DD. `rawId` is the path segment, untrusted. Days are the hospital's local days (default: today to today + 6, at most 14). */
    slots: async (req: Request, rawId: string): Promise<Response> => {
      const g = await requirePatient(deps, req, { methods: METHODS });
      if (!g.ok) return g.response;
      const params = new URL(req.url).searchParams;
      const errors: FieldError[] = [];
      const seen = new Set<string>();
      for (const k of params.keys()) {
        if (seen.has(k)) continue;
        seen.add(k);
        if (k !== "from" && k !== "to") errors.push({ field: k, message: "This parameter is not supported." });
        else if (params.getAll(k).length > 1) errors.push({ field: k, message: "Send this parameter once." });
      }
      const at = now();
      const range = errors.length > 0 ? null : parseSlotRange(params.get("from"), params.get("to"), at, deps.slotPolicy);
      if (range && !range.ok) errors.push(...range.errors);
      if (errors.length > 0 || !range || !range.ok) return portalFailure(g.ctx, METHODS, "VALIDATION_ERROR", errors);
      if (!UUID.test(rawId)) return notFound(g.ctx, METHODS);
      const doctorId = rawId.toLowerCase();
      try {
        const view = await deps.db.transaction(async (tx: SqlDb): Promise<SlotsView | null> => {
          const slots: SlotsView["slots"] = [];
          let first: { staffDeploymentId: string; hospitalId: string; hospitalDepartmentId: string } | null = null;
          // One day at a time: the doctor's deployment (and so the hospital) is decided per day, the same way a booking decides it.
          for (let day = range.fromDay; day <= range.toDay; day = addDays(day, 1)) {
            if (!isCalendarDay(day)) break;
            const noon = localToUtc(day, "12:00", deps.slotPolicy);
            const r = await deps.commands.resolveTarget(tx, doctorId, noon);
            if (r.kind !== "ok") continue;
            first ??= r.target;
            slots.push(...(await deps.commands.listFreeSlots(tx, { staffDeploymentId: r.target.staffDeploymentId, fromDay: day, toDay: day }, at, deps.slotPolicy)));
          }
          if (!first) return null;
          const [doctor] = await deps.commands.listDoctorsByDeploymentIds(tx, [first.staffDeploymentId]);
          if (!doctor) return null;
          const places = await deps.commands.getPlaceNames(tx, { hospitalIds: [first.hospitalId], departmentIds: [first.hospitalDepartmentId] });
          const hn = places.hospitals[0]?.name;
          const dn = places.departments[0]?.name;
          slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
          return {
            doctor: { id: doctor.userId, fullName: doctor.fullName },
            hospital: hn === undefined ? null : { id: first.hospitalId, name: hn },
            department: dn === undefined ? null : { id: first.hospitalDepartmentId, name: dn },
            slotMinutes: deps.slotPolicy.slotMinutes,
            from: range.fromDay,
            to: range.toDay,
            slots,
          };
        });
        if (!view) return notFound(g.ctx, METHODS);
        return portalResponse(g.ctx, METHODS, 200, successBody(view));
      } catch {
        return portalFailure(g.ctx, METHODS, "INTERNAL_ERROR");
      }
    },

    options: (req: Request): Promise<Response> => preflight(req),
  };
}
export type DoctorsHandlers = ReturnType<typeof createDoctorsHandlers>;
