// PD-3 / G-5 (D-70): the notification TEMPLATE catalogue. Wording is data: a template's title and body (with {payloadKey} placeholders) live here, and no
// route, query or table changes when wording changes. SYNTHETIC_NOTICE stays wording-less on purpose (the API then returns `title: null` and `body: null`),
// so tests and other modules have a template that shows the "no wording" path.
//
// PROVISIONAL WORDING: the wording of APPOINTMENT_BOOKED, APPOINTMENT_CANCELLED and PHONE_NUMBER_CHANGED was added so the API returns real text instead of
// null. It is NOT yet approved by the PM (G-5). It is deliberately short, contains no placeholders and no personal data (no name, number, doctor or date), so
// replacing it with the approved text is a change to these strings only.

export interface NotificationTemplate {
  code: string;
  /** The only payload keys this template accepts. All are optional. */
  payloadKeys: readonly string[];
  /** null = wording TBD (G-5). Otherwise title and body with `{payloadKey}` placeholders. */
  wording: { title: string; body: string } | null;
}

export type NotificationCatalogue = Readonly<Record<string, NotificationTemplate>>;

/** The catalogue (wording provisional, G-5). SYNTHETIC_NOTICE exists so other modules and tests have something to call; it is not a real message. */
export const NOTIFICATION_TEMPLATES: NotificationCatalogue = {
  SYNTHETIC_NOTICE: { code: "SYNTHETIC_NOTICE", payloadKeys: ["noticeRef"], wording: null },
  // PD-5 (D-72): the two notices an appointment change creates. PROVISIONAL wording (G-5): not yet approved by the PM.
  APPOINTMENT_BOOKED: {
    code: "APPOINTMENT_BOOKED",
    payloadKeys: ["appointmentId"],
    wording: { title: "Appointment confirmed", body: "Your appointment has been confirmed. You can view the doctor, date and time under Appointments. Please arrive a few minutes early." },
  },
  APPOINTMENT_CANCELLED: {
    code: "APPOINTMENT_CANCELLED",
    payloadKeys: ["appointmentId"],
    wording: { title: "Appointment cancelled", body: "Your appointment has been cancelled and the time slot has been released. You can book a new appointment at any time from the Appointments page." },
  },
  // C-5 (D-78): written for the patient when the mobile number was changed. No payload (the number is never in a notice). PROVISIONAL wording (G-5).
  PHONE_NUMBER_CHANGED: {
    code: "PHONE_NUMBER_CHANGED",
    payloadKeys: [],
    wording: { title: "Mobile number updated", body: "The mobile number on your account has been changed. If you did not make this change, please contact your hospital immediately and change your password." },
  },
  // Written when staff release a record or a prescription to the patient portal (the staff side is not built yet, so nothing sends these today).
  // The id is the only payload; no diagnosis, medicine or file name ever goes in a notice. PROVISIONAL wording (G-5).
  RECORD_RELEASED: {
    code: "RECORD_RELEASED",
    payloadKeys: ["recordId"],
    wording: { title: "New medical record available", body: "A new record has been added to your health file. You can view it under Medical Records." },
  },
  PRESCRIPTION_ISSUED: {
    code: "PRESCRIPTION_ISSUED",
    payloadKeys: ["prescriptionId"],
    wording: { title: "New prescription available", body: "Your doctor has issued a new prescription. You can view the medicines under Prescriptions." },
  },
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
