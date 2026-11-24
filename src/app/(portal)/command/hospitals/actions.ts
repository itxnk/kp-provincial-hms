"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { changeHospitalStatus, createHospital, getHospitalBySlug, updateHospitalProfile } from "@/modules/hospital-registry";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { getCommandDeps, requestContextFor } from "@/lib/identity";
import { requireUser } from "@/lib/session";
import { requireCommandCentre } from "@/lib/workspaces";
import { ValidationError } from "@/shared/errors";

export type State = ActionResult<unknown> | null;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Thin wrappers: the module commands do every rule and every permission check; the scope is fixed server-side. */
export async function createHospitalAction(_p: State, fd: FormData): Promise<State> {
  await requireCommandCentre();
  const user = await requireUser();
  const correlationId = randomUUID();
  const line1 = str(fd, "address");
  const r = await toActionResult(
    () => createHospital(getCommandDeps(), requestContextFor(user, null, correlationId), {
      hospitalCode: str(fd, "hospitalCode"), slug: str(fd, "slug"), name: str(fd, "name"), tier: str(fd, "tier"), districtId: str(fd, "districtId"),
      address: line1 ? { line1 } : null,
    }),
    { correlationId },
  );
  if (r.ok) revalidatePath("/command/hospitals");
  return r;
}

export async function updateHospitalAction(_p: State, fd: FormData): Promise<State> {
  await requireCommandCentre();
  const user = await requireUser();
  const correlationId = randomUUID();
  const r = await toActionResult(async () => {
    const deps = getCommandDeps();
    const ctx = requestContextFor(user, null, correlationId);
    await deps.authorizer.require(ctx, "hospital.registry.update", { type: "PROVINCE" });
    const h = await deps.db.transaction((tx) => getHospitalBySlug(tx, str(fd, "slug")));
    if (!h) throw new ValidationError("Hospital not found", { field: "slug" });
    const line1 = str(fd, "address");
    return updateHospitalProfile(deps, ctx, { hospitalId: h.hospitalId, name: str(fd, "name"), tier: str(fd, "tier"), districtId: str(fd, "districtId"), ...(line1 ? { address: { line1 } } : {}) });
  }, { correlationId });
  if (r.ok) { revalidatePath("/command/hospitals"); revalidatePath(`/command/hospitals/${str(fd, "slug")}`); }
  return r;
}

export async function changeStatusAction(_p: State, fd: FormData): Promise<State> {
  await requireCommandCentre();
  const user = await requireUser();
  const correlationId = randomUUID();
  const r = await toActionResult(async () => {
    const deps = getCommandDeps();
    const ctx = requestContextFor(user, null, correlationId);
    const h = await deps.db.transaction((tx) => getHospitalBySlug(tx, str(fd, "slug")));
    if (!h) throw new ValidationError("Hospital not found", { field: "slug" });
    return changeHospitalStatus(deps, ctx, { hospitalId: h.hospitalId, to: str(fd, "to"), reasonCode: str(fd, "reasonCode") || undefined });
  }, { correlationId });
  if (r.ok) { revalidatePath("/command/hospitals"); revalidatePath(`/command/hospitals/${str(fd, "slug")}`); }
  return r;
}
