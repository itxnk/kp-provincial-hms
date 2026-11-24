import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

// "/" has no screen of its own. Most visitors are patients, so the front door is the Patient Login page.
// Hospital staff who are already signed in go straight to their Home; staff who are not signed in use /login (Staff Login).
export default async function Root() {
  let staffSignedIn = false;
  try {
    staffSignedIn = (await getCurrentUser()).ok;
  } catch {
    staffSignedIn = false; // the front door must never fail; fall back to the patient page
  }
  redirect(staffSignedIn ? "/home" : "/patient/login");
}
