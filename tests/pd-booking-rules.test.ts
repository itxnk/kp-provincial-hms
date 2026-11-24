// PD-5 pure rules (V1.2 s.3, s.4; D-72): no database. Booking body, cancel body, the 24-hour window edge, deterministic ids, the notice templates.
import { describe, expect, it } from "vitest";
import { APPOINTMENT_BOOKED_TEMPLATE, APPOINTMENT_CANCELLED_TEMPLATE, cancellationWindowOpen, CANCEL_MIN_LEAD_MS, isCancellable, validateBooking, validateCancel } from "../src/modules/opd-scheduling/domain/booking-rules";
import { deterministicUuid } from "../src/modules/opd-scheduling/domain/derived-ids";
import { NOTIFICATION_TEMPLATES, renderNotification } from "../src/modules/integrations-outbox/domain/notification-templates";
import { validateInAppNotification } from "../src/modules/integrations-outbox/domain/notification-rules";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-17T10:00:00Z");
const DOC = "44444444-4444-4444-8444-444444444444";
const ok = { doctorId: DOC, scheduledAt: "2026-12-01T09:00:00Z" };
const fields = (r: ReturnType<typeof validateBooking>) => (r.ok ? [] : r.errors.map((e) => e.field));

describe("validateBooking (G-1 default body)", () => {
  it("accepts doctorId + scheduledAt, with or without reason, and returns a Date", () => {
    const r = validateBooking(ok, NOW);
    expect(r).toEqual({ ok: true, value: { doctorId: DOC, scheduledAt: new Date("2026-12-01T09:00:00Z") } });
    expect(validateBooking({ ...ok, reason: "  Fever  " }, NOW)).toEqual({ ok: true, value: { doctorId: DOC, scheduledAt: new Date("2026-12-01T09:00:00Z"), reason: "Fever" } });
    expect(validateBooking({ ...ok, reason: "   " }, NOW).ok).toBe(true);
  });
  it("accepts an offset and normalises it to the same instant", () => {
    const r = validateBooking({ ...ok, scheduledAt: "2026-12-01T14:00:00+05:00" }, NOW);
    expect(r.ok && r.value.scheduledAt.toISOString()).toBe("2026-12-01T09:00:00.000Z");
  });
  it("refuses a body field that names a patient, hospital, department or status (never ignored)", () => {
    for (const k of ["patientId", "patient_id", "hospitalId", "hospitalDepartmentId", "staffDeploymentId", "status", "doctor_id"]) {
      expect(fields(validateBooking({ ...ok, [k]: "x" }, NOW))).toEqual([k]);
    }
  });
  it("doctorId must be a uuid", () => {
    for (const v of [undefined, null, "", "abc", 5, "44444444-4444-4444-8444-44444444444"]) expect(fields(validateBooking({ ...ok, doctorId: v }, NOW))).toEqual(["doctorId"]);
  });
  it("scheduledAt: required, ISO with an offset, whole minute, strictly in the future", () => {
    for (const v of [undefined, "", 12, "2026-12-01", "2026-12-01 09:00:00", "2026-12-01T09:00:00", "tomorrow", "2026-13-01T09:00:00Z", "2026-02-30T09:00:00Z", "2027-02-29T09:00:00Z"]) expect(fields(validateBooking({ ...ok, scheduledAt: v }, NOW))).toEqual(["scheduledAt"]);
    expect(fields(validateBooking({ ...ok, scheduledAt: "2026-12-01T09:00:30Z" }, NOW))).toEqual(["scheduledAt"]);
    expect(fields(validateBooking({ ...ok, scheduledAt: "2026-12-01T09:00:00.500Z" }, NOW))).toEqual(["scheduledAt"]);
    expect(fields(validateBooking({ ...ok, scheduledAt: "2026-11-17T10:00:00Z" }, NOW))).toEqual(["scheduledAt"]); // exactly now is not the future
    expect(fields(validateBooking({ ...ok, scheduledAt: "2026-11-17T09:59:00Z" }, NOW))).toEqual(["scheduledAt"]);
    expect(validateBooking({ ...ok, scheduledAt: "2026-11-17T10:01:00Z" }, NOW).ok).toBe(true);
  });
  it("reason: text only, at most 500 characters, no control characters", () => {
    expect(fields(validateBooking({ ...ok, reason: 5 }, NOW))).toEqual(["reason"]);
    expect(fields(validateBooking({ ...ok, reason: "x".repeat(501) }, NOW))).toEqual(["reason"]);
    expect(validateBooking({ ...ok, reason: "x".repeat(500) }, NOW).ok).toBe(true);
    expect(fields(validateBooking({ ...ok, reason: "a\u0000b" }, NOW))).toEqual(["reason"]);
  });
  it("reports every problem at once", () => {
    expect(fields(validateBooking({ doctorId: "x", scheduledAt: "x", reason: 1, extra: 1 }, NOW)).sort(compareAsText)).toEqual(["doctorId", "extra", "reason", "scheduledAt"]);
  });
});

describe("validateCancel (V1.2 s.4 body)", () => {
  it("an empty body is fine; reason is optional and trimmed", () => {
    expect(validateCancel({})).toEqual({ ok: true, value: {} });
    expect(validateCancel({ reason: " Cannot come " })).toEqual({ ok: true, value: { reason: "Cannot come" } });
    expect(validateCancel({ reason: "" })).toEqual({ ok: true, value: {} });
  });
  it("any other field, a non-text reason or a long reason is a 400", () => {
    expect(validateCancel({ status: "booked" }).ok).toBe(false);
    expect(validateCancel({ reason: 1 }).ok).toBe(false);
    expect(validateCancel({ reason: "x".repeat(501) }).ok).toBe(false);
  });
});

describe("cancellation window (V1.2 s.4: start - now >= 24 hours, UTC, server time)", () => {
  const start = new Date("2026-11-18T10:00:00Z");
  it("exactly 24 hours is allowed; one millisecond less is not", () => {
    expect(CANCEL_MIN_LEAD_MS).toBe(86_400_000);
    expect(cancellationWindowOpen(start, NOW)).toBe(true);
    expect(cancellationWindowOpen(start, new Date(NOW.getTime() + 1))).toBe(false);
  });
  it("later than 24 hours is allowed; started and past appointments never are", () => {
    expect(cancellationWindowOpen(new Date("2026-12-01T09:00:00Z"), NOW)).toBe(true);
    expect(cancellationWindowOpen(new Date("2026-11-17T10:00:00Z"), NOW)).toBe(false);
    expect(cancellationWindowOpen(new Date("2026-11-17T09:00:00Z"), NOW)).toBe(false);
    expect(cancellationWindowOpen(new Date("2026-11-17T10:30:00Z"), NOW)).toBe(false);
  });
  it("only BOOKED can be cancelled (G-6)", () => {
    expect(isCancellable("BOOKED")).toBe(true);
    for (const s of ["CONFIRMED", "ARRIVED", "IN_CONSULTATION", "COMPLETED", "NO_SHOW", "CANCELLED", "RESCHEDULED"]) expect(isCancellable(s)).toBe(false);
  });
});

describe("notices and derived ids", () => {
  it("M18's catalogue knows both template codes, with the appointmentId key and provisional wording (G-5)", () => {
    for (const c of [APPOINTMENT_BOOKED_TEMPLATE, APPOINTMENT_CANCELLED_TEMPLATE]) {
      expect(NOTIFICATION_TEMPLATES[c]).toEqual({ code: c, payloadKeys: ["appointmentId"], wording: { title: expect.any(String), body: expect.any(String) } });
      const r = renderNotification(c, { appointmentId: "a1" });
      expect(r.title).toBeTruthy();
      expect(r.body).toBeTruthy();
    }
  });
  it("an appointment id is accepted as a payload value whatever its digits are (a UUID is not a phone number)", () => {
    const digitsOnly = "03123456-7890-4123-8123-456789012345"; // dash-stripped, this holds a run that looks like a phone number
    expect(validateInAppNotification({ templateCode: APPOINTMENT_BOOKED_TEMPLATE, payload: { appointmentId: digitsOnly } }).ok).toBe(true);
  });
  it("a phone-like or CNIC-like value is still refused", () => {
    expect(validateInAppNotification({ templateCode: APPOINTMENT_BOOKED_TEMPLATE, payload: { appointmentId: "03001234567" } }).ok).toBe(false);
    expect(validateInAppNotification({ templateCode: APPOINTMENT_BOOKED_TEMPLATE, payload: { appointmentId: "35202-1234567-1" } }).ok).toBe(false);
  });
  it("deterministicUuid is stable, differs per name and looks like a uuid", () => {
    const a = deterministicUuid("notice:APPOINTMENT_BOOKED:1");
    expect(a).toBe(deterministicUuid("notice:APPOINTMENT_BOOKED:1"));
    expect(a).not.toBe(deterministicUuid("notice:APPOINTMENT_BOOKED:2"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
