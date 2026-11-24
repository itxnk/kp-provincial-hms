import type { Metadata } from "next";
import { ClaimFlow } from "./claim-flow";

export const metadata: Metadata = { title: "Claim your account | KP HMS Patient Portal" };

export default function ClaimPage() {
  return <ClaimFlow />;
}
