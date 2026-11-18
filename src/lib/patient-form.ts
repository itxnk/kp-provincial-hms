// Pure input rules for the patient screens (PA-7). Shape checks for friendly messages only: the server (PA-6) validates everything again.

/** Digits only: spaces and dashes are allowed while typing (12345-1234567-1). */
export const digitsOnly = (v: string): string => v.replace(/[\s-]/g, "");
export const isCnic = (v: string): boolean => /^\d{13}$/.test(digitsOnly(v));
export const isOtpCode = (v: string): boolean => /^\d{6}$/.test(v.trim());
/** Accepts the forms the server accepts: 03XXXXXXXXX, 3XXXXXXXXX, 923XXXXXXXXX, +923XXXXXXXXX, 00923XXXXXXXXX. */
export function isPkMobile(v: string): boolean {
  let t = v.replace(/[\s-]/g, "");
  if (t.startsWith("+")) t = t.slice(1);
  else if (t.startsWith("00")) t = t.slice(2);
  if (t.startsWith("92")) t = t.slice(2);
  else if (t.startsWith("0")) t = t.slice(1);
  return /^3\d{9}$/.test(t);
}
/** A real calendar date in the past, as YYYY-MM-DD. */
export function isPastIsoDate(v: string, today: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && d.getTime() <= today.getTime();
}
/** 125 -> "2:05". */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
