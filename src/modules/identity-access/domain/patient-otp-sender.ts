import type { OtpPurpose } from "./patient-otp-rules";

/** What an OTP text message carries. The code exists here and in the sender, and nowhere that is stored or logged. */
export interface PatientOtpMessage {
  /** Standard form +923XXXXXXXXX. */
  phone: string;
  code: string;
  purpose: OtpPurpose;
  expiresAt: Date;
}
/** Delivery adapter (SMS). Called AFTER the transaction commits. The real provider is not chosen (ROADMAP question 6): SIMULATED only. */
export interface PatientOtpSender {
  send(message: PatientOtpMessage): Promise<void>;
}
