// Production wiring of the Patient Dashboard API (PD-2 onward, D-62). Server-only: imported by the route files under src/app/api/patient and nowhere else.
// Built on the first request, not at import, so `next build` does not need the production environment; a failed build is retried on the next request.
import { randomUUID } from "node:crypto";
import { filterActiveDeploymentIds, getCurrentPatient, listActiveDeploymentsForUser, listDeploymentIdsForUser, listDoctorsByDeploymentIds, listUserNames, loadPatientAuthPolicy, loadPatientRequestLimits, loadSessionSecret } from "@/modules/identity-access";
import { getPatientProfile, loadPatientProtectionKeys, updatePatientContact } from "@/modules/patient-identity";
import { bookOwnAppointment, cancelOwnAppointment, getOwnAppointment, listFreeSlots, listOwnAppointments, listSchedulableDeployments, loadSlotPolicy, type NotifyFn } from "@/modules/opd-scheduling";
import { getOwnRecord, listOwnRecords, loadDevFileUrlSigner } from "@/modules/patient-care";
import { getOwnPrescription, listOwnPrescriptions } from "@/modules/pharmacy-stores";
import { getPlaceNames, listBookableDepartmentIds } from "@/modules/hospital-registry";
import { createInAppNotification, listOwnNotifications, markAllNotificationsRead, markNotificationRead } from "@/modules/integrations-outbox";
import { getRateLimiter } from "@/lib/staff-auth";
import { changePatientPassword, createArgon2Hasher, createPatientNoticeSender, createPatientOtpSender, requestPatientPhoneChange, verifyPatientPhoneChange } from "@/modules/identity-access";
import { baseHeaders, parseAllowedOrigins } from "@/lib/patient-api/http";
import { getTxRunner } from "@/shared/db";
import { getRedisClient } from "@/shared/redis-client";
import { createAtomicRedisPortalStore, createMemoryPortalStore, type PortalLimiterStore } from "./limiter";
import { portalFailure, type PortalDeps } from "./guard";
import { createProfileHandlers, type ProfileHandlers } from "./profile-handlers";
import { createNotificationsHandlers, type NotificationsHandlers } from "./notifications-handlers";
import { createTargetResolver } from "./booking-target";
import { createAppointmentsHandlers, type AppointmentsHandlers } from "./appointments-handlers";
import { createDoctorsHandlers, type DoctorsHandlers } from "./doctors-handlers";
import { createRecordsHandlers, type RecordsHandlers } from "./records-handlers";
import { createPrescriptionsHandlers, type PrescriptionsHandlers } from "./prescriptions-handlers";
import { createSummaryHandlers, type SummaryHandlers } from "./summary-handlers";

const isProduction = (): boolean => process.env.NODE_ENV === "production";

interface Portal {
  profile: ProfileHandlers;
  notifications: NotificationsHandlers;
  appointments: AppointmentsHandlers;
  doctors: DoctorsHandlers;
  records: RecordsHandlers;
  prescriptions: PrescriptionsHandlers;
  summary: SummaryHandlers;
}
const g = globalThis as unknown as { __kpPortalStore?: PortalLimiterStore; __kpPortal?: Portal };
// One store per process: shared Redis when REDIS_URL is set (all instances count together, fails closed), memory only in development and test.
const store = (): PortalLimiterStore => {
  if (!g.__kpPortalStore) {
    const redis = getRedisClient();
    g.__kpPortalStore = redis ? createAtomicRedisPortalStore(redis) : createMemoryPortalStore();
  }
  return g.__kpPortalStore;
};

function build(): Portal {
  const db = getTxRunner();
  const keys = loadPatientProtectionKeys();
  const base: PortalDeps = {
    getCurrentPatient,
    sessionDeps: { db, keys, policy: loadPatientAuthPolicy(), limits: loadPatientRequestLimits(), limiter: getRateLimiter(), sessionSecret: loadSessionSecret() },
    limiter: store(),
    allowedOrigins: parseAllowedOrigins(process.env.PATIENT_API_ALLOWED_ORIGINS, isProduction()),
  };
  // PD-5 (D-72): M06 imports no other module, so the doctor lookup and the notice writer are handed in here.
  const resolveTarget = createTargetResolver({ listActiveDeploymentsForUser, listBookableDepartmentIds });
  const notify: NotifyFn = (tx, ctx, i) => createInAppNotification(tx, ctx, i);
  // C-6 (D-79): slot length, the hospital's clock offset and "a schedule is required" come from the environment (placeholders, PROPOSED).
  const slotPolicy = loadSlotPolicy(process.env);
  // PD-6 (D-73): the file-link signer is the DEV adapter (the storage provider is undecided); production refuses to start it.
  const signer = loadDevFileUrlSigner(process.env);
  // C-5 (D-78) + C-7: real SMS when SMS_PROVIDER=http, else the DEV senders (they refuse to send in production).
  const otpSender = createPatientOtpSender();
  const noticeSender = createPatientNoticeSender();
  const phoneDeps = () => ({ db, keys, policy: loadPatientAuthPolicy(), limits: loadPatientRequestLimits(), limiter: getRateLimiter() });
  return {
    profile: createProfileHandlers({ ...base, db, keys, commands: { getPatientProfile, updatePatientContact },
      phoneChange: {
        request: (i) => requestPatientPhoneChange({ ...phoneDeps(), sender: otpSender }, i),
        verify: (i) => verifyPatientPhoneChange({ ...phoneDeps(), noticeSender, notify: async (tx, ctx, n) => { const r = await createInAppNotification(tx, ctx, n); if (!r.ok) throw new Error("in-app notice refused"); } }, i),
      },
      changePassword: (i) => changePatientPassword({ db, keys, policy: loadPatientAuthPolicy(), limits: loadPatientRequestLimits(), limiter: getRateLimiter(), hasher: createArgon2Hasher() }, i) }),
    notifications: createNotificationsHandlers({ ...base, db, commands: { listOwnNotifications, markNotificationRead, markAllNotificationsRead } }),
    appointments: createAppointmentsHandlers({ ...base, db, commands: {
        listOwnAppointments, getOwnAppointment, listDeploymentIdsForUser, listDoctorsByDeploymentIds, getPlaceNames,
        bookOwnAppointment: (i) => bookOwnAppointment({ db, resolveTarget, notify, slotPolicy }, i),
        cancelOwnAppointment: (i) => cancelOwnAppointment({ db, notify }, i),
      },
    }),
    doctors: createDoctorsHandlers({ ...base, db, slotPolicy, commands: { listSchedulableDeployments, listFreeSlots, filterActiveDeploymentIds, listBookableDepartmentIds, listDoctorsByDeploymentIds, getPlaceNames, resolveTarget } }),
    records: createRecordsHandlers({ ...base, db, commands: { listOwnRecords, getOwnRecord: (tx, patientId, recordId) => getOwnRecord(tx, { signer }, patientId, recordId), listUserNames, getPlaceNames } }),
    prescriptions: createPrescriptionsHandlers({ ...base, db, commands: { listOwnPrescriptions, getOwnPrescription, listUserNames, getPlaceNames } }),
    // PD-7: composition only; the owners' public queries are handed in here.
    summary: createSummaryHandlers({ ...base, db, commands: { listOwnAppointments, listOwnNotifications, listOwnRecords, listOwnPrescriptions, listDoctorsByDeploymentIds, getPlaceNames } }),
  };
}
// A copy built by an older version of this file (dev hot reload) lacks a part: rebuild it.
const portal = (): Portal => (g.__kpPortal && g.__kpPortal.appointments && g.__kpPortal.doctors && g.__kpPortal.records && g.__kpPortal.prescriptions && g.__kpPortal.summary ? g.__kpPortal : (g.__kpPortal = build()));

/** A configuration fault gives the same generic 500 as any other failure; the log names the setting, never a value. */
function configurationFailure(e: unknown, methods: string): Response {
  const correlationId = randomUUID();
  console.error(JSON.stringify({ correlationId, event: "patient_portal_configuration_error", message: e instanceof Error ? e.message : "unknown" }));
  return portalFailure({ headers: baseHeaders(), origin: { kind: "none" }, correlationId }, methods, "INTERNAL_ERROR");
}

/** What a route file exports. */
export const profileRoute = (name: keyof ProfileHandlers) => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET, PATCH");
  }
  return handlers.profile[name](req);
};

/** POST /api/patient/profile/password (change my password) and its preflight. */
export const profilePasswordRoute = (name: "changePassword" | "optionsPassword") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "POST");
  }
  return handlers.profile[name](req);
};

/** C-5 (D-78): POST /api/patient/profile/phone/request, POST /api/patient/profile/phone/verify and their preflight. */
export const profilePhoneRoute = (name: "phoneRequest" | "phoneVerify" | "optionsPhone") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "POST");
  }
  return handlers.profile[name](req);
};

/** PD-3: GET /notifications, PATCH /notifications/read-all, and their preflights. */
export const notificationsRoute = (name: "list" | "markAllRead" | "optionsList" | "optionsWrite") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, name === "list" || name === "optionsList" ? "GET" : "PATCH");
  }
  return handlers.notifications[name](req);
};

/** PD-3: PATCH /notifications/:id/read. The id is the path segment as received; the module decides whether it names one of the patient's notifications. */
export const notificationReadRoute = () => async (req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "PATCH");
  }
  let id = "";
  try {
    id = (await ctx.params).id;
  } catch {
    id = "";
  }
  return handlers.notifications.markRead(req, id);
};

/** PD-4/PD-5: GET and POST /appointments and the preflight of each appointments route. */
export const appointmentsRoute = (name: "list" | "book" | "options" | "optionsOne" | "optionsCancel") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, name === "book" ? "GET, POST" : name === "optionsCancel" ? "PATCH" : "GET");
  }
  return handlers.appointments[name](req);
};

/** PD-4/PD-5: GET /appointments/:id and PATCH /appointments/:id/cancel. The id is the path segment as received; the module decides whether it names one of the patient's appointments. */
export const appointmentRoute = (name: "get" | "cancel" = "get") => async (req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, name === "cancel" ? "PATCH" : "GET");
  }
  let id = "";
  try {
    id = (await ctx.params).id;
  } catch {
    id = "";
  }
  return handlers.appointments[name](req, id);
};

/** C-6: GET /doctors and its preflight. */
export const doctorsRoute = (name: "list" | "options") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  return handlers.doctors[name](req);
};

/** C-6: GET /doctors/:id/slots. The id is the path segment as received; the handler decides whether it names a bookable doctor. */
export const doctorSlotsRoute = (name: "slots" | "options" = "slots") => async (req: Request, ctx?: { params: Promise<{ id: string }> }): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  if (name === "options") return handlers.doctors.options(req);
  let id = "";
  try {
    id = ctx ? (await ctx.params).id : "";
  } catch {
    id = "";
  }
  return handlers.doctors.slots(req, id);
};

/** PD-6: GET /records and GET /prescriptions (lists) and the preflight of each. */
export const recordsRoute = (name: "list" | "options") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  return handlers.records[name](req);
};
export const prescriptionsRoute = (name: "list" | "options") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  return handlers.prescriptions[name](req);
};

/** PD-6: GET /records/:id and GET /prescriptions/:id. The id is the path segment as received; the module decides whether it names one of the patient's released rows. */
export const recordOneRoute = (resource: "records" | "prescriptions") => async (req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  let id = "";
  try {
    id = (await ctx.params).id;
  } catch {
    id = "";
  }
  return handlers[resource].get(req, id);
};

/** PD-7: GET /dashboard/summary and its preflight. */
export const summaryRoute = (name: "get" | "options") => async (req: Request): Promise<Response> => {
  let handlers: Portal;
  try {
    handlers = portal();
  } catch (e) {
    return configurationFailure(e, "GET");
  }
  return handlers.summary[name](req);
};
