// Patient dashboard reader: tolerant parsing, no invented values. No database, no browser.
import { describe, expect, it } from "vitest";
import { daysUntil, formatVisit, greeting, parseSummary } from "../src/lib/patient-dashboard";

describe("dashboard summary parsing", () => {
  it("reads camelCase and snake_case, and drops what is malformed", () => {
    const s = parseSummary({
      stats: { upcoming_appointments: 2, unreadNotifications: 3, records: -1, prescriptions: "4" },
      next_visit: { id: "a1", scheduled_at: "2026-12-01T05:30:00Z", status: "booked", doctor_name: "Dr A", hospital: "KTH" },
      alerts: [{ id: "n1", title: "T", created_at: "2026-11-16T10:00:00Z" }, { id: 5 }, "x"],
    });
    expect(s.stats).toEqual({ upcomingAppointments: 2, unreadNotifications: 3, records: null, prescriptions: null });
    expect(s.nextVisit).toMatchObject({ id: "a1", doctorName: "Dr A", hospitalName: "KTH", departmentName: null });
    expect(s.alerts.map((a) => a.id)).toEqual(["n1"]);
  });
  it("garbage in gives empty values, never numbers", () => {
    for (const bad of [null, undefined, 7, "x", [], { stats: 3, alerts: "no", nextVisit: { id: "a" } }]) {
      const s = parseSummary(bad);
      expect(s.stats).toEqual({ upcomingAppointments: null, unreadNotifications: null, records: null, prescriptions: null });
      expect(s.nextVisit).toBe(null);
      expect(s.alerts).toEqual([]);
    }
  });
  it("keeps at most five alerts", () => {
    const alerts = Array.from({ length: 9 }, (_, i) => ({ id: `n${i}` }));
    expect(parseSummary({ alerts }).alerts).toHaveLength(5);
  });
});

describe("dashboard helpers", () => {
  it("greeting by hour", () => {
    expect(greeting(8)).toBe("Good morning"); expect(greeting(13)).toBe("Good afternoon"); expect(greeting(20)).toBe("Good evening"); expect(greeting(2)).toBe("Good evening");
  });
  it("days until a visit", () => {
    const now = new Date(2026, 10, 17, 22, 0);
    expect(daysUntil(new Date(2026, 10, 17, 9, 0).toISOString(), now)).toBe(0);
    expect(daysUntil(new Date(2026, 10, 20, 9, 0).toISOString(), now)).toBe(3);
    expect(daysUntil(new Date(2026, 10, 16, 9, 0).toISOString(), now)).toBe(-1);
  });
  it("formats a visit and rejects a bad date", () => {
    expect(formatVisit("2026-12-01T05:30:00Z")).toContain("2026");
    expect(formatVisit("nope")).toBe("");
  });
});
