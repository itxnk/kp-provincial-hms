// Reader for the patient dashboard summary (PD-7, API-01: GET /api/patient/dashboard/summary); the request itself is made by patient-portal-client.
// The summary is optional: when the route is not deployed yet (404) or fails, the dashboard shows empty states and never invented numbers. Field names are accepted in camelCase or snake_case (V1.2 uses snake_case).

export interface DashboardStats { upcomingAppointments: number | null; unreadNotifications: number | null; records: number | null; prescriptions: number | null }
export interface NextVisit { id: string; scheduledAt: string; status: string | null; doctorName: string | null; hospitalName: string | null; departmentName: string | null }
export interface DashboardAlert { id: string; title: string | null; body: string | null; createdAt: string | null }
export interface DashboardSummary { stats: DashboardStats; nextVisit: NextVisit | null; alerts: DashboardAlert[] }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const pick = (o: Obj, ...keys: string[]): unknown => { for (const k of keys) if (k in o) return o[k]; return undefined; };
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const validDate = (v: unknown): string | null => { const s = str(v); return s && !Number.isNaN(Date.parse(s)) ? s : null; };

/** Reads the `data` object of the summary response. Anything missing or malformed becomes null / an empty list, never a guess. */
export function parseSummary(data: unknown): DashboardSummary {
  const d = isObj(data) ? data : {};
  const s = isObj(d.stats) ? d.stats : {};
  const stats: DashboardStats = {
    upcomingAppointments: count(pick(s, "upcomingAppointments", "upcoming_appointments")),
    unreadNotifications: count(pick(s, "unreadNotifications", "unread_notifications")),
    records: count(pick(s, "records", "medicalRecords", "medical_records")),
    prescriptions: count(s.prescriptions),
  };
  let nextVisit: NextVisit | null = null;
  const nv = pick(d, "nextVisit", "next_visit");
  if (isObj(nv)) {
    const id = str(nv.id);
    const at = validDate(pick(nv, "scheduledAt", "scheduled_at"));
    if (id && at) {
      nextVisit = {
        id, scheduledAt: at, status: str(nv.status),
        doctorName: str(pick(nv, "doctorName", "doctor_name", "doctor")),
        hospitalName: str(pick(nv, "hospitalName", "hospital_name", "hospital")),
        departmentName: str(pick(nv, "departmentName", "department_name", "department")),
      };
    }
  }
  const alerts: DashboardAlert[] = [];
  const raw = d.alerts;
  if (Array.isArray(raw)) {
    for (const a of raw.slice(0, 5)) {
      if (!isObj(a)) continue;
      const id = str(a.id);
      if (id) alerts.push({ id, title: str(a.title), body: str(a.body), createdAt: validDate(pick(a, "createdAt", "created_at")) });
    }
  }
  return { stats, nextVisit, alerts };
}

export function greeting(hour: number): string {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Tue, 24 Nov 2026 · 10:30" in the viewer's time zone; empty string for an invalid date. */
export function formatVisit(iso: string): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const date = t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const time = t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${date} · ${time}`;
}

/** Whole days from `now` to `iso` (0 = today, negative = past). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const a = new Date(iso); const startA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const startN = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((startA - startN) / 86_400_000);
}
