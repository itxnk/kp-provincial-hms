// PD-3 / G-5 (D-70): the notification TEMPLATE catalogue. The wording of every template is an APPROVED-TEMPLATE decision that nobody has made yet,
// so the catalogue holds ONE synthetic template with `wording: null`: the API then returns `title: null` and `body: null` and shows the template
// code and the minimal payload. When a template is approved, its wording is added here as data (title and body with {payloadKey} placeholders);
// no route, query or table changes. Do NOT write wording of your own in this file.

export interface NotificationTemplate {
  code: string;
  /** The only payload keys this template accepts. All are optional. */
  payloadKeys: readonly string[];
  /** null = wording TBD (G-5). Otherwise title and body with `{payloadKey}` placeholders. */
  wording: { title: string; body: string } | null;
}

export type NotificationCatalogue = Readonly<Record<string, NotificationTemplate>>;

/** TBD catalogue (G-5). SYNTHETIC_NOTICE exists so other modules and tests have something to call; it is not a real message. */
export const NOTIFICATION_TEMPLATES: NotificationCatalogue = {
  SYNTHETIC_NOTICE: { code: "SYNTHETIC_NOTICE", payloadKeys: ["noticeRef"], wording: null },
  // PD-5 (D-72): the two notices an appointment change creates. Codes only; wording is still G-5 (null = the API shows title/body null).
  APPOINTMENT_BOOKED: { code: "APPOINTMENT_BOOKED", payloadKeys: ["appointmentId"], wording: null },
  APPOINTMENT_CANCELLED: { code: "APPOINTMENT_CANCELLED", payloadKeys: ["appointmentId"], wording: null },
};

/** Title and body for a stored notification. Placeholders are filled from the payload only; a missing key leaves an empty string. */
export function renderNotification(
  templateCode: string,
  payload: Readonly<Record<string, string | number | boolean>>,
  catalogue: NotificationCatalogue = NOTIFICATION_TEMPLATES,
): { title: string | null; body: string | null } {
  const w = catalogue[templateCode]?.wording;
  if (!w) return { title: null, body: null };
  const fill = (t: string): string => t.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_m, k: string) => (k in payload ? String(payload[k]) : ""));
  return { title: fill(w.title), body: fill(w.body) };
}
