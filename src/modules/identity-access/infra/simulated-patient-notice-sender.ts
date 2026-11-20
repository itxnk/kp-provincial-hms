import type { PatientNoticeSender, PhoneChangedNotice } from "../domain/patient-notice-sender";
import { maskPhone } from "../domain/patient-notice-sender";

/** DEV ONLY. Keeps the notices in memory and prints one line (phone masked). Refuses to run in production until a real provider is wired in (C-7). */
export function createSimulatedPatientNoticeSender(log: (line: string) => void = (l) => console.log(l)): PatientNoticeSender & { notices: PhoneChangedNotice[] } {
  const notices: PhoneChangedNotice[] = [];
  return {
    notices,
    async send(n) {
      if (process.env.NODE_ENV === "production") throw new Error("No notice delivery provider is configured for production");
      notices.push(n);
      if (notices.length > 50) notices.shift();
      if ((process.env.PATIENT_OTP_DEV_ECHO ?? "true").trim().toLowerCase() !== "false") log(`[DEV patient notice] ${n.kind} to ${maskPhone(n.phone)} (new ${n.newPhoneMasked})`);
    },
  };
}
