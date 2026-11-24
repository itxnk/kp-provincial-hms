import type { Metadata } from "next";
import { ForgotFlow } from "./forgot-flow";

export const metadata: Metadata = { title: "Reset your password | KP HMS Patient Portal" };

export default function ForgotPasswordPage() {
  return <ForgotFlow />;
}
