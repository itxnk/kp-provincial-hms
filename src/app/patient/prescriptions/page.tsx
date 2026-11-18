import type { Metadata } from "next";
import { PrescriptionsView } from "./prescriptions-view";

export const metadata: Metadata = { title: "Prescriptions | KP HMS Patient Portal" };

export default function Page() {
  return <PrescriptionsView />;
}
