import type { Metadata } from "next";
import { AccountPanel } from "./account-panel";

export const metadata: Metadata = { title: "Your account | KP HMS Patient Portal" };

export default function PatientHomePage() {
  return <AccountPanel />;
}
