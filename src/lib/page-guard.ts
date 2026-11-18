// For server pages that call a module query directly: a refusal becomes the right redirect instead of an error page.
import { notFound, redirect } from "next/navigation";
import { pageGuardTarget } from "./action-result";

/**
 * Runs a page's data load. UNAUTHENTICATED -> /login, FORBIDDEN and TENANT_VIOLATION -> /access-denied, NOT_FOUND ->
 * the 404 page. Other errors (including validation) are rethrown so error.tsx shows them. Next's own redirect and
 * not-found signals are not AppErrors, so they pass straight through.
 */
export async function guardPage<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (err) {
    const target = pageGuardTarget(err);
    if (!target) throw err;
    if (target.kind === "not-found") notFound();
    redirect(target.to);
  }
}
