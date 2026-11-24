import type { Metadata } from "next";
import { AppointmentDetail } from "./appointment-detail";

export const metadata: Metadata = { title: "Appointment | KP HMS Patient Portal" };

export default function Page() {
  return <AppointmentDetail />;
}
