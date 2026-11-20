// C-5 (frontend): helpers for changing the mobile number with a code sent to the NEW number (G-10, D-66). Pure functions, no browser, no network.
// The server decides everything (format, who may change, limits, expiry); these only keep the screen from sending a pointless request.

export interface PhoneOtpTimes { validSeconds: number; cooldownSeconds: number }

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** The timers the server sent with "code sent". null when either is missing: the screen then shows a fixed error and never guesses a time. */
export function readOtpTimes(data: unknown): PhoneOtpTimes | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  return positive(d.validSeconds) && positive(d.cooldownSeconds) ? { validSeconds: Math.floor(d.validSeconds), cooldownSeconds: Math.floor(d.cooldownSeconds) } : null;
}

/** The last 10 digits of a Pakistani mobile number typed as 03xx..., 3xx..., 923xx... or +923xx... Used only to notice "same number as now". */
export function phoneTail(v: string): string {
  const d = v.replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
}

/** A sentence when the box should not be sent yet, else null. Format and ownership checks stay on the server. */
export function phoneChangeProblem(entered: string, current: string | null): string | null {
  const t = entered.trim();
  if (t === "") return "Enter your new mobile number.";
  if (current && phoneTail(t) === phoneTail(current)) return "This is already the number on your account.";
  return null;
}
