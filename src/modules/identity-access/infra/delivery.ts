// C-7: chooses the real or the simulated sender. Development keeps today's flow (codes printed in the terminal): the simulated senders are used
// unless SMS_PROVIDER=http / EMAIL_PROVIDER=http is set. In production with nothing set, the simulated senders refuse to send (unchanged).
// Message wording below is PLACEHOLDER text until the PM approves templates (G-5).
import type { PatientOtpMessage, PatientOtpSender } from "../domain/patient-otp-sender";
import type { PatientNoticeSender, PhoneChangedNotice } from "../domain/patient-notice-sender";
import type { ResetCodeMessage, ResetCodeSender } from "../domain/reset-rules";
import { createHttpEmailClient, loadEmailConfig, type EmailClient } from "./email-client";
import { createHttpSmsClient, loadSmsConfig, type SmsClient } from "./sms-client";
import { createSimulatedPatientNoticeSender } from "./simulated-patient-notice-sender";
import { createSimulatedPatientOtpSender } from "./simulated-patient-otp-sender";
import { createSimulatedResetCodeSender } from "./simulated-reset-code-sender";

type Env = Record<string, string | undefined>;
const mode = (env: Env, k: string): "simulated" | "http" => {
  const v = (env[k] ?? "").trim().toLowerCase();
  if (v === "" || v === "simulated") return "simulated";
  if (v === "http") return "http";
  throw new Error(`${k} must be "simulated" or "http"`);
};

export const otpSmsText = (m: PatientOtpMessage, now: Date = new Date()): string => {
  const minutes = Math.max(1, Math.ceil((m.expiresAt.getTime() - now.getTime()) / 60000));
  return `KP HMS code: ${m.code}. Valid for ${minutes} min. Do not share this code with anyone.`;
};
export const phoneChangedSmsText = (n: PhoneChangedNotice): string =>
  `KP HMS: the mobile number on your account was changed to ${n.newPhoneMasked}. If this was not you, contact your hospital.`;
export const resetEmail = (m: ResetCodeMessage): { subject: string; text: string } => ({
  subject: "KP HMS password reset code",
  text: `Hello ${m.fullName},\n\nYour password reset code is ${m.code}. It is valid until ${m.expiresAt.toISOString()}.\nIf you did not ask for it, ignore this message and tell your hospital administrator.`,
});

export function createRealPatientOtpSender(sms: SmsClient): PatientOtpSender {
  return { send: (m) => sms.send(m.phone, otpSmsText(m)) };
}
export function createRealPatientNoticeSender(sms: SmsClient): PatientNoticeSender {
  return { send: (n) => sms.send(n.phone, phoneChangedSmsText(n)) };
}
export function createRealResetCodeSender(email: EmailClient): ResetCodeSender {
  return { send: (m) => { const { subject, text } = resetEmail(m); return email.send(m.email, subject, text); } };
}

export function createPatientOtpSender(env: Env = process.env, fetchFn: typeof fetch = fetch): PatientOtpSender {
  return mode(env, "SMS_PROVIDER") === "http" ? createRealPatientOtpSender(createHttpSmsClient(loadSmsConfig(env), fetchFn)) : createSimulatedPatientOtpSender();
}
export function createPatientNoticeSender(env: Env = process.env, fetchFn: typeof fetch = fetch): PatientNoticeSender {
  return mode(env, "SMS_PROVIDER") === "http" ? createRealPatientNoticeSender(createHttpSmsClient(loadSmsConfig(env), fetchFn)) : createSimulatedPatientNoticeSender();
}
export function createResetCodeSender(env: Env = process.env, fetchFn: typeof fetch = fetch): ResetCodeSender {
  return mode(env, "EMAIL_PROVIDER") === "http" ? createRealResetCodeSender(createHttpEmailClient(loadEmailConfig(env), fetchFn)) : createSimulatedResetCodeSender();
}
