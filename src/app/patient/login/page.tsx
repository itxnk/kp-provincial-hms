import type { Metadata } from "next";
import { LoginFlow } from "./login-flow";

export const metadata: Metadata = { title: "Patient Login | KP HMS Patient Portal" };

export default function PatientLoginPage() {
  return <LoginFlow />;
}
