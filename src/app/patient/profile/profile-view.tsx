"use client";
import { useState } from "react";
import type { Failure } from "@/lib/patient-portal-client";
import { fmtDate } from "@/lib/patient-portal-format";
import type { ProfileView as Profile } from "@/lib/patient-portal-types";
import { PortalShell, usePortal } from "../_portal/shell";
import { useRemote } from "../_portal/use-remote";
import { ErrorBox, Loading, PageHead } from "../_portal/ui";
import { PasswordInput } from "../_ui";

export const ProfileView = () => <PortalShell active="profile" title="My profile"><Inner /></PortalShell>;

function Inner() {
  const { call } = usePortal();
  const { remote, reload, setData } = useRemote(() => call<Profile>("profile"), "profile");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function save(form: FormData, current: Profile) {
    if (busy) return;
    setSaved(false);
    setFailure(null);
    setNote(null);
    // Only what changed is sent. The CNIC, name and date of birth cannot be changed here.
    const phone = String(form.get("phone") ?? "").trim();
    const address = String(form.get("address") ?? "").trim();
    const body: Record<string, string> = {};
    if (phone !== (current.phone ?? "")) body.phone = phone;
    if (address !== (current.address ?? "")) body.address = address;
    if (Object.keys(body).length === 0) return setNote("Nothing to save: you have not changed anything.");
    setBusy(true);
    const r = await call<Profile>("profile", { method: "PATCH", body });
    setBusy(false);
    if (r.kind === "ok") { setData(r.data); setSaved(true); } else if (r.kind !== "unauthenticated") setFailure(r);
  }

  if (remote.state === "loading") return <Loading />;
  if (remote.result.kind !== "ok") return <ErrorBox failure={remote.result} onRetry={reload} />;
  const p = remote.result.data;
  const fieldError = (f: string) => (failure?.kind === "invalid" ? failure.errors.find((e) => e.field === f)?.message : undefined);
  return (
    <>
      <PageHead title="Your details" text="Keep your phone number and address up to date so the hospital can reach you." />
      <section className="pd-panel">
        <dl className="pp-facts">
          <div><dt>Full name</dt><dd>{p.fullName}</dd></div>
          <div><dt>CNIC</dt><dd>{p.cnicMasked}</dd></div>
          <div><dt>Date of birth</dt><dd>{p.dateOfBirth ? fmtDate(p.dateOfBirth) : "—"}</dd></div>
        </dl>
        <p className="pp-note">Your name, CNIC and date of birth cannot be changed here. Please contact the hospital registration desk to correct them.</p>
      </section>
      <section className="pd-panel">
        <div className="pd-panel-head"><h3>Contact details</h3></div>
        {saved && <p className="pt-ok" role="status">Your details were updated.</p>}
        {note && <p className="pp-note" role="status">{note}</p>}
        {failure && failure.kind !== "invalid" && <ErrorBox failure={failure} />}
        {failure?.kind === "invalid" && !fieldError("phone") && !fieldError("address") && <ErrorBox failure={failure} />}
        <form key={`${p.phone}|${p.address}`} className="pp-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget), p); }}>
          <div className="pt-row">
            <label htmlFor="phone">Mobile number</label>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={p.phone ?? ""} />
            {fieldError("phone") && <p className="pt-error" role="alert">{fieldError("phone")}</p>}
          </div>
          <div className="pt-row">
            <label htmlFor="address">Address</label>
            <textarea id="address" name="address" rows={3} maxLength={500} defaultValue={p.address ?? ""} />
            {fieldError("address") && <p className="pt-error" role="alert">{fieldError("address")}</p>}
          </div>
          <div className="pp-actions"><button type="submit" className="pp-btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
        </form>
      </section>
      <ChangePassword />
    </>
  );
}

/** Signed-in password change: the current password is required, so a borrowed open phone cannot lock the owner out. */
function ChangePassword() {
  const { call } = usePortal();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const fieldError = (f: string) => (failure?.kind === "invalid" ? failure.errors.find((e) => e.field === f)?.message : undefined);

  async function submit(form: FormData) {
    if (busy) return;
    setDone(false);
    setFailure(null);
    const body = { currentPassword: String(form.get("currentPassword") ?? ""), password: String(form.get("password") ?? ""), confirmPassword: String(form.get("confirmPassword") ?? "") };
    if (!body.currentPassword) return setFailure({ kind: "invalid", message: "Some details are missing or not valid.", errors: [{ field: "currentPassword", message: "Enter your current password." }] });
    if (!body.password) return setFailure({ kind: "invalid", message: "Some details are missing or not valid.", errors: [{ field: "password", message: "Enter a new password." }] });
    setBusy(true);
    const r = await call("profile/password", { method: "POST", body });
    setBusy(false);
    if (r.kind === "ok") { setDone(true); setFormKey((k) => k + 1); } else if (r.kind !== "unauthenticated") setFailure(r);
  }

  return (
    <section className="pd-panel">
      <div className="pd-panel-head"><h3>Change password</h3></div>
      {done && <p className="pt-ok" role="status">Your password was changed. Other devices were signed out.</p>}
      {failure && (failure.kind !== "invalid" || !["currentPassword", "password", "confirmPassword"].some((f) => fieldError(f))) && <ErrorBox failure={failure} />}
      <form key={formKey} className="pp-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        <div className="pt-row">
          <label htmlFor="currentPassword">Current password</label>
          <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" />
          {fieldError("currentPassword") && <p className="pt-error" role="alert">{fieldError("currentPassword")}</p>}
        </div>
        <div className="pt-row">
          <label htmlFor="password">New password</label>
          <PasswordInput id="password" name="password" autoComplete="new-password" />
          {fieldError("password") && <p className="pt-error" role="alert">{fieldError("password")}</p>}
        </div>
        <div className="pt-row">
          <label htmlFor="confirmPassword">Confirm new password</label>
          <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" />
          {fieldError("confirmPassword") && <p className="pt-error" role="alert">{fieldError("confirmPassword")}</p>}
        </div>
        <div className="pp-actions"><button type="submit" className="pp-btn" disabled={busy}>{busy ? "Saving…" : "Change password"}</button></div>
      </form>
    </section>
  );
}
