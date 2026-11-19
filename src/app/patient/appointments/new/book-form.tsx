"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Failure } from "@/lib/patient-portal-client";
import { isUuid, todayInput, toScheduledAt } from "@/lib/patient-portal-format";
import type { AppointmentView } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../../_portal/shell";
import { ErrorBox, PageHead } from "../../_portal/ui";

export const BookForm = () => <PortalShell active="appointments" title="Book an appointment"><Form /></PortalShell>;

const OTHER = "__other";

function Form() {
  const { call } = usePortal();
  const router = useRouter();
  const [doctors, setDoctors] = useState<{ id: string; name: string }[]>([]);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  // One Idempotency-Key per attempt: kept when the outcome is unknown (network or server error) so a retry cannot book twice, dropped when the form changes.
  const key = useRef<string | null>(null);

  // Doctors the patient has seen before, from their own appointments. There is no doctor search or free-slot list yet (roadmap G-1).
  useEffect(() => {
    let live = true;
    call<AppointmentView[]>("appointments", { query: { limit: 50 } }).then((r) => {
      if (!live || r.kind !== "ok") return;
      const seen = new Map<string, string>();
      for (const a of r.data) if (a.doctor) seen.set(a.doctor.id, a.doctor.fullName);
      setDoctors([...seen].map(([id, name]) => ({ id, name })));
    });
    return () => { live = false; };
  }, [call]);

  async function submit(form: FormData) {
    if (busy) return;
    setProblem(null);
    setFailure(null);
    const chosen = String(form.get("doctor") ?? "");
    const doctorId = (chosen === OTHER || doctors.length === 0 ? String(form.get("doctorId") ?? "") : chosen).trim();
    if (!isUuid(doctorId)) return setProblem("Choose a doctor, or enter the doctor ID exactly as the hospital gave it.");
    const at = toScheduledAt(String(form.get("date") ?? ""), String(form.get("time") ?? ""));
    if (!at) return setProblem("Choose a date and a time.");
    if (new Date(at).getTime() <= Date.now()) return setProblem("Choose a time in the future.");
    const reason = String(form.get("reason") ?? "").trim();
    key.current ??= crypto.randomUUID();
    setBusy(true);
    const r = await call<AppointmentView>("appointments", { method: "POST", body: { doctorId, scheduledAt: at, ...(reason ? { reason } : {}) }, headers: { "Idempotency-Key": key.current } });
    setBusy(false);
    if (r.kind === "ok") { key.current = null; router.replace(`/patient/appointments/${encodeURIComponent(r.data.id)}`); return; }
    if (r.kind === "unauthenticated") return;
    if (r.kind !== "error") key.current = null;
    setFailure(r);
  }

  const showId = doctors.length === 0 || pick === OTHER;
  return (
    <>
      <PageHead title="Book an appointment" text="Pick a doctor and a time that suits you." />
      <p className="pp-note">Searching for doctors and free time slots is not available yet. Choose a doctor you have seen before, or enter the doctor ID the hospital gave you.</p>
      <form className="pp-form pd-panel" noValidate onChange={() => { key.current = null; }} onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        {problem && <p className="pt-error" role="alert">{problem}</p>}
        {failure && <ErrorBox failure={failure} />}
        {doctors.length > 0 && (
          <div className="pt-row">
            <label htmlFor="doctor">Doctor</label>
            <select id="doctor" name="doctor" value={pick} onChange={(e) => setPick(e.target.value)} required>
              <option value="" disabled>Choose a doctor</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              <option value={OTHER}>Another doctor (enter ID)</option>
            </select>
          </div>
        )}
        {showId && (
          <div className="pt-row">
            <label htmlFor="doctorId">Doctor ID</label>
            <input id="doctorId" name="doctorId" autoComplete="off" spellCheck={false} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
          </div>
        )}
        <div className="pp-two">
          <div className="pt-row"><label htmlFor="date">Date</label><input id="date" name="date" type="date" min={todayInput()} required /></div>
          <div className="pt-row"><label htmlFor="time">Time</label><input id="time" name="time" type="time" step={60} required /></div>
        </div>
        <div className="pt-row">
          <label htmlFor="reason">Reason for the visit (optional)</label>
          <textarea id="reason" name="reason" rows={3} maxLength={500} />
        </div>
        <div className="pp-actions">
          <button type="submit" className="pp-btn" disabled={busy}>{busy ? "Booking…" : "Book appointment"}</button>
          <Link href="/patient/appointments" className="pp-btn pp-btn-ghost">Cancel</Link>
        </div>
      </form>
    </>
  );
}
