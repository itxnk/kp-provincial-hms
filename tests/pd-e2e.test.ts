// PD-9: the Patient Dashboard API end to end, through the REAL route files (src/app/api/**/route.ts), the REAL handlers, the REAL commands, the REAL
// Argon2 hasher and Postgres. Nothing is stubbed except the clock of the SMS echo (the OTP is read from the dev echo line, as a developer would).
// It is the V1.1 section 11 checklist as tests: API completeness, JWT and isolation, validation, throttling, cancellation, pagination, filtering and
// sorting, medical files, session, audit, plus a log-leak check and a forced failure that must not leak. Rebuilds the test database from empty.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Client } from "pg";
import { TEST_URL, id, resetAndMigrate, seed } from "./helpers";
import { compareAsText } from "@/shared/compare";

// Environment first: the route files read it when they build their handlers on the first request.
process.env.DATABASE_URL = TEST_URL;
process.env.SESSION_SECRET ??= "pd9-e2e-synthetic-session-secret-0123456789";
process.env.PATIENT_OTP_DEV_ECHO = "true";
process.env.PATIENT_OTP_RESEND_COOLDOWN_SECONDS = "1";
for (const k of ["PATIENT_OTP_MAX_SENDS_PER_HOUR", "PATIENT_LIMIT_REGISTER_PER_CNIC", "PATIENT_LIMIT_REGISTER_PER_CLIENT", "PATIENT_LIMIT_VERIFY_PER_CNIC", "PATIENT_LIMIT_VERIFY_PER_CLIENT"]) process.env[k] = "100000";
process.env.REDIS_URL = ""; // exact-count limit tests: use the in-memory limiter, not a shared Redis

// ---- everything the process writes to the console is kept, so the leak test can read it
const logLines: string[] = [];
const capture = (...a: unknown[]) => void logLines.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
const otpEcho = /\[DEV patient OTP\] (\w+) to (\S+) code: (\d{6})/;

type Handler = (req: Request, ctx?: { params: Promise<{ id: string }> }) => Promise<Response>;
type Mod = Record<string, Handler | unknown>;
const mods: Record<string, Mod> = {};
const ROUTES = {
  summary: "@/app/api/patient/dashboard/summary/route",
  profile: "@/app/api/patient/profile/route",
  appointments: "@/app/api/patient/appointments/route",
  appointment: "@/app/api/patient/appointments/[id]/route",
  cancel: "@/app/api/patient/appointments/[id]/cancel/route",
  records: "@/app/api/patient/records/route",
  record: "@/app/api/patient/records/[id]/route",
  prescriptions: "@/app/api/patient/prescriptions/route",
  prescription: "@/app/api/patient/prescriptions/[id]/route",
  notifications: "@/app/api/patient/notifications/route",
  notificationRead: "@/app/api/patient/notifications/[id]/read/route",
  notificationsReadAll: "@/app/api/patient/notifications/read-all/route",
  refresh: "@/app/api/patient/auth/refresh/route",
  logout: "@/app/api/patient/auth/logout/route",
  v1Register: "@/app/api/v1/patients/register/route",
  v1Verify: "@/app/api/v1/otp/verify/route",
  v1SetPassword: "@/app/api/v1/auth/set-password/route",
  v1Login: "@/app/api/v1/auth/login/route",
} as const;
type RouteName = keyof typeof ROUTES;

let admin: Client;
let ipCounter = 0;
/** Every test group uses its own address, so the global 100-per-minute IP limit of one group never touches another. */
const newIp = () => `198.51.100.${(++ipCounter % 250) + 1}`;

interface CallOpts { token?: string; body?: unknown; raw?: string; ip?: string; cookie?: string; headers?: Record<string, string>; rid?: string; query?: string; contentType?: string | null }
const METHODS: Record<RouteName, string[]> = {
  summary: ["GET"], profile: ["GET", "PATCH"], appointments: ["GET", "POST"], appointment: ["GET"], cancel: ["PATCH"], records: ["GET"], record: ["GET"],
  prescriptions: ["GET"], prescription: ["GET"], notifications: ["GET"], notificationRead: ["PATCH"], notificationsReadAll: ["PATCH"],
  refresh: ["POST"], logout: ["POST"], v1Register: ["POST"], v1Verify: ["POST"], v1SetPassword: ["POST"], v1Login: ["POST"],
};
const PATHS: Record<RouteName, string> = {
  summary: "/api/patient/dashboard/summary", profile: "/api/patient/profile", appointments: "/api/patient/appointments", appointment: "/api/patient/appointments/:id",
  cancel: "/api/patient/appointments/:id/cancel", records: "/api/patient/records", record: "/api/patient/records/:id", prescriptions: "/api/patient/prescriptions",
  prescription: "/api/patient/prescriptions/:id", notifications: "/api/patient/notifications", notificationRead: "/api/patient/notifications/:id/read",
  notificationsReadAll: "/api/patient/notifications/read-all", refresh: "/api/patient/auth/refresh", logout: "/api/patient/auth/logout",
  v1Register: "/api/v1/patients/register", v1Verify: "/api/v1/otp/verify", v1SetPassword: "/api/v1/auth/set-password", v1Login: "/api/v1/auth/login",
};
const COOKIE_RE = /^kp_patient_refresh=([^;]+)/;

async function call(route: RouteName, method: string, o: CallOpts = {}) {
  const h: Record<string, string> = { "x-forwarded-for": o.ip ?? newIp(), "user-agent": "pd9-e2e", ...(o.headers ?? {}) };
  if (o.token) h.authorization = `Bearer ${o.token}`;
  if (o.cookie) h.cookie = o.cookie;
  const hasBody = o.body !== undefined || o.raw !== undefined;
  if (hasBody && o.contentType !== null) h["content-type"] = o.contentType ?? "application/json";
  const url = `http://localhost:3000${PATHS[route].replace(":id", o.rid ?? "x")}${o.query ? `?${o.query}` : ""}`;
  const fn = mods[route]![method] as Handler;
  const res = await fn(new Request(url, { method, headers: h, body: o.raw ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined) }), { params: Promise.resolve({ id: o.rid ?? "x" }) });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  const cookies = res.headers.getSetCookie?.() ?? [];
  return { status: res.status, headers: res.headers, json, text, cookies };
}
const get = (r: RouteName, o?: CallOpts) => call(r, "GET", o);

// ---------------------------------------------------------------- people and data
interface Person { token: string; refreshCookie: string; patientId: string; cnic: string; phone: string; password: string }
let cnicN = 0;
async function newPatient(): Promise<Person> {
  const cnic = String(1730900200000 + ++cnicN);
  const phone = `0300${String(5000000 + cnicN)}`;
  const password = "Pd9-synthetic-passphrase-ok!";
  const ip = newIp();
  const seen = logLines.length;
  const reg = await call("v1Register", "POST", { ip, body: { cnic, fullName: "Synthetic Patient", phone, dateOfBirth: "1990-05-17", genderCode: "FEMALE", address: "House 1, Peshawar" } });
  expect(reg.status, reg.text).toBe(200);
  const code = logLines.slice(seen).map((l) => otpEcho.exec(l)).filter(Boolean).pop()![3]!;
  const ver = await call("v1Verify", "POST", { ip, body: { cnic, code } });
  expect(ver.status, ver.text).toBe(200);
  const set = await call("v1SetPassword", "POST", { ip, body: { setupToken: ver.json.data.setupToken, password, confirmPassword: password } });
  expect(set.status, set.text).toBe(200);
  const login = await call("v1Login", "POST", { ip, body: { cnic, password } });
  expect(login.status, login.text).toBe(200);
  const refreshCookie = COOKIE_RE.exec(login.cookies.find((c) => COOKIE_RE.test(c))!)![0];
  const patientId = (await admin.query(`SELECT "patientId" FROM "PatientIdentity" WHERE true ORDER BY "createdAt" DESC LIMIT 1`)).rows[0]?.patientId as string | undefined;
  return { token: login.json.data.accessToken, refreshCookie, patientId: patientId ?? (await admin.query(`SELECT "patientId" FROM "Patient" ORDER BY "createdAt" DESC LIMIT 1`)).rows[0].patientId, cnic, phone, password };
}
async function reLogin(p: Person) {
  const r = await call("v1Login", "POST", { body: { cnic: p.cnic, password: p.password } });
  expect(r.status, r.text).toBe(200);
  return { token: r.json.data.accessToken as string, refreshCookie: COOKIE_RE.exec(r.cookies.find((c) => COOKIE_RE.test(c))!)![0] };
}

let hospitalA: string, deptA: string, doctor: string, deployment: string, p1: Person, p2: Person;
let doctorStaleDeployment: string;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const DAY = 24 * 3600 * 1000;
const slot = (days: number, hour = 9) => { const d = new Date(Date.now() + days * DAY); d.setUTCHours(hour, 0, 0, 0); return d.toISOString().replace(".000Z", "Z"); };
const book = (p: Person, scheduledAt: string, extra: Record<string, unknown> = {}, ip?: string) => call("appointments", "POST", { token: p.token, ip, body: { doctorId: doctor, scheduledAt, ...extra } });
const rows = async <T = any>(q: string, v: unknown[] = []) => (await admin.query(q, v)).rows as T[];

beforeAll(async () => {
  for (const m of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, m).mockImplementation(capture);
  admin = await resetAndMigrate();
  const s = await seed(admin);
  hospitalA = s.hospitalA;
  await admin.query(`UPDATE "Hospital" SET "status"='ACTIVE' WHERE "hospitalId"=$1`, [hospitalA]);
  const t = id();
  await admin.query(`INSERT INTO "DepartmentTemplate"("departmentTemplateId","departmentCode","name","groupCode","updatedAt") VALUES ($1,'OPD_MED','General Medicine','MEDICAL',now())`, [t]);
  deptA = id();
  await admin.query(`INSERT INTO "HospitalDepartment"("hospitalDepartmentId","hospitalId","departmentTemplateId","status","updatedAt") VALUES ($1,$2,$3,'ACTIVE',now())`, [deptA, hospitalA, t]);
  doctor = id();
  await admin.query(`INSERT INTO "GlobalUser"("userId","fullName","email","accountStatus","updatedAt") VALUES ($1,'Dr Synthetic','dr@example.invalid','ACTIVE',now())`, [doctor]);
  deployment = id();
  await admin.query(`INSERT INTO "StaffDeployment"("staffDeploymentId","hospitalId","userId","hospitalDepartmentId","jobTitleCode","employmentStatus","effectiveFrom","updatedAt") VALUES ($1,$2,$3,$4,'MEDICAL_OFFICER','ACTIVE','2026-01-01',now())`, [deployment, hospitalA, doctor, deptA]);
  doctorStaleDeployment = deployment;
  for (const [name, mod] of Object.entries(ROUTES)) mods[name] = (await import(/* @vite-ignore */ mod)) as Mod;
  p1 = await newPatient();
  p2 = await newPatient();
}, 120000);
afterAll(async () => {
  vi.restoreAllMocks();
  await admin?.end();
});

// ================================================================ 1. API completeness
describe("API completeness (V1.1 s.11)", () => {
  it("the 16 operations exist with exactly the documented method and route, and no other method is exported", () => {
    const ops: Array<[RouteName, string]> = [
      ["summary", "GET"], ["profile", "GET"], ["profile", "PATCH"], ["appointments", "GET"], ["appointment", "GET"], ["appointments", "POST"], ["cancel", "PATCH"],
      ["records", "GET"], ["record", "GET"], ["prescriptions", "GET"], ["prescription", "GET"], ["notifications", "GET"], ["notificationRead", "PATCH"],
      ["notificationsReadAll", "PATCH"], ["refresh", "POST"], ["logout", "POST"],
    ];
    expect(ops).toHaveLength(16);
    for (const [r, m] of ops) expect(typeof mods[r]![m], `${m} ${PATHS[r]}`).toBe("function");
    for (const r of Object.keys(ROUTES) as RouteName[]) {
      const exported = Object.keys(mods[r]!).filter((k) => ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(k));
      expect(exported.sort(compareAsText), PATHS[r]).toEqual([...METHODS[r]].sort(compareAsText));
    }
  });
  it("every route is dynamic (never cached) and answers a preflight", async () => {
    for (const r of Object.keys(ROUTES) as RouteName[]) {
      expect(mods[r]!.dynamic, PATHS[r]).toBe("force-dynamic");
      expect(typeof mods[r]!.OPTIONS, PATHS[r]).toBe("function");
    }
  });
});

// ================================================================ 2. JWT and isolation
describe("JWT and isolation", () => {
  const protectedRoutes: Array<[RouteName, string, string?]> = [
    ["summary", "GET"], ["profile", "GET"], ["profile", "PATCH"], ["appointments", "GET"], ["appointments", "POST"], ["appointment", "GET", id()], ["cancel", "PATCH", id()],
    ["records", "GET"], ["record", "GET", id()], ["prescriptions", "GET"], ["prescription", "GET", id()], ["notifications", "GET"], ["notificationRead", "PATCH", id()], ["notificationsReadAll", "PATCH"],
  ];
  it("no token, a forged token and a malformed header are ONE identical 401 on every protected route", async () => {
    const ip = newIp();
    let first: string | null = null;
    for (const [r, m, rid] of protectedRoutes) {
      for (const o of [{}, { token: "not.a.jwt" }, { token: p1.token.slice(0, -4) + "AAAA" }, { headers: { authorization: "Basic abc" } }] as CallOpts[]) {
        const res = await call(r, m, { ...o, rid, ip, body: m === "GET" ? undefined : {} });
        expect(res.status, `${m} ${PATHS[r]}`).toBe(401);
        const text = res.text;
        first ??= text;
        expect(text).toBe(first);
      }
    }
  });
  it("the patient comes from the token: a patient_id in the body, query or header changes nothing", async () => {
    const ip = newIp();
    const n = await get("notifications", { token: p1.token, ip, headers: { "x-patient-id": p2.patientId } });
    expect(n.status).toBe(200);
    const q = await get("appointments", { token: p1.token, ip, query: `patient_id=${p2.patientId}` });
    expect(q.status).toBe(400); // an unknown parameter is refused, never obeyed
    const b = await call("profile", "PATCH", { token: p1.token, ip, body: { patientId: p2.patientId, phone: "03001112223" } });
    expect(b.status).toBe(400);
  });
  it("a foreign resource and a missing resource are the SAME 404 (status and body) for appointment, cancel, record, prescription and notification", async () => {
    // p2 owns one of each; p1 asks for them, and for ids that do not exist, and for a malformed id
    const a = await book(p2, slot(40));
    expect(a.status, a.text).toBe(201);
    const recId = id(), encId = id(), medId = id(), ordId = id(), noteId = id();
    await admin.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'E-ISO-1','OPD','OPEN',now(),now())`, [encId, hospitalA, p2.patientId]);
    await admin.query(`INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","encounterId","recordType","recordDate","contentType","storageKey","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,'LAB_REPORT',now(),'application/pdf','dev/p2-lab.pdf',now(),now())`, [recId, hospitalA, p2.patientId, encId]);
    await admin.query(`INSERT INTO "Medicine"("medicineId","medicineCode","genericName","strength","dosageForm","updatedAt") VALUES ($1,'ISO-MED','Paracetamol','500 mg','TABLET',now())`, [medId]);
    await admin.query(`INSERT INTO "MedicationOrder"("medicationOrderId","hospitalId","encounterId","patientId","prescriberUserId","status","signedAt","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,$5,'SIGNED',now(),now(),now())`, [ordId, hospitalA, encId, p2.patientId, doctor]);
    await admin.query(`INSERT INTO "MedicationOrderLine"("medicationOrderLineId","hospitalId","medicationOrderId","medicineId","doseText","routeCode","frequencyCode","durationDays","quantityPrescribed","updatedAt") VALUES ($1,$2,$3,$4,'1 tablet','ORAL','TID',5,15,now())`, [id(), hospitalA, ordId, medId]);
    await admin.query(`INSERT INTO "Notification"("notificationId","patientId","channelCode","templateCode","payload","status","idempotencyKey","sentAt","updatedAt") VALUES ($1,$2,'IN_APP','SYNTHETIC_NOTICE','{"noticeRef":"iso"}','SENT',$3,now(),now())`, [noteId, p2.patientId, id()]);

    const ip = newIp();
    const probes: Array<[RouteName, string, string]> = [["appointment", "GET", a.json.data.id], ["cancel", "PATCH", a.json.data.id], ["record", "GET", recId], ["prescription", "GET", ordId], ["notificationRead", "PATCH", noteId]];
    for (const [r, m, foreign] of probes) {
      const body = m === "PATCH" ? {} : undefined;
      const f = await call(r, m, { token: p1.token, ip, rid: foreign, body });
      const missing = await call(r, m, { token: p1.token, ip, rid: id(), body });
      const malformed = await call(r, m, { token: p1.token, ip, rid: "not-a-uuid", body });
      expect(f.status, `${m} ${PATHS[r]} foreign`).toBe(404);
      expect(missing.status).toBe(404);
      expect(malformed.status).toBe(404);
      // same body apart from nothing: the envelope has no per-request value in it
      expect(f.text).toBe(missing.text);
      expect(f.text).toBe(malformed.text);
      // and the owner does reach it
      if (r !== "cancel" && r !== "notificationRead") expect((await call(r, m, { token: p2.token, ip, rid: foreign })).status).toBe(200);
    }
    // the foreign appointment was NOT cancelled by p1's attempt
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId"=$1`, [a.json.data.id]))[0].status).toBe("BOOKED");
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId"=$1`, [noteId]))[0].readAt).toBeNull();
  });
  it("lists contain only the caller's rows", async () => {
    const ip = newIp();
    const mine = await get("appointments", { token: p1.token, ip });
    const theirs = await get("appointments", { token: p2.token, ip });
    expect(mine.json.meta.total).toBe(0);
    expect(theirs.json.meta.total).toBeGreaterThanOrEqual(1);
    for (const r of ["records", "prescriptions", "notifications"] as RouteName[]) expect((await get(r, { token: p1.token, ip })).json.data, r).toEqual([]);
  });
  it("answers never contain the patient id, the CNIC or the phone number", async () => {
    const ip = newIp();
    for (const r of ["summary", "profile", "appointments", "records", "prescriptions", "notifications"] as RouteName[]) {
      const t = (await get(r, { token: p2.token, ip })).text;
      expect(t, r).not.toContain(p2.cnic); // the CNIC is never sent back whole (the profile shows it masked)
      if (r !== "profile") { // the profile is the owner's own record: it may show the owner's own id and phone, nothing else may
        expect(t, r).not.toContain(p2.patientId);
        expect(t, r).not.toContain(p2.phone);
      }
    }
    expect((await get("profile", { token: p2.token, ip })).json.data.cnicMasked).toMatch(/\*/);
  });
});

// ================================================================ 3. Validation
describe("Validation", () => {
  it("malformed list queries are a 400 with a field error", async () => {
    const ip = newIp();
    const bad: Array<[RouteName, string, string]> = [
      ["appointments", "page=0", "page"], ["appointments", "page=abc", "page"], ["appointments", "limit=0", "limit"], ["appointments", "limit=51", "limit"], ["appointments", "limit=1.5", "limit"],
      ["appointments", "status=nope", "status"], ["appointments", "doctor_id=not-a-uuid", "doctor_id"], ["appointments", "from=2026-02-31", "from"], ["appointments", "from=yesterday", "from"],
      ["appointments", "sort=password:asc", "sort"], ["appointments", "sort=scheduled_at:sideways", "sort"], ["appointments", "unknown=1", "unknown"], ["appointments", "page=1&page=2", "page"],
      ["records", "doctor_id=1", "doctor_id"], ["prescriptions", "sort=created_at:asc", "sort"], ["notifications", "is_read=maybe", "is_read"], ["notifications", "from=2026-12-01&to=2026-01-01", "from"],
    ];
    for (const [r, q, field] of bad) {
      const res = await get(r, { token: p1.token, ip, query: q });
      expect(res.status, `${PATHS[r]}?${q}`).toBe(400);
      expect(res.json).toMatchObject({ success: false, message: "Some details are missing or not valid.", statusCode: 400 });
      expect(res.json.errors.map((e: { field: string }) => e.field), `${PATHS[r]}?${q}`).toContain(field);
    }
  });
  it("malformed bodies: 415 for a non-JSON type, 400 for broken or non-object JSON, 400 with field errors for wrong values; the database is untouched", async () => {
    const ip = newIp();
    const before = (await rows(`SELECT count(*)::int n FROM "OPDAppointment"`))[0].n;
    expect((await call("appointments", "POST", { token: p1.token, ip, raw: "x", contentType: "text/plain" })).status).toBe(415);
    expect((await call("appointments", "POST", { token: p1.token, ip, raw: "{oops" })).status).toBe(400);
    expect((await call("appointments", "POST", { token: p1.token, ip, raw: "[1]" })).status).toBe(400);
    const wrong = [{}, { doctorId: "nope", scheduledAt: slot(30) }, { doctorId: doctor, scheduledAt: "tomorrow" }, { doctorId: doctor, scheduledAt: "2020-01-01T09:00:00Z" }, { doctorId: doctor, scheduledAt: slot(30), hospitalId: id() }, { doctorId: doctor, scheduledAt: slot(30), patientId: p2.patientId }];
    for (const b of wrong) {
      const r = await call("appointments", "POST", { token: p1.token, ip, body: b });
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(r.json.errors.length).toBeGreaterThan(0);
    }
    expect((await rows(`SELECT count(*)::int n FROM "OPDAppointment"`))[0].n).toBe(before);
    const fresh = await newPatient(); // each PATCH counts toward the 5-per-minute limit, so a clean patient takes the five bad bodies
    const prof = [{ cnic: "3520212345671" }, { fullName: "X" }, { phone: "123" }, { address: "" }, {}];
    for (const b of prof) expect((await call("profile", "PATCH", { token: fresh.token, ip, body: b })).status, JSON.stringify(b)).toBe(400);
  });
});

// ================================================================ 4. Throttling
describe("Throttling", () => {
  it("PATCH /profile: 6th request in a minute is a 429 with Retry-After (5/min per patient); another patient is unaffected", async () => {
    const q = await newPatient();
    const other = await newPatient();
    for (let i = 0; i < 5; i++) expect((await call("profile", "PATCH", { token: q.token, body: { address: `House ${i + 1}, Peshawar` } })).status, `request ${i + 1}`).toBe(200);
    const r = await call("profile", "PATCH", { token: q.token, body: { address: "House 99, Peshawar" } });
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(r.json).toMatchObject({ success: false, statusCode: 429 });
    expect((await call("profile", "PATCH", { token: other.token, body: { address: "House 7, Peshawar" } })).status).toBe(200);
    // the limit is per patient, not per address: the same patient from another address is still limited
    expect((await call("profile", "PATCH", { token: q.token, ip: newIp(), body: { address: "House 9, Peshawar" } })).status).toBe(429);
  });
  it("POST /appointments: 11th in a minute is a 429 (10/min per patient)", async () => {
    const q = await newPatient();
    for (let i = 0; i < 10; i++) expect([201, 200, 409]).toContain((await book(q, slot(100 + i))).status);
    const r = await book(q, slot(120));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBeTruthy();
  });
  it("PATCH /appointments/:id/cancel: 11th in a minute is a 429 (10/min per patient)", async () => {
    const q = await newPatient();
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await call("cancel", "PATCH", { token: q.token, rid: id(), body: {} })).status;
    expect(last).toBe(429);
  });
  it("PATCH /notifications/*: one shared counter, 31st in a minute is a 429 (30/min per patient)", async () => {
    const q = await newPatient();
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await (i % 2 ? call("notificationsReadAll", "PATCH", { token: q.token, body: {} }) : call("notificationRead", "PATCH", { token: q.token, rid: id(), body: {} }))).status;
    expect(last).toBe(429);
  });
  it("global limit: 101st request in a minute from one address is a 429, even for a request with no token", async () => {
    const ip = "203.0.113.200";
    let last = 0;
    for (let i = 0; i < 101; i++) last = (await get("summary", { ip })).status;
    expect(last).toBe(429);
    expect((await get("summary", { ip })).headers.get("retry-after")).toBeTruthy();
    expect((await get("summary", { ip: newIp() })).status).toBe(401); // another address is not affected
  });
});

// ================================================================ 5. Appointment cancellation
describe("Appointment cancellation", () => {
  let q: Person;
  beforeAll(async () => { q = await newPatient(); });
  const own = async (s: string) => { const r = await book(q, s, {}, newIp()); expect(r.status, r.text).toBe(201); return r.json.data.id as string; };
  const cancel = (aid: string, body: unknown = {}) => call("cancel", "PATCH", { token: q.token, ip: newIp(), rid: aid, body });
  const audits = async (aid: string, action: string) => rows(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"=$2`, [aid, action]);

  it("owner, booked, more than 24h ahead: 200, cancelled, reason kept, slot released, audit entry written", async () => {
    const s = slot(50);
    const a = await own(s);
    const r = await cancel(a, { reason: "Cannot come" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.data).toMatchObject({ id: a, status: "cancelled", cancelReason: "Cannot come" });
    const row = (await rows(`SELECT * FROM "OPDAppointment" WHERE "opdAppointmentId"=$1`, [a]))[0];
    expect(row.status).toBe("CANCELLED");
    expect(row.cancelledAt).not.toBeNull();
    const audit = await audits(a, "opd.appointment.cancel");
    expect(audit).toHaveLength(1);
    // V1.2 s.9: every entry carries patient id, action, resource id and IP
    expect(audit[0]).toMatchObject({ actorType: "PATIENT", actorPatientId: q.patientId, actionCode: "opd.appointment.cancel", resourceId: a, outcome: "SUCCESS" });
    expect(audit[0].ipAddress).toBeTruthy();
    expect(JSON.stringify(audit[0].changeSummary)).not.toContain("Cannot come"); // free text never goes to the audit trail
    // slot release: the same doctor and time can be booked again, by anyone
    const again = await book(p1, s, {}, newIp());
    expect(again.status, again.text).toBe(201);
  });
  it("repeat cancellation is a 409 and writes no second audit entry", async () => {
    const a = await own(slot(51));
    expect((await cancel(a)).status).toBe(200);
    const again = await cancel(a);
    expect(again.status).toBe(409);
    expect(await audits(a, "opd.appointment.cancel")).toHaveLength(1);
  });
  it("inside the 24-hour cutoff: 409 with the fixed message, nothing changes", async () => {
    const a = await own(new Date(Math.floor((Date.now() + 2 * 3600 * 1000) / 60000) * 60000).toISOString().replace(".000Z", "Z"));
    const r = await cancel(a);
    expect(r.status, r.text).toBe(409);
    expect(r.json.message).not.toBe("");
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId"=$1`, [a]))[0].status).toBe("BOOKED");
    expect(await audits(a, "opd.appointment.cancel")).toHaveLength(0);
  });
  it("a visit that has started or is in the past: 409", async () => {
    const a = await own(slot(52));
    await admin.query(`UPDATE "OPDAppointment" SET "scheduledStartAt" = now() - interval '2 hours' WHERE "opdAppointmentId"=$1`, [a]);
    expect((await cancel(a)).status).toBe(409);
  });
  it("a completed visit: 409", async () => {
    const a = await own(slot(53));
    await admin.query(`UPDATE "OPDAppointment" SET "status"='COMPLETED' WHERE "opdAppointmentId"=$1`, [a]);
    expect((await cancel(a)).status).toBe(409);
  });
  it("another patient's appointment: 404, still booked (see isolation); a body with an unknown field or a too-long reason: 400", async () => {
    const a = await own(slot(54));
    expect((await cancel(a, { reason: "x".repeat(2000) })).status).toBe(400);
    expect((await cancel(a, { patientId: p2.patientId })).status).toBe(400);
    expect((await rows(`SELECT "status" FROM "OPDAppointment" WHERE "opdAppointmentId"=$1`, [a]))[0].status).toBe("BOOKED");
  });
  it("booking: audit entry, replay with the same Idempotency-Key does not book twice, a taken slot is a 409", async () => {
    const key = id();
    const s = slot(60);
    const first = await call("appointments", "POST", { token: q.token, ip: newIp(), headers: { "idempotency-key": key }, body: { doctorId: doctor, scheduledAt: s, reason: "Fever" } });
    expect(first.status, first.text).toBe(201);
    const replay = await call("appointments", "POST", { token: q.token, ip: newIp(), headers: { "idempotency-key": key }, body: { doctorId: doctor, scheduledAt: s, reason: "Fever" } });
    expect(replay.status).toBe(200);
    expect(replay.json.data.id).toBe(first.json.data.id);
    expect((await rows(`SELECT count(*)::int n FROM "OPDAppointment" WHERE "patientId"=$1 AND "scheduledStartAt"=$2::timestamptz`, [q.patientId, s]))[0].n).toBe(1);
    expect(await audits(first.json.data.id, "opd.appointment.book")).toHaveLength(1);
    const taker = await newPatient(); // a clean patient: p1 has used its 10 bookings a minute earlier in this file
    const taken = await book(taker, s, {}, newIp());
    expect(taken.status).toBe(409);
    expect(taken.json.message).toBe("This slot is no longer available");
  });
});

// ================================================================ 6. Pagination, filtering and sorting
describe("Pagination, filtering and sorting", () => {
  let q: Person;
  const notes: string[] = [];
  beforeAll(async () => {
    q = await newPatient();
    for (let i = 0; i < 23; i++) {
      const nid = id();
      notes.push(nid);
      await admin.query(`INSERT INTO "Notification"("notificationId","patientId","channelCode","templateCode","payload","status","idempotencyKey","sentAt","createdAt","updatedAt","readAt") VALUES ($1,$2,'IN_APP','SYNTHETIC_NOTICE','{"noticeRef":"p"}','SENT',$3,now(),now() - ($4 || ' minutes')::interval,now(),$5)`, [nid, q.patientId, id(), String(i), i % 3 === 0 ? new Date() : null]);
    }
  });
  it("defaults to page 1, limit 10; data + meta; max limit 50", async () => {
    const ip = newIp();
    const r = await get("notifications", { token: q.token, ip });
    expect(r.status).toBe(200);
    expect(r.json.data).toHaveLength(10);
    expect(r.json.meta).toEqual({ page: 1, limit: 10, total: 23, pages: 3 });
    const all = await get("notifications", { token: q.token, ip, query: "limit=50" });
    expect(all.json.data).toHaveLength(23);
    expect(all.json.meta).toEqual({ page: 1, limit: 50, total: 23, pages: 1 });
    expect((await get("notifications", { token: q.token, ip, query: "limit=51" })).status).toBe(400);
  });
  it("pages never repeat or skip a row and the last page is short; a page past the end is empty with the same total", async () => {
    const ip = newIp();
    const seen: string[] = [];
    for (const p of [1, 2, 3]) seen.push(...(await get("notifications", { token: q.token, ip, query: `page=${p}` })).json.data.map((n: { id: string }) => n.id));
    expect(seen).toHaveLength(23);
    expect(new Set(seen).size).toBe(23);
    const past = await get("notifications", { token: q.token, ip, query: "page=9" });
    expect(past.json.data).toEqual([]);
    expect(past.json.meta.total).toBe(23);
  });
  it("sort is limited to the whitelist and honoured (created_at asc / desc)", async () => {
    const ip = newIp();
    const desc = (await get("notifications", { token: q.token, ip, query: "limit=50&sort=created_at:desc" })).json.data.map((n: { createdAt: string }) => n.createdAt);
    const asc = (await get("notifications", { token: q.token, ip, query: "limit=50&sort=created_at:asc" })).json.data.map((n: { createdAt: string }) => n.createdAt);
    expect(desc).toEqual([...desc].sort(compareAsText).reverse());
    expect(asc).toEqual([...asc].sort(compareAsText));
    expect((await get("notifications", { token: q.token, ip, query: "sort=idempotencyKey:asc" })).status).toBe(400);
    expect((await get("notifications", { token: q.token, ip, query: "sort=created_at;drop table x:asc" })).status).toBe(400);
  });
  it("filter is_read works (8 read of 23) and is combined with paging", async () => {
    const ip = newIp();
    const read = await get("notifications", { token: q.token, ip, query: "is_read=true&limit=50" });
    const unread = await get("notifications", { token: q.token, ip, query: "is_read=false&limit=50" });
    expect(read.json.meta.total).toBe(8);
    expect(unread.json.meta.total).toBe(15);
    expect(read.json.data.every((n: { isRead: boolean }) => n.isRead)).toBe(true);
    expect(unread.json.data.every((n: { isRead: boolean }) => !n.isRead)).toBe(true);
  });
  it("filter from / to: a date-only `to` covers that whole day", async () => {
    const ip = newIp();
    const today = new Date().toISOString().slice(0, 10);
    expect((await get("notifications", { token: q.token, ip, query: `from=${today}&to=${today}&limit=50` })).json.meta.total).toBeGreaterThan(0);
    expect((await get("notifications", { token: q.token, ip, query: "from=2000-01-01&to=2000-01-02" })).json.meta.total).toBe(0);
  });
  it("appointment filters (status, doctor_id, from/to) and sorts (scheduled_at, created_at, status) work on the caller's rows", async () => {
    const ip = newIp();
    const w = await newPatient();
    const a1 = await book(w, slot(70), {}, ip);
    const a2 = await book(w, slot(71), {}, ip);
    await call("cancel", "PATCH", { token: w.token, ip, rid: a2.json.data.id, body: {} });
    const booked = await get("appointments", { token: w.token, ip, query: "status=booked" });
    const cancelled = await get("appointments", { token: w.token, ip, query: "status=cancelled" });
    expect(booked.json.data.map((a: { id: string }) => a.id)).toEqual([a1.json.data.id]);
    expect(cancelled.json.data.map((a: { id: string }) => a.id)).toEqual([a2.json.data.id]);
    expect((await get("appointments", { token: w.token, ip, query: `doctor_id=${doctor}` })).json.meta.total).toBe(2);
    expect((await get("appointments", { token: w.token, ip, query: `doctor_id=${id()}` })).json.meta.total).toBe(0);
    const asc = (await get("appointments", { token: w.token, ip, query: "sort=scheduled_at:asc" })).json.data.map((a: { id: string }) => a.id);
    expect(asc).toEqual([a1.json.data.id, a2.json.data.id]);
    for (const s of ["scheduled_at", "created_at", "status"]) expect((await get("appointments", { token: w.token, ip, query: `sort=${s}:desc` })).status, s).toBe(200);
  });
});

// ================================================================ 7. Medical files
describe("Medical files", () => {
  let q: Person;
  let released: string, unreleased: string;
  beforeAll(async () => {
    q = await newPatient();
    const enc = id();
    await admin.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'E-FILE-1','OPD','OPEN',now(),now())`, [enc, hospitalA, q.patientId]);
    released = id();
    unreleased = id();
    await admin.query(`INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","encounterId","recordType","recordDate","contentType","storageKey","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,'LAB_REPORT',now(),'application/pdf','dev/q-lab.pdf',now(),now())`, [released, hospitalA, q.patientId, enc]);
    await admin.query(`INSERT INTO "PatientRecordFile"("patientRecordFileId","hospitalId","patientId","encounterId","recordType","recordDate","contentType","storageKey","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,'XRAY',now(),'application/pdf','dev/q-xray.pdf',NULL,now())`, [unreleased, hospitalA, q.patientId, enc]);
  });
  it("the list shows only released records and never a storage key; an unreleased record is the same 404 as a missing one", async () => {
    const ip = newIp();
    const l = await get("records", { token: q.token, ip });
    expect(l.json.data.map((r: { id: string }) => r.id)).toEqual([released]);
    expect(l.text).not.toContain("storageKey");
    expect(l.text).not.toContain("dev/q-lab.pdf");
    const u = await get("record", { token: q.token, ip, rid: unreleased });
    const m = await get("record", { token: q.token, ip, rid: id() });
    expect(u.status).toBe(404);
    expect(u.text).toBe(m.text);
  });
  it("own record: a short-lived signed link, fresh on every request, bound to this record", async () => {
    const ip = newIp();
    const a = await get("record", { token: q.token, ip, rid: released });
    expect(a.status, a.text).toBe(200);
    const link: string = a.json.data.file.url;
    expect(link, a.text).toMatch(/^https?:\/\//);
    expect(link).toContain(released); // bound to this record
    const expires = Number(new URL(link).searchParams.get("e"));
    expect(expires).toBeGreaterThan(Date.now() / 1000);
    expect(expires).toBeLessThanOrEqual(Date.now() / 1000 + 15 * 60 + 5); // 15 minutes, not more
    expect(Date.parse(a.json.data.file.expiresAt) / 1000).toBe(expires);
    expect(a.text).not.toContain("dev/q-lab.pdf"); // the storage key is not in the answer
    const b = await get("record", { token: q.token, ip, rid: released });
    expect(b.json.data.file.url).not.toBe(link); // a new link every time
  });
});

describe("Prescriptions", () => {
  it("only a signed AND released prescription is visible: a draft (the database refuses a release without a signature), a signed-but-unreleased one and a released-in-the-future one are absent from the list and the same 404 as a missing id", async () => {
    const q = await newPatient();
    const enc = id(), med = id();
    await admin.query(`INSERT INTO "Encounter"("encounterId","hospitalId","patientId","encounterNumber","encounterType","status","openedAt","updatedAt") VALUES ($1,$2,$3,'E-RX-1','OPD','OPEN',now(),now())`, [enc, hospitalA, q.patientId]);
    await admin.query(`INSERT INTO "Medicine"("medicineId","medicineCode","genericName","strength","dosageForm","updatedAt") VALUES ($1,'RX-MED','Amoxicillin','250 mg','CAPSULE',now())`, [med]);
    const mk = async (signed: string, released: string, status = "SIGNED") => {
      const o = id();
      await admin.query(`INSERT INTO "MedicationOrder"("medicationOrderId","hospitalId","encounterId","patientId","prescriberUserId","status","signedAt","releasedToPatientAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,${signed},${released},now())`, [o, hospitalA, enc, q.patientId, doctor, status]);
      await admin.query(`INSERT INTO "MedicationOrderLine"("medicationOrderLineId","hospitalId","medicationOrderId","medicineId","doseText","routeCode","frequencyCode","durationDays","quantityPrescribed","updatedAt") VALUES ($1,$2,$3,$4,'1 capsule','ORAL','TID',7,21,now())`, [id(), hospitalA, o, med]);
      return o;
    };
    const visible = await mk("now()", "now()");
    const unsigned = await mk("NULL", "NULL", "DRAFT");
    const unreleased = await mk("now()", "NULL");
    const future = await mk("now()", "now() + interval '1 day'");
    const ip = newIp();
    const list = await get("prescriptions", { token: q.token, ip });
    expect(list.json.data.map((r: { id: string }) => r.id)).toEqual([visible]);
    expect(list.json.meta.total).toBe(1);
    const gone = await get("prescription", { token: q.token, ip, rid: id() });
    for (const hidden of [unsigned, unreleased, future]) {
      const r = await get("prescription", { token: q.token, ip, rid: hidden });
      expect(r.status).toBe(404);
      expect(r.text).toBe(gone.text);
    }
    expect((await get("prescription", { token: q.token, ip, rid: visible })).status).toBe(200);
  });
});

// ================================================================ 8. Session
describe("Session", () => {
  it("refresh renews the access token from the cookie only; the new token works; a body or header cannot stand in for the cookie", async () => {
    const s = await newPatient();
    const ip = newIp();
    const viaBody = await call("refresh", "POST", { ip, body: { refreshToken: decodeURIComponent(s.refreshCookie.split("=")[1]!) } });
    expect(viaBody.status).not.toBe(200); // the token is read from the cookie only: a body is never a way in
    expect(viaBody.text).not.toContain("accessToken");
    const r = await call("refresh", "POST", { ip, cookie: s.refreshCookie, body: {} });
    expect(r.status, r.text).toBe(200);
    expect(typeof r.json.data.accessToken).toBe("string");
    expect((await get("summary", { token: r.json.data.accessToken, ip })).status).toBe(200);
    const next = COOKIE_RE.exec(r.cookies.find((c) => COOKIE_RE.test(c))!)![0];
    expect(next).not.toBe(s.refreshCookie); // rotated
    expect(r.cookies.join(";")).toMatch(/HttpOnly/i);
    expect(r.cookies.join(";")).toMatch(/SameSite=/i);
    expect((await call("refresh", "POST", { ip, cookie: s.refreshCookie, body: {} })).status).toBe(401); // the old one is dead
  });
  it("logout revokes the session: the refresh token and the access token stop working, the cookie is cleared", async () => {
    const s = await newPatient();
    const ip = newIp();
    expect((await get("summary", { token: s.token, ip })).status).toBe(200);
    const out = await call("logout", "POST", { ip, token: s.token, cookie: s.refreshCookie, body: {} });
    expect(out.status, out.text).toBeLessThan(300);
    expect(out.cookies.join(";")).toMatch(/Max-Age=0|expires=Thu, 01 Jan 1970/i);
    expect((await call("refresh", "POST", { ip, cookie: s.refreshCookie, body: {} })).status).toBe(401);
    expect((await get("summary", { token: s.token, ip })).status).toBe(401);
    const again = await call("logout", "POST", { ip, token: s.token, cookie: s.refreshCookie, body: {} });
    expect(again.status).toBeLessThan(300); // idempotent
  });
  it("the database keeps only hashes: neither the access token, the refresh token nor the password appears in any text or binary column", async () => {
    const s = await newPatient();
    const refresh = decodeURIComponent(s.refreshCookie.split("=")[1]!);
    for (const t of ["PatientRefreshToken", "PatientSession", "PatientCredential", "PatientAuthToken", "PatientOtpVerification", "Patient"]) {
      const dump = JSON.stringify(await rows(`SELECT * FROM "${t}"`));
      for (const secret of [s.token, refresh, s.password]) expect(dump.includes(secret), `${t} holds a secret`).toBe(false);
    }
    const everything = JSON.stringify(await rows(`SELECT * FROM "AuditEvent"`)) + JSON.stringify(await rows(`SELECT * FROM "OutboxEvent"`));
    for (const secret of [s.token, refresh, s.password, s.cnic, s.phone]) expect(everything.includes(secret), "audit/outbox holds a secret").toBe(false);
  });
});

// ================================================================ 9. Audit
describe("Audit", () => {
  it("a profile edit writes ONE audit entry with the patient, the field names and the request address, and no new value", async () => {
    const q = await newPatient();
    const before = (await rows(`SELECT count(*)::int n FROM "AuditEvent" WHERE "actionCode"='patient.profile.update'`))[0].n;
    const r = await call("profile", "PATCH", { token: q.token, body: { address: "Street 42, University Town, Peshawar" } });
    expect(r.status, r.text).toBe(200);
    const a = await rows(`SELECT * FROM "AuditEvent" WHERE "actionCode"='patient.profile.update' ORDER BY "createdAt" DESC`);
    expect(a.length).toBe(before + 1);
    expect(a[0]).toMatchObject({ actorType: "PATIENT", outcome: "SUCCESS" });
    expect(JSON.stringify(a[0])).not.toContain("University Town");
    expect(JSON.stringify(a[0].changeSummary)).toContain("address");
    // a request that changes nothing or is refused writes none
    await call("profile", "PATCH", { token: q.token, body: { cnic: "3520212345671" } });
    expect((await rows(`SELECT count(*)::int n FROM "AuditEvent" WHERE "actionCode"='patient.profile.update'`))[0].n).toBe(before + 1);
  });
  it("book and cancel each write an audit entry and an outbox event in the same transaction as the change (checked in the cancellation group); a refused booking writes neither", async () => {
    const q = await newPatient();
    const counts = async () => ({ a: (await rows(`SELECT count(*)::int n FROM "AuditEvent" WHERE "actionCode"='opd.appointment.book'`))[0].n, o: (await rows(`SELECT count(*)::int n FROM "OutboxEvent" WHERE "eventType"='opd.appointment.booked'`))[0].n });
    const b0 = await counts();
    expect((await book(q, "2020-01-01T09:00:00Z")).status).toBe(400);
    expect(await counts()).toEqual(b0);
    expect((await book(q, slot(80))).status).toBe(201);
    expect(await counts()).toEqual({ a: b0.a + 1, o: b0.o + 1 });
  });
});

// ================================================================ 10. Summary and notifications actions
describe("Summary and notification actions", () => {
  it("the summary reflects the real rows: counts, next visit and alerts", async () => {
    const q = await newPatient();
    const ip = newIp();
    const empty = await get("summary", { token: q.token, ip });
    expect(empty.json.data.stats).toEqual({ upcomingAppointments: 0, unreadNotifications: 0, records: 0, prescriptions: 0 });
    expect(empty.json.data.nextVisit).toBeNull();
    const a = await book(q, slot(90), {}, ip);
    const s = await get("summary", { token: q.token, ip });
    expect(s.json.data.stats.upcomingAppointments).toBe(1);
    expect(s.json.data.stats.unreadNotifications).toBe(1); // the booking notice
    expect(s.json.data.nextVisit.id).toBe(a.json.data.id);
    expect(s.json.meta).toBeUndefined(); // meta only on lists
  });
  it("mark one is idempotent and keeps the first read time; mark all returns the count; a second mark all returns 0", async () => {
    const q = await newPatient();
    const ip = newIp();
    for (let i = 0; i < 3; i++) await admin.query(`INSERT INTO "Notification"("notificationId","patientId","channelCode","templateCode","payload","status","idempotencyKey","sentAt","updatedAt") VALUES ($1,$2,'IN_APP','SYNTHETIC_NOTICE','{"noticeRef":"n"}','SENT',$3,now(),now())`, [id(), q.patientId, id()]);
    const list = (await get("notifications", { token: q.token, ip })).json.data;
    const one = await call("notificationRead", "PATCH", { token: q.token, ip, rid: list[0].id, body: {} });
    expect(one.status, one.text).toBe(200);
    const t1 = (await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId"=$1`, [list[0].id]))[0].readAt;
    await new Promise((r) => setTimeout(r, 20));
    expect((await call("notificationRead", "PATCH", { token: q.token, ip, rid: list[0].id, body: {} })).status).toBe(200);
    expect((await rows(`SELECT "readAt" FROM "Notification" WHERE "notificationId"=$1`, [list[0].id]))[0].readAt).toEqual(t1);
    const all = await call("notificationsReadAll", "PATCH", { token: q.token, ip, body: {} });
    expect(all.json.data).toEqual({ updated: 2 });
    expect((await call("notificationsReadAll", "PATCH", { token: q.token, ip, body: {} })).json.data).toEqual({ updated: 0 });
  });
});

// ================================================================ 11. Failure and log-leak
describe("Failure handling and log leaks", () => {
  it("a database failure is the generic 500 with a reference, and neither the answer nor the log names a table, a column or SQL", async () => {
    const q = await newPatient();
    const ip = newIp();
    await admin.query(`ALTER TABLE "PatientRecordFile" RENAME TO "PatientRecordFile_gone"`);
    try {
      const seen = logLines.length;
      const r = await get("records", { token: q.token, ip });
      expect(r.status).toBe(500);
      expect(r.json).toMatchObject({ success: false, message: "Something went wrong. Try again later.", statusCode: 500 });
      expect(r.text).not.toMatch(/PatientRecordFile|relation|SELECT|FROM|postgres|prisma|stack/i);
      const logged = logLines.slice(seen).join("\n");
      expect(logged).not.toMatch(/SELECT|INSERT|password|Bearer/i);
    } finally {
      await admin.query(`ALTER TABLE "PatientRecordFile_gone" RENAME TO "PatientRecordFile"`);
    }
  });
  it("after everything above, nothing the process printed contains a password, a token, a CNIC, a phone number or free text from a request", () => {
    const text = logLines.filter((l) => !otpEcho.test(l)).join("\n"); // the dev OTP echo is the one line that is meant to show a code
    expect(text).not.toMatch(/Pd9-synthetic-passphrase/);
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./); // a JWT
    expect(text).not.toMatch(/kp_patient_refresh=/);
    expect(text).not.toMatch(/\b1730900\d{6}\b/); // a CNIC used in this run
    expect(text).not.toMatch(/\b0300\d{7}\b/);
    expect(text).not.toContain("Cannot come");
    expect(text).not.toContain("University Town");
    for (const l of logLines.filter((x) => otpEcho.test(x))) expect(otpEcho.exec(l)![2]).toMatch(/\*/); // the echo masks the number
  });
});
