"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { logoutStaff } from "@/modules/identity-access";
import { clearSessionCookie, readSessionToken, sessionSecret } from "@/lib/session";
import { getTxRunner } from "@/shared/db";

export async function logoutAction(): Promise<void> {
  await logoutStaff({ db: getTxRunner(), secret: sessionSecret() }, { sessionToken: await readSessionToken(), correlationId: randomUUID() });
  await clearSessionCookie();
  redirect("/login");
}
