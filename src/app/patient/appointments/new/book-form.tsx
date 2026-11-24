"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import type { Failure, PortalResult } from "@/lib/patient-portal-client";
import { addDaysInput, departmentOptions, doctorOptions, fmtDate, fmtDayChip, fmtTime, groupSlotsByDay, hospitalOptions, todayInput } from "@/lib/patient-portal-format";
import type { AppointmentView, DoctorView, SlotsView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../../_portal/shell";
import { useRemote } from "../../_portal/use-remote";
import { Empty, ErrorBox, Loading, PageHead } from "../../_portal/ui";

export const BookForm = () => <PortalShell active="appointments" title="Book an appointment"><Form /></PortalShell>;

function Form() {
  const { call } = usePortal();
  const router = useRouter();
  // The choices go in order: hospital -> department -> doctor -> date -> time. Changing one clears everything after it.
  const [hospitalPick, setHospitalPick] = useState("");
  const [departmentPick, setDepartmentPick] = useState("");
  const [doctorId, setDoctorId] = useState("");
  // The first day shown (null = the server's default, today). "Later days" moves it forward a week; "Earlier days" moves it back, never before today.
  const [from, setFrom] = useState<string | null>(null);
  const [dayPick, setDayPick] = useState("");
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  // One Idempotency-Key per attempt: kept when the outcome is unknown (network or server error) so a retry cannot book twice, dropped when the choice changes.
  const key = useRef<string | null>(null);

  const doctors = useRemote(() => call<DoctorView[]>("doctors"), "doctors");
  const all = useMemo(() => (doctors.remote.state === "done" && doctors.remote.result.kind === "ok" ? doctors.remote.result.data : []), [doctors.remote]);
  const hospitals = useMemo(() => hospitalOptions(all), [all]);
  // A single choice is selected for the patient; otherwise they pick.
  const hospitalId = hospitalPick || (hospitals.length === 1 ? hospitals[0]?.id ?? "" : "");
  const departments = useMemo(() => departmentOptions(all, hospitalId), [all, hospitalId]);
  const departmentId = departmentPick || (departments.length === 1 ? departments[0]?.id ?? "" : "");
  const team = useMemo(() => doctorOptions(all, hospitalId, departmentId), [all, hospitalId, departmentId]);
  const doctor = team.find((d) => d.id === doctorId) ?? null;
  const activeDoctorId = doctor ? doctor.id : "";

  const slots = useRemote(
    () => (activeDoctorId ? call<SlotsView>(`doctors/${encodeURIComponent(activeDoctorId)}/slots`, { query: { from: from ?? undefined } }) : Promise.resolve({ kind: "not_found" } as const)),
    `${activeDoctorId}|${from ?? ""}`,
  );
  const groups = useMemo(() => {
    const r = slots.remote;
    return r.state === "done" && r.result.kind === "ok" ? groupSlotsByDay(r.result.data.slots) : [];
  }, [slots.remote]);
  const range = slots.remote.state === "done" && slots.remote.result.kind === "ok" ? slots.remote.result.data : null;
  // The chosen date; until one is chosen (or when it left the window) the first date that has free times.
  const day = groups.find((g) => g.day === dayPick)?.day ?? groups[0]?.day ?? "";
  const times = groups.find((g) => g.day === day)?.slots ?? [];

  const reset = () => { setProblem(null); setFailure(null); key.current = null; };
  function pickHospital(id: string) { setHospitalPick(id); setDepartmentPick(""); setDoctorId(""); setFrom(null); setDayPick(""); setSlot(""); reset(); }
  function pickDepartment(id: string) { setDepartmentPick(id); setDoctorId(""); setFrom(null); setDayPick(""); setSlot(""); reset(); }
  function pickDoctor(id: string) { setDoctorId(id); setFrom(null); setDayPick(""); setSlot(""); reset(); }
  function pickDay(d: string) { setDayPick(d); setSlot(""); key.current = null; }
  function moveTo(target: string | null) { setFrom(target); setDayPick(""); setSlot(""); key.current = null; }

  async function submit(form: FormData) {
    if (busy) return;
    setProblem(null);
    setFailure(null);
    if (!hospitalId) return setProblem("Choose a hospital.");
    if (!departmentId) return setProblem("Choose a department.");
    if (!activeDoctorId) return setProblem("Choose a doctor.");
    if (!slot) return setProblem("Choose a date and a time.");
    const reason = String(form.get("reason") ?? "").trim();
    key.current ??= crypto.randomUUID();
    setBusy(true);
    let r: PortalResult<AppointmentView>;
    try {
      r = await call<AppointmentView>("appointments", { method: "POST", body: { doctorId: activeDoctorId, scheduledAt: slot, ...(reason ? { reason } : {}) }, headers: { "Idempotency-Key": key.current } });
    } catch {
      // The outcome is unknown: keep the Idempotency-Key so a retry cannot book twice, and let the person press the button again.
      setBusy(false);
      return setFailure({ kind: "error", message: "We could not reach the server. Please try again.", status: 0 });
    }
    setBusy(false);
    if (r.kind === "ok") { key.current = null; router.replace(`/patient/appointments/${encodeURIComponent(r.data.id)}`); return; }
    if (r.kind === "unauthenticated") return;
    if (r.kind !== "error") key.current = null;
    // Someone else took the time first: show the current free times again.
    if (r.kind === "conflict") { setSlot(""); slots.reload(); }
    setFailure(r);
  }

  const canEarlier = range !== null && range.from > todayInput();
  return (
    <>
      <PageHead title="Book an appointment" text="Choose a hospital, a department and a doctor, then a day and a time." />
      {doctors.remote.state === "loading" && <Loading />}
      {doctors.remote.state === "done" && doctors.remote.result.kind !== "ok" && <ErrorBox failure={doctors.remote.result} onRetry={doctors.reload} />}
      {doctors.remote.state === "done" && doctors.remote.result.kind === "ok" && all.length === 0 && (
        <Empty title="No doctors are open for booking yet" text="Doctors appear here once their hospital has opened their clinic times. Please check again later." />
      )}
      {all.length > 0 && (
        <form className="pp-form pd-panel" noValidate onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
          {problem && <p className="pt-error" role="alert">{problem}</p>}
          {failure && <ErrorBox failure={failure} />}

          <div className="pt-row">
            <label htmlFor="hospital">1. Hospital</label>
            <select id="hospital" value={hospitalId} onChange={(e) => pickHospital(e.target.value)} required>
              <option value="" disabled>Choose a hospital</option>
              {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>

          {hospitalId && (
            <div className="pt-row">
              <label htmlFor="department">2. Department</label>
              <select id="department" value={departmentId} onChange={(e) => pickDepartment(e.target.value)} required>
                <option value="" disabled>Choose a department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          )}

          {departmentId && (
            <div className="pt-row">
              <label htmlFor="doctor">3. Doctor</label>
              <select id="doctor" value={activeDoctorId} onChange={(e) => pickDoctor(e.target.value)} required>
                <option value="" disabled>Choose a doctor</option>
                {team.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
              </select>
            </div>
          )}

          {activeDoctorId && (
            <div className="pt-row" aria-live="polite">
              <span className="pd-slot-title">4. Day{range ? ` (${fmtDate(`${range.from}T00:00:00`)} to ${fmtDate(`${range.to}T00:00:00`)})` : ""}</span>
              {slots.remote.state === "loading" && <Loading label="Finding the days this doctor is available…" />}
              {slots.remote.state === "done" && slots.remote.result.kind !== "ok" && <ErrorBox failure={slots.remote.result as Failure} onRetry={slots.reload} />}
              {range && groups.length === 0 && <p className="pp-note">This doctor has no free times in these days. Try later days.</p>}
              {groups.length > 0 && (
                <div className="pd-slots" role="radiogroup" aria-label="Available days">
                  {groups.map((g) => (
                    <label key={g.day} className={`pd-slot${day === g.day ? " pd-slot-on" : ""}`}>
                      <input type="radio" name="day" value={g.day} checked={day === g.day} onChange={() => pickDay(g.day)} />
                      <span>{fmtDayChip(g.day)}</span>
                    </label>
                  ))}
                </div>
              )}
              {range && (
                <div className="pp-actions">
                  <button type="button" className="pp-btn pp-btn-ghost" disabled={!canEarlier} onClick={() => moveTo(addDaysInput(range.from, -7) < todayInput() ? null : addDaysInput(range.from, -7))}>Earlier days</button>
                  <button type="button" className="pp-btn pp-btn-ghost" onClick={() => moveTo(addDaysInput(range.to, 1))}>Later days</button>
                </div>
              )}
            </div>
          )}

          {day && times.length > 0 && (
            <div className="pt-row" aria-live="polite">
              <span className="pd-slot-title">5. Time on {fmtDayChip(day)}</span>
              <div className="pd-slots" role="radiogroup" aria-label="Available times">
                {times.map((s) => (
                  <label key={s.startsAt} className={`pd-slot${slot === s.startsAt ? " pd-slot-on" : ""}`}>
                    <input type="radio" name="slot" value={s.startsAt} checked={slot === s.startsAt} onChange={() => { setSlot(s.startsAt); key.current = null; }} />
                    <span>{fmtTime(s.startsAt)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="pt-row">
            <label htmlFor="reason">Reason for the visit (optional)</label>
            <textarea id="reason" name="reason" rows={3} maxLength={500} onChange={() => { key.current = null; }} />
          </div>
          <div className="pp-actions">
            <button type="submit" className="pp-btn" disabled={busy || !slot}>{busy ? "Booking…" : "Book appointment"}</button>
            <Link href="/patient/appointments" className="pp-btn pp-btn-ghost">Cancel</Link>
          </div>
        </form>
      )}
    </>
  );
}
