import type { Metadata } from "next";
import { RecordsView } from "./records-view";

export const metadata: Metadata = { title: "Medical records | KP HMS Patient Portal" };

export default function Page() {
  return <RecordsView />;
}
