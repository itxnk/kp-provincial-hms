// Pure rules for "which booked appointments does a clinic-times change leave outside the clinic?". 2026-12-07 is a Monday; clock offset UTC+5 (09:00 local = 04:00Z).
import { describe, expect, it } from "vitest";
import { appointmentsLeftOutside, isWithinClinicTimes, outsideDigest, timetableAfterEdit } from "../src/modules/opd-scheduling";
import type { ScheduleSession, SlotPolicy } from "../src/modules/opd-scheduling";
import { describeOutside } from "../src/lib/clinic-schedule";

const POLICY: SlotPolicy = { slotMinutes: 15, utcOffsetMinutes: 300, requireSchedule: false };
const mon = (startTime: string, endTime: string, effectiveFrom = "2026-01-01", effectiveTo: string | null = null): ScheduleSession => ({ dayOfWeek: 1, startTime, endTime, effectiveFrom, effectiveTo });
const appt = (id: string, iso: string) => ({ opdAppointmentId: id, patientId: `p-${id}`, scheduledStartAt: iso });

describe("timetableAfterEdit", () => {
  it("closes open rows the day before, drops rows from the start day on, keeps history, adds the new rows", () => {
    const existing = [mon("09:00", "10:00", "2026-01-01", "2026-06-30"), mon("14:00", "17:00", "2026-07-01"), mon("08:00", "09:00", "2026-12-20")];
    const after = timetableAfterEdit(existing, "2026-12-07", [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }]);
    expect(after).toEqual([mon("09:00", "10:00", "2026-01-01", "2026-06-30"), mon("14:00", "17:00", "2026-07-01", "2026-12-06"), mon("09:00", "12:00", "2026-12-07")]);
  });
});

describe("isWithinClinicTimes", () => {
  it("follows the slots; no rows at all follows requireSchedule", () => {
    const s = [mon("14:00", "17:00")];
    expect(isWithinClinicTimes(s, new Date("2026-12-07T09:00:00Z"), POLICY)).toBe(true); // 14:00 local
    expect(isWithinClinicTimes(s, new Date("2026-12-07T04:00:00Z"), POLICY)).toBe(false);
    expect(isWithinClinicTimes([], new Date("2026-12-07T04:00:00Z"), POLICY)).toBe(true);
    expect(isWithinClinicTimes([], new Date("2026-12-07T04:00:00Z"), { ...POLICY, requireSchedule: true })).toBe(false);
  });
});

describe("appointmentsLeftOutside", () => {
  const before = [mon("14:00", "17:00")];
  const six = ["09:00", "09:15", "09:30", "09:45", "10:00", "10:15"].map((t, i) => appt(`a${i}`, `2026-12-07T${t}:00Z`)); // 14:00-15:15 local
  it("the Monday 14:00-17:00 -> 09:00-12:00 example: all six are outside", () => {
    const after = timetableAfterEdit(before, "2026-12-01", [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }]);
    expect(appointmentsLeftOutside(six, before, after, "2026-12-01", POLICY)).toHaveLength(6);
  });
  it("a time that stays offered is not counted; the last slot must still end inside", () => {
    const after = timetableAfterEdit(before, "2026-12-01", [{ dayOfWeek: 1, startTime: "14:00", endTime: "15:00" }]);
    const out = appointmentsLeftOutside(six, before, after, "2026-12-01", POLICY).map((a) => a.opdAppointmentId);
    expect(out).toEqual(["a4", "a5"]); // 15:00 and 15:15 local no longer fit
  });
  it("days before the new start day are untouched", () => {
    const after = timetableAfterEdit(before, "2026-12-08", []);
    expect(appointmentsLeftOutside(six, before, after, "2026-12-08", POLICY)).toEqual([]);
  });
  it("one that was already outside before is not counted again", () => {
    const stray = appt("x", "2026-12-07T04:00:00Z");
    const after = timetableAfterEdit(before, "2026-12-01", []);
    expect(appointmentsLeftOutside([stray], before, after, "2026-12-01", POLICY)).toEqual([]);
  });
  it("a doctor with no timetable yet: publishing one flags off-grid bookings", () => {
    const after = timetableAfterEdit([], "2026-12-01", [{ dayOfWeek: 1, startTime: "14:00", endTime: "17:00" }]);
    expect(appointmentsLeftOutside([appt("p", "2026-12-07T04:00:00Z"), appt("q", "2026-12-07T09:00:00Z")], [], after, "2026-12-01", POLICY).map((a) => a.opdAppointmentId)).toEqual(["p"]);
  });
});

describe("outsideDigest", () => {
  it("is the same for the same set in any order, and changes when the set changes", () => {
    expect(outsideDigest(["a", "b"])).toBe(outsideDigest(["b", "a"]));
    expect(outsideDigest(["a", "b"])).not.toBe(outsideDigest(["a", "b", "c"]));
    expect(outsideDigest(["a"])).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("describeOutside (what the admin sees)", () => {
  it("shows local date, time and name; caps the list and counts the rest", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ patientId: `p${i}`, scheduledStartAt: "2026-12-07T09:00:00.000Z" }));
    const w = describeOutside(many, "d", (id) => (id === "p0" ? "Synthetic One" : undefined), 300);
    expect(w).toMatchObject({ status: "needs_confirmation", count: 25, digest: "d", more: 5 });
    expect(w.shown).toHaveLength(20);
    expect(w.shown[0]).toEqual({ day: "2026-12-07", time: "14:00", patient: "Synthetic One" });
    expect(w.shown[1]!.patient).toBe("Unknown patient");
  });
});
