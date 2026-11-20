import { describe, expect, it } from "vitest";
import { validateEffectiveFrom, validateSessions } from "../src/modules/opd-scheduling";
import { currentTimetable, sessionsFromForm, summarizeTimetable } from "../src/lib/clinic-schedule";

describe("validateSessions", () => {
  it("accepts and sorts valid sessions", () => {
    const r = validateSessions([{ dayOfWeek: 3, startTime: "14:00", endTime: "16:00" }, { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }], 15);
    expect(r).toEqual({ ok: true, sessions: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }, { dayOfWeek: 3, startTime: "14:00", endTime: "16:00" }] });
  });
  it("accepts an empty timetable (the doctor stops seeing patients)", () => expect(validateSessions([], 15)).toEqual({ ok: true, sessions: [] }));
  it.each([
    [[{ dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }], "dayOfWeek"],
    [[{ dayOfWeek: 8, startTime: "09:00", endTime: "10:00" }], "dayOfWeek"],
    [[{ dayOfWeek: 1, startTime: "9:00", endTime: "10:00" }], "startTime"],
    [[{ dayOfWeek: 1, startTime: "09:00", endTime: "24:00" }], "endTime"],
    [[{ dayOfWeek: 1, startTime: "10:00", endTime: "10:00" }], "endTime"],
    [[{ dayOfWeek: 1, startTime: "10:00", endTime: "09:00" }], "endTime"],
    [[{ dayOfWeek: 1, startTime: "10:00", endTime: "10:10" }], "endTime"], // shorter than one slot
  ])("refuses %j", (input, field) => {
    const r = validateSessions(input, 15);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]!.field).toContain(field);
  });
  it("refuses overlapping sessions on one day but allows the same hours on two days", () => {
    expect(validateSessions([{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }, { dayOfWeek: 1, startTime: "11:00", endTime: "13:00" }], 15).ok).toBe(false);
    expect(validateSessions([{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }, { dayOfWeek: 2, startTime: "09:00", endTime: "12:00" }], 15).ok).toBe(true);
    expect(validateSessions([{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }, { dayOfWeek: 1, startTime: "12:00", endTime: "13:00" }], 15).ok).toBe(true); // touching is fine
  });
  it("refuses a non-list and an over-long list", () => {
    expect(validateSessions("x", 15).ok).toBe(false);
    expect(validateSessions(Array.from({ length: 29 }, () => ({ dayOfWeek: 1, startTime: "09:00", endTime: "10:00" })), 15).ok).toBe(false);
  });
});

describe("validateEffectiveFrom", () => {
  it("allows today and later, refuses the past, junk and beyond a year", () => {
    expect(validateEffectiveFrom("2026-12-01", "2026-12-01")).toEqual({ ok: true, day: "2026-12-01" });
    expect(validateEffectiveFrom("2026-11-30", "2026-12-01").ok).toBe(false);
    expect(validateEffectiveFrom("2026-02-30", "2026-12-01").ok).toBe(false);
    expect(validateEffectiveFrom(5, "2026-12-01").ok).toBe(false);
    expect(validateEffectiveFrom("2028-01-01", "2026-12-01").ok).toBe(false);
  });
});

describe("clinic form helpers", () => {
  it("reads filled pairs, skips empty ones, reports half pairs", () => {
    const f: Record<string, string> = { d1_1_start: "09:00", d1_1_end: "12:00", d1_2_start: "14:00", d3_1_start: "10:00" };
    const r = sessionsFromForm((n) => f[n] ?? "");
    expect(r.sessions).toEqual([{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }]);
    expect(Object.keys(r.errors)).toEqual(["Monday session 2", "Wednesday session 1"]);
  });
  it("summarises a timetable", () => {
    expect(summarizeTimetable([])).toBe("No clinic times");
    expect(summarizeTimetable([{ dayOfWeek: 3, startTime: "09:00:00", endTime: "12:00:00" }, { dayOfWeek: 1, startTime: "14:00:00", endTime: "16:00:00" }, { dayOfWeek: 1, startTime: "09:00:00", endTime: "12:00:00" }])).toBe("Mon 09:00-12:00, 14:00-16:00 · Wed 09:00-12:00");
  });
  it("picks the timetable in force, else the next one coming", () => {
    const r = (from: string, to: string | null, day = 1) => ({ dayOfWeek: day, startTime: "09:00:00", endTime: "10:00:00", effectiveFrom: from, effectiveTo: to });
    const old = r("2026-01-01", "2026-11-30"), cur = r("2026-12-01", null, 2), next = r("2027-01-01", null, 3);
    expect(currentTimetable([old, cur, next], "2026-12-05")).toEqual([cur]);
    expect(currentTimetable([next], "2026-12-05")).toEqual([next]);
    expect(currentTimetable([old], "2026-12-05")).toEqual([]);
  });
});
