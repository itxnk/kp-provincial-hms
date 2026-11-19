import type { PatientOtpMessage, PatientOtpSender } from "../domain/patient-otp-sender";

/**
 * DEV ONLY. Keeps the messages in memory (`messages`) so a test or developer tool can read the code, and prints a line (phone masked) unless
 * PATIENT_OTP_DEV_ECHO=false (on by default outside production), because the PM report says OTP values must not be logged. Refuses to run in production, where a missing real
 * provider must stop the flow instead of silently dropping or logging a code.
 */
export function createSimulatedPatientOtpSender(log: (line: string) => void = (l) => console.log(l)): PatientOtpSender & { messages: PatientOtpMessage[] } {
  const messages: PatientOtpMessage[] = [];
  return {
    messages,
    async send(m) {
      if (process.env.NODE_ENV === "production") throw new Error("No OTP delivery provider is configured for production");
      messages.push(m);
      if (messages.length > 50) messages.shift(); // a long dev session must not grow memory without end
      if ((process.env.PATIENT_OTP_DEV_ECHO ?? "true").trim().toLowerCase() !== "false") log(`[DEV patient OTP] ${m.purpose} to ${m.phone.slice(0, 5)}*****${m.phone.slice(-2)} code: ${m.code}`);
    },
  };
}
