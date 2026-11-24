import { describe, expect, it } from "vitest";
import { MAX_DOCTOR_RANGE_DAYS, parseDoctorDayRange } from "../src/modules/opd-scheduling";
import { ageOn, genderLabel, groupByLocalDay, localClock } from "../src/lib/doctor-appointments";

describe("parseDoctorDayRange", () => {
  it("defaults to today and the next 6 days", () => expect(parseDoctorDayRange(null, null, "2026-12-01")).toEqual({ ok: true, fromDay: "2026-12-01", toDay: "2026-12-07" }));
  it("allows past days (a doctor looks back)", () => expect(parseDoctorDayRange("2026-11-01", "2026-11-03", "2026-12-01")).toEqual({ ok: true, fromDay: "2026-11-01", toDay: "2026-11-03" }));
  it("refuses junk dates, a reversed range and more than 14 days", () => {
    expect(parseDoctorDayRange("x", null, "2026-12-01").ok).toBe(false);
    expect(parseDoctorDayRange("2026-02-30", null, "2026-12-01").ok).toBe(false);
    expect(parseDoctorDayRange("2026-12-05", "2026-12-01", "2026-12-01").ok).toBe(false);
    expect(parseDoctorDayRange("2026-12-01", "2026-12-14", "2026-12-01").ok).toBe(true);
    expect(MAX_DOCTOR_RANGE_DAYS).toBe(14);
    expect(parseDoctorDayRange("2026-12-01", "2026-12-15", "2026-12-01").ok).toBe(false);
  });
});

describe("doctor screen helpers", () => {
  it("computes age on a day, birthday included", () => {
    expect(ageOn("2000-12-01", "2026-12-01")).toBe(26);
    expect(ageOn("2000-12-02", "2026-12-01")).toBe(25);
    expect(ageOn(null, "2026-12-01")).toBeNull();
    expect(ageOn("2030-01-01", "2026-12-01")).toBeNull();
    expect(ageOn("garbage", "2026-12-01")).toBeNull();
  });
  it("labels gender and handles unknown codes", () => {
    expect(genderLabel("FEMALE")).toBe("Female");
    expect(genderLabel(null)).toBe("—");
    expect(genderLabel("???")).toBe("—");
  });
  it("shows the hospital's clock and groups by its local day", () => {
    expect(localClock("2026-12-07T04:00:00.000Z", 300)).toBe("09:00");
    const rows = [{ scheduledStartAt: "2026-12-07T20:00:00.000Z" }, { scheduledStartAt: "2026-12-07T04:00:00.000Z" }, { scheduledStartAt: "2026-12-07T04:15:00.000Z" }];
    // 20:00Z is 01:00 local on the 8th
    expect(groupByLocalDay(rows, 300).map((g) => [g.day, g.rows.length])).toEqual([["2026-12-07", 2], ["2026-12-08", 1]]);
  });
});
