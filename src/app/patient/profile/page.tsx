import type { Metadata } from "next";
import { ProfileView } from "./profile-view";

export const metadata: Metadata = { title: "My profile | KP HMS Patient Portal" };

export default function Page() {
  return <ProfileView />;
}
