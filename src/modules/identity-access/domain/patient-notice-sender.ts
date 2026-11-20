/** What a "your number was changed" message carries (C-5, D-78). No wording here: the approved text is G-5 / C-7. The NEW number is only ever masked. */
export interface PhoneChangedNotice {
  kind: "PHONE_CHANGED";
  /** The OLD number, standard form +923XXXXXXXXX: where the notice goes. */
  phone: string;
  /** The new number with the middle hidden (+92300*****67). */
  newPhoneMasked: string;
  at: Date;
}
/** Delivery adapter (SMS) for notices that are not codes. Called AFTER the transaction commits; a failure never undoes the change. SIMULATED only until C-7. */
export interface PatientNoticeSender {
  send(notice: PhoneChangedNotice): Promise<void>;
}
export const maskPhone = (e164: string): string => `${e164.slice(0, 5)}*****${e164.slice(-2)}`;
