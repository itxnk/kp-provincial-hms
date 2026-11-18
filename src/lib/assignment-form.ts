// Pure parsing and display rules for the role assignments screen (F-4). No framework and no database, so it is easy to test.
// Nothing here decides who may do what: every command authorizes on the server (D-37).

/** Pakistan has no daylight saving time, so a fixed offset is correct for Asia/Karachi. */
const PKT_OFFSET = "+05:00";
const PKT_OFFSET_MS = 5 * 3600_000;
const DAY_MS = 24 * 3600_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuidLike = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** "YYYY-MM-DD" -> midnight at the start of that day in Pakistan time. null if it is not a real calendar date. */
export function pakistanDayStart(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T00:00:00${PKT_OFFSET}`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject 2026-02-31 and friends: some engines roll the date over instead of failing.
  return new Date(d.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 10) === ymd ? d : null;
}

export interface FormLike {
  get(name: string): unknown;
}
export interface AssignFormValue {
  userId: string;
  roleCode: string;
  scopeType: "PROVINCE" | "HOSPITAL";
  /** The hospital is named by slug and resolved on the server. The browser never sends a hospital id. */
  hospitalSlug: string | null;
  /** undefined = start now. */
  validFrom: Date | undefined;
  /** The last day is included: the stored end is the start of the next day (Pakistan time). null = no end. */
  validTo: Date | null;
  reasonCode: string | null;
}
export type ParsedAssignForm = { ok: true; value: AssignFormValue } | { ok: false; fieldErrors: Record<string, string[]> };

const text = (fd: FormLike, name: string): string => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
};

/** Shape checks only. Existence of the person, role and hospital, and every permission rule, are decided by the command. */
export function parseAssignForm(fd: FormLike): ParsedAssignForm {
  const errors: Record<string, string[]> = {};
  const fail = (field: string, msg: string) => void (errors[field] ??= []).push(msg);

  const userId = text(fd, "userId");
  if (!isUuidLike(userId)) fail("userId", "The person could not be identified. Search for them again.");

  const roleCode = text(fd, "roleCode").toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,59}$/.test(roleCode)) fail("roleCode", "Enter a role code, for example HOSPITAL_ADMIN.");

  const scopeRaw = text(fd, "scopeType");
  const scopeType = scopeRaw === "PROVINCE" || scopeRaw === "HOSPITAL" ? scopeRaw : null;
  if (!scopeType) fail("scopeType", "Choose where the role applies.");

  const slugRaw = text(fd, "hospitalSlug");
  let hospitalSlug: string | null = null;
  if (scopeType === "HOSPITAL") {
    if (!slugRaw) fail("hospitalSlug", "Enter the hospital's short name (slug).");
    else hospitalSlug = slugRaw;
  }

  let validFrom: Date | undefined;
  const fromRaw = text(fd, "validFrom");
  if (fromRaw) {
    validFrom = pakistanDayStart(fromRaw) ?? undefined;
    if (!validFrom) fail("validFrom", "Enter a valid first day.");
  }
  let validTo: Date | null = null;
  const toRaw = text(fd, "validTo");
  if (toRaw) {
    const lastDay = pakistanDayStart(toRaw);
    if (!lastDay) fail("validTo", "Enter a valid last day.");
    else {
      validTo = new Date(lastDay.getTime() + DAY_MS);
      if (validFrom && validTo.getTime() <= validFrom.getTime()) fail("validTo", "The last day must be on or after the first day.");
    }
  }

  const reasonRaw = text(fd, "reasonCode");
  const reasonCode = reasonRaw || null;

  if (Object.keys(errors).length > 0 || !scopeType) return { ok: false, fieldErrors: errors };
  return { ok: true, value: { userId, roleCode, scopeType, hospitalSlug, validFrom, validTo, reasonCode } };
}

// ---- Display ----

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" });
export const formatPakistanDate = (d: Date): string => dateFmt.format(d);

const isPakistanMidnight = (d: Date) => (d.getTime() + PKT_OFFSET_MS) % DAY_MS === 0;

/** What the Ends column shows. An end that falls exactly at midnight means "through the previous day". */
export function formatEnds(validTo: Date | null): string {
  if (validTo === null) return "No end date";
  return formatPakistanDate(isPakistanMidnight(validTo) ? new Date(validTo.getTime() - 1) : validTo);
}

export interface AssignmentStatusInput {
  status: string;
  isCurrent: boolean;
  validFrom: Date;
  validTo: Date | null;
}
export type StatusTone = "ok" | "wait" | "off";

export function assignmentStatus(a: AssignmentStatusInput, now: Date): { label: string; tone: StatusTone } {
  switch (a.status) {
    case "REVOKED":
      return { label: "Revoked", tone: "off" };
    case "EXPIRED":
      return { label: "Expired", tone: "off" };
    case "PENDING":
      return { label: "Pending", tone: "wait" };
    case "ACTIVE":
      if (a.isCurrent) return { label: "In force", tone: "ok" };
      if (a.validFrom.getTime() > now.getTime()) return { label: "Starts later", tone: "wait" };
      if (a.validTo !== null && a.validTo.getTime() <= now.getTime()) return { label: "Ended", tone: "off" };
      return { label: "Not in force", tone: "off" };
    default:
      return { label: "Not in force", tone: "off" };
  }
}

/** The Revoke button is shown only where the command can act: not for ended assignments, and not for DISTRICT scope (D-14 is open). */
export const canRevoke = (a: { status: string; scopeType: string }): boolean =>
  (a.status === "ACTIVE" || a.status === "PENDING") && a.scopeType !== "DISTRICT";
