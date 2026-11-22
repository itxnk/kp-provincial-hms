// C-8 (D-85): the cookie that carries the "password step done, second step pending" token between the sign-in screens. Server-only.
// httpOnly (script cannot read it), valid for 5 minutes, and useless on its own: the second factor is still required.
import { cookies } from "next/headers";
import { MFA_CHALLENGE_SECONDS } from "@/modules/identity-access";

const isProd = process.env.NODE_ENV === "production";
export const MFA_COOKIE = isProd ? "__Host-kp_mfa" : "kp_mfa";

export async function setMfaChallenge(token: string): Promise<void> {
  (await cookies()).set(MFA_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: isProd, path: "/", maxAge: MFA_CHALLENGE_SECONDS });
}
export async function readMfaChallenge(): Promise<string | undefined> {
  return (await cookies()).get(MFA_COOKIE)?.value;
}
export async function clearMfaChallenge(): Promise<void> {
  (await cookies()).delete(MFA_COOKIE);
}
