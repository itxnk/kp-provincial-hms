"use client";
import { useState } from "react";

/**
 * Password box with an eye button that shows or hides what was typed (staff screens). Only the input type switches; the value is still
 * submitted with the form like any other field and nothing is stored in state.
 */
export function PasswordInput(props: { id: string; name: string; autoComplete: string; required?: boolean; "aria-invalid"?: boolean; "aria-describedby"?: string; placeholder?: string }) {
  const [shown, setShown] = useState(false);
  const { required = true, ...rest } = props;
  return (
    <>
      <input {...rest} type={shown ? "text" : "password"} required={required} className="has-eye" />
      <button type="button" className="eye-btn" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} title={shown ? "Hide password" : "Show password"}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shown ? (<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></>) : (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>)}</svg>
      </button>
    </>
  );
}
