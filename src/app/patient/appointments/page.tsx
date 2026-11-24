import type { Metadata } from "next";
import { AppointmentsView } from "./appointments-view";

export const metadata: Metadata = { title: "Appointments | KP HMS Patient Portal" };

export default function Page() {
  return <AppointmentsView />;
}
