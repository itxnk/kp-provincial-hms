"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { assignmentsLinkFor, createdNotice, formatPakistanDateTime } from "@/lib/staff-forms";
import { createStaffAccountAction, type CreateStaffState } from "./actions";

export function CreateStaffForm() {
  // A new key remounts the form, which clears it (and the temporary password) after "Create another account".
  const [round, setRound] = useState(0);
  return <Inner key={round} onAnother={() => setRound((r) => r + 1)} />;
}

function Inner({ onAnother }: { onAnother: () => void }) {
  const [state, action, pending] = useActionState<CreateStaffState, FormData>(createStaffAccountAction, null);
  const lastEmail = useRef("");
  const [, force] = useState(0);
  const [copied, setCopied] = useState<"idle" | "yes" | "no">("idle");
  const errors = state && !state.ok ? (state.error.fieldErrors ?? {}) : {};
  const err = (f: string) => errors[f]?.[0];
  const describe = (f: string) => (err(f) ? `${f}-err` : undefined);

  if (state?.ok) {
    const link = assignmentsLinkFor(state.data.userId);
    const notice = createdNotice(formatPakistanDateTime(state.data.temporaryPasswordExpiresAt));
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(state.data.temporaryPassword);
        setCopied("yes");
      } catch {
        setCopied("no"); // no clipboard access: the password is still on screen to read out or copy by hand
      }
    };
    return (
      <div className="stack-form">
        <p className="notice-ok" role="status">
          <strong>{notice.title}</strong> {lastEmail.current && <>Email: {lastEmail.current}. </>}
          {notice.detail}
        </p>
        <dl className="facts">
          <dt>Temporary password</dt>
          <dd>
            <code className="temp-pw" data-testid="temporary-password">{state.data.temporaryPassword}</code>{" "}
            <button type="button" className="btn-link" onClick={copy}>
              {copied === "yes" ? "Copied" : "Copy"}
            </button>
            {copied === "no" && <span className="f-hint"> Copy it by hand from the screen.</span>}
          </dd>
          <dt>User id</dt>
          <dd>
            <code>{state.data.userId}</code>
          </dd>
        </dl>
        <p className="f-note">
          <strong>{notice.handover}</strong> The account has no role yet, so this person cannot do anything after signing in until you give them one.
        </p>
        <div className="confirm-actions">
          {link && (
            <Link href={link} className="btn-action">
              Assign a role
            </Link>
          )}
          <button type="button" className="btn-link" onClick={onAnother}>
            Create another account
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="stack-form"
      noValidate
      onSubmit={(e) => {
        lastEmail.current = String(new FormData(e.currentTarget).get("email") ?? "").trim().toLowerCase();
        force((n) => n + 1);
      }}
    >
      {state && !state.ok && (
        <p className="form-error" role="alert">
          {state.error.message}
          {!state.error.fieldErrors && state.error.code !== "VALIDATION_ERROR" && <span className="ref">Reference {state.error.correlationId.slice(0, 8)}</span>}
        </p>
      )}

      <div className="f-row">
        <label htmlFor="fullName">Full name</label>
        <input id="fullName" name="fullName" type="text" autoComplete="off" required aria-invalid={!!err("fullName")} aria-describedby={describe("fullName")} />
        {err("fullName") && <p id="fullName-err" className="f-error">{err("fullName")}</p>}
      </div>

      <div className="f-row">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="off" spellCheck={false} required aria-invalid={!!err("email")} aria-describedby={err("email") ? "email-err" : "email-hint"} />
        {err("email") ? (
          <p id="email-err" className="f-error">{err("email")}</p>
        ) : (
          <p id="email-hint" className="f-hint">This becomes the person&rsquo;s sign-in name.</p>
        )}
      </div>

      <div className="f-row">
        <label htmlFor="cnic">CNIC</label>
        <input id="cnic" name="cnic" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="12345-1234567-1" required aria-invalid={!!err("cnic")} aria-describedby={err("cnic") ? "cnic-err" : "cnic-hint"} />
        {err("cnic") ? (
          <p id="cnic-err" className="f-error">{err("cnic")}</p>
        ) : (
          <p id="cnic-hint" className="f-hint">13 digits. It is stored encrypted and stops the same person getting two accounts.</p>
        )}
      </div>

      <p className="f-note">The system generates a temporary password and shows it once, after you create the account. The account starts with no role; give the person one afterwards from Role assignments.</p>
      <div>
        <button type="submit" className="btn-action" disabled={pending}>
          {pending ? "Creating…" : "Create account"}
        </button>
      </div>
    </form>
  );
}
