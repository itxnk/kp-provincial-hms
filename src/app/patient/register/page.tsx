import type { Metadata } from "next";
import { RegisterFlow } from "./register-flow";

export const metadata: Metadata = { title: "Create your account | KP HMS Patient Portal" };

export default function RegisterPage() {
  return <RegisterFlow />;
}
