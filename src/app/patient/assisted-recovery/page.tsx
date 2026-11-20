import type { Metadata } from "next";
import { AssistedFlow } from "./assisted-flow";

export const metadata: Metadata = { title: "Recover your account | KP HMS Patient Portal" };

export default function AssistedRecoveryPage() {
  return <AssistedFlow />;
}
