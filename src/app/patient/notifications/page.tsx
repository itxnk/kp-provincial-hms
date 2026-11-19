import type { Metadata } from "next";
import { NotificationsView } from "./notifications-view";

export const metadata: Metadata = { title: "Notifications | KP HMS Patient Portal" };

export default function Page() {
  return <NotificationsView />;
}
