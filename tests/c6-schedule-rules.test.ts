// C-6 (D-79): the pure slot rules. No database. Dates used: 2026-12-07 is a Monday, 2026-12-08 a Tuesday, 2026-12-13 a Sunday.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SLOT_POLICY, MAX_SLOT_RANGE_DAYS, addDays, isCalendarDay, isSlotStart, isoDayOfWeek, loadSlotPolicy, localDayOf, localToUtc, parseSlotRange, slotStartsBetween,
  slotStartsForDay, type ScheduleSession, type SlotPolicy,
} from "@/modules/opd-scheduling";

const P: SlotPolicy = { slotMinutes: 15, utcOffsetMinutes: 300, requireSchedule: false };
const MON: ScheduleSession = { dayOfWeek: 1, startTime: "09:00:00", endTime: "10:00:00", effectiveFrom: "2026-01-01", effectiveTo: null };
const iso = (d: Date[]) => d.map((x) => x.toISOString());

describe("settings", () => {
  it("defaults: 15-minute slots, UTC+5, a schedule is NOT required", () => {
    expect(loadSlotPolicy({})).toEqual(DEFAULT_SLOT_POLICY);
    expect(DEFAULT_SLOT_POLICY).toEqual({ slotMinutes: 15, utcOffsetMinutes: 300, requireSchedule: false });
  });
  it("reads the three settings", () => {
    expect(loadSlotPolicy({ OPD_SLOT_MINUTES: "20", OPD_UTC_OFFSET_MINUTES: "-60", OPD_REQUIRE_SCHEDULE: "TRUE" })).toEqual({ slotMinutes: 20, utcOffsetMinutes: -60, requireSchedule: true });
    expect(loadSlotPolicy({ OPD_REQUIRE_SCHEDULE: "false" }).requireSchedule).toBe(false);
  });
  it("refuses a bad value and names the setting, not the value", () => {
    for (const env of [{ OPD_SLOT_MINUTES: "abc" }, { OPD_SLOT_MINUTES: "4" }, { OPD_SLOT_MINUTES: "121" }, { OPD_SLOT_MINUTES: "7" }, { OPD_UTC_OFFSET_MINUTES: "900" }, { OPD_REQUIRE_SCHEDULE: "yes" }]) {
      expect(() => loadSlotPolicy(env)).toThrow(/OPD_/);
    }
    let message = "";
    try {
      loadSlotPolicy({ OPD_SLOT_MINUTES: "secret-value" });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/OPD_SLOT_MINUTES/);
    expect(message).not.toContain("secret-value");
  });
});

describe("calendar helpers", () => {
  it("isCalendarDay is strict", () => {
    expect(isCalendarDay("2026-12-07")).toBe(true);
    for (const v of ["2026-02-30", "2026-13-01", "2026-1-1", "20261207", "", "2026-12-07T00:00"]) expect(isCalendarDay(v)).toBe(false);
  });
  it("day of week is ISO (Monday 1 .. Sunday 7) and addDays crosses month ends", () => {
    expect(isoDayOfWeek("2026-12-07")).toBe(1);
    expect(isoDayOfWeek("2026-12-13")).toBe(7);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("local day and local time convert with the offset", () => {
    expect(localToUtc("2026-12-07", "09:00", P).toISOString()).toBe("2026-12-07T04:00:00.000Z");
    expect(localDayOf(new Date("2026-12-06T20:00:00Z"), P)).toBe("2026-12-07"); // 01:00 on the 7th, local
    expect(localDayOf(new Date("2026-12-07T18:59:59Z"), P)).toBe("2026-12-07");
    expect(localDayOf(new Date("2026-12-07T19:00:00Z"), P)).toBe("2026-12-08");
  });
});

describe("slotStartsForDay", () => {
  it("cuts a session into slots, as UTC instants", () => {
    expect(iso(slotStartsForDay([MON], "2026-12-07", P))).toEqual(["2026-12-07T04:00:00.000Z", "2026-12-07T04:15:00.000Z", "2026-12-07T04:30:00.000Z", "2026-12-07T04:45:00.000Z"]);
  });
  it("a slot must END inside the session: 09:00-09:20 gives only 09:00", () => {
    expect(iso(slotStartsForDay([{ ...MON, endTime: "09:20:00" }], "2026-12-07", P))).toEqual(["2026-12-07T04:00:00.000Z"]);
    expect(slotStartsForDay([{ ...MON, endTime: "09:10:00" }], "2026-12-07", P)).toEqual([]);
  });
  it("only the session's weekday counts", () => {
    expect(slotStartsForDay([MON], "2026-12-08", P)).toEqual([]);
    expect(slotStartsForDay([MON], "2026-12-13", P)).toEqual([]);
  });
  it("respects effectiveFrom and effectiveTo (both ends inclusive)", () => {
    const s = { ...MON, effectiveFrom: "2026-12-07", effectiveTo: "2026-12-14" };
    expect(slotStartsForDay([s], "2026-12-07", P)).toHaveLength(4);
    expect(slotStartsForDay([s], "2026-12-14", P)).toHaveLength(4);
    expect(slotStartsForDay([s], "2026-12-21", P)).toEqual([]);
    expect(slotStartsForDay([s], "2026-11-30", P)).toEqual([]);
  });
  it("two overlapping sessions never give the same start twice, and the result is sorted", () => {
    const a = { ...MON, startTime: "09:30:00", endTime: "10:30:00" };
    const out = slotStartsForDay([a, MON], "2026-12-07", P);
    expect(out).toHaveLength(6);
    expect(out.map((d) => d.getTime())).toEqual([...out.map((d) => d.getTime())].sort((x, y) => x - y));
  });
  it("a different slot length changes the grid", () => {
    expect(slotStartsForDay([MON], "2026-12-07", { ...P, slotMinutes: 30 })).toHaveLength(2);
    expect(slotStartsForDay([MON], "2026-12-07", { ...P, slotMinutes: 60 })).toHaveLength(1);
  });
  it("a bad day gives nothing; no sessions gives nothing", () => {
    expect(slotStartsForDay([MON], "2026-02-30", P)).toEqual([]);
    expect(slotStartsForDay([], "2026-12-07", P)).toEqual([]);
  });
  it("the offset moves the whole grid", () => {
    expect(iso(slotStartsForDay([MON], "2026-12-07", { ...P, utcOffsetMinutes: 0 }))[0]).toBe("2026-12-07T09:00:00.000Z");
  });
  it("slotStartsBetween spans days in order and includes both ends", () => {
    const tue = { ...MON, dayOfWeek: 2 };
    const out = slotStartsBetween([MON, tue], "2026-12-07", "2026-12-08", P);
    expect(out).toHaveLength(8);
    expect(out[0]!.toISOString()).toBe("2026-12-07T04:00:00.000Z");
    expect(out[7]!.toISOString()).toBe("2026-12-08T04:45:00.000Z");
  });
});

describe("isSlotStart", () => {
  it("true only on a slot start", () => {
    expect(isSlotStart([MON], new Date("2026-12-07T04:15:00Z"), P)).toBe(true);
    expect(isSlotStart([MON], new Date("2026-12-07T04:10:00Z"), P)).toBe(false); // off the grid
    expect(isSlotStart([MON], new Date("2026-12-07T05:00:00Z"), P)).toBe(false); // the session's END is not a start
    expect(isSlotStart([MON], new Date("2026-12-07T04:15:30Z"), P)).toBe(false); // seconds
    expect(isSlotStart([MON], new Date("2026-12-08T04:15:00Z"), P)).toBe(false); // wrong weekday
  });
});

describe("parseSlotRange", () => {
  const NOW = new Date("2026-12-01T10:00:00Z"); // local day 2026-12-01
  it("defaults to today through today + 6", () => {
    expect(parseSlotRange(null, null, NOW, P)).toEqual({ ok: true, fromDay: "2026-12-01", toDay: "2026-12-07" });
    expect(parseSlotRange("2026-12-05", null, NOW, P)).toEqual({ ok: true, fromDay: "2026-12-05", toDay: "2026-12-11" });
  });
  it("uses the HOSPITAL's day for today, not the server's", () => {
    expect(parseSlotRange(null, null, new Date("2026-12-01T20:00:00Z"), P)).toMatchObject({ fromDay: "2026-12-02" });
  });
  it("refuses a past day, a reversed range, a malformed date and a range over 14 days", () => {
    expect(parseSlotRange("2026-11-30", null, NOW, P)).toMatchObject({ ok: false, errors: [{ field: "from" }] });
    expect(parseSlotRange("2026-12-05", "2026-12-04", NOW, P)).toMatchObject({ ok: false, errors: [{ field: "to" }] });
    expect(parseSlotRange("12/05/2026", null, NOW, P)).toMatchObject({ ok: false, errors: [{ field: "from" }] });
    expect(parseSlotRange("2026-12-05", "2026-02-30", NOW, P)).toMatchObject({ ok: false, errors: [{ field: "to" }] });
    expect(parseSlotRange("2026-12-01", "2026-12-15", NOW, P)).toMatchObject({ ok: false, errors: [{ field: "to" }] });
  });
  it(`allows exactly ${MAX_SLOT_RANGE_DAYS} days`, () => {
    expect(parseSlotRange("2026-12-01", "2026-12-14", NOW, P)).toEqual({ ok: true, fromDay: "2026-12-01", toDay: "2026-12-14" });
  });
});
