import { describe, expect, it } from "vitest";
import { departmentOptions, doctorOptions, fmtDayChip, hospitalOptions } from "../src/lib/patient-portal-format";

const doc = (id: string, name: string, h: string, d: string) => ({ id, fullName: name, hospital: { id: h, name: `H-${h}` }, department: { id: d, name: `D-${d}` } });
const all = [doc("1", "Zara", "h1", "d1"), doc("2", "Amir", "h1", "d1"), doc("3", "Bilal", "h1", "d2"), doc("4", "Cyrus", "h2", "d1")];

describe("booking cascade options", () => {
  it("lists each hospital once", () => expect(hospitalOptions(all).map((h) => h.id)).toEqual(["h1", "h2"]));
  it("lists only the departments of the chosen hospital", () => {
    expect(departmentOptions(all, "h1").map((d) => d.id)).toEqual(["d1", "d2"]);
    expect(departmentOptions(all, "h2").map((d) => d.id)).toEqual(["d1"]);
    expect(departmentOptions(all, "")).toEqual([]);
  });
  it("lists only the doctors of the chosen hospital and department, by name", () => {
    expect(doctorOptions(all, "h1", "d1").map((d) => d.fullName)).toEqual(["Amir", "Zara"]);
    expect(doctorOptions(all, "h2", "d2")).toEqual([]);
    expect(doctorOptions(all, "h1", "")).toEqual([]);
  });
  it("labels a day with its weekday", () => expect(fmtDayChip("2026-11-21")).toMatch(/Sat/));
});
