import { randomUUID } from "node:crypto";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/shared/errors";
import { recordCommandEffects } from "@/shared/audit-outbox";
import type { Authorizer } from "@/shared/authorization";
import type { RequestContext } from "@/shared/request-context";
import type { TxRunner } from "@/shared/sql";
import { isUuid } from "../domain/assignment-rules";
import {
  findDeploymentsForHospital, findHospitalStaff, hasOverlappingDeployment, insertDeployment, lockDeployment, setDeploymentStatus, userExists,
} from "../repository/deployment-repository";
import type { DeploymentView, HospitalStaffRow } from "../repository/deployment-repository";
import { lockUser } from "../repository/assignment-repository";

export type { DeploymentView };
export const DEPLOYMENT_STATUSES = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "ENDED"] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const JOB = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,58}[A-Za-z0-9]$/;
type Deps = { db: TxRunner; authorizer: Authorizer };

const validDay = (v: string, field: string): string => {
  if (!DAY.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)) || new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) {
    throw new ValidationError("Enter a valid date", { field });
  }
  return v;
};
const principalId = (ctx: RequestContext): string => {
  if (ctx.principal.kind !== "USER" || !ctx.principal.userId) throw new ForbiddenError("Principal not permitted");
  return ctx.principal.userId;
};

/** Staff deployed at one hospital, newest status first. Needs `staff.deployment.manage` at that hospital (province and district cover it). */
export async function listStaffDeployments(deps: Deps, ctx: RequestContext, hospitalId: string, opts: { limit?: number } = {}): Promise<DeploymentView[]> {
  if (!isUuid(hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  await deps.authorizer.require(ctx, "staff.deployment.manage", { type: "HOSPITAL", hospitalId });
  return deps.db.transaction((tx) => findDeploymentsForHospital(tx, hospitalId, Math.min(Math.max(opts.limit ?? 200, 1), 500)));
}

/** Deploys a person to a hospital (status ACTIVE). Rejects an overlapping open deployment of the same person at the same hospital. */
export async function deployStaff(
  deps: Deps,
  ctx: RequestContext,
  input: { hospitalId: string; userId: string; jobTitleCode: string; effectiveFrom: string; effectiveTo?: string | null },
): Promise<{ staffDeploymentId: string }> {
  const actor = principalId(ctx);
  if (!isUuid(input.hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  if (!isUuid(input.userId)) throw new ValidationError("User id is not valid", { field: "userId" });
  const job = input.jobTitleCode.trim();
  if (!JOB.test(job)) throw new ValidationError("Job title code: 3 to 60 letters, digits, dots, hyphens or underscores", { field: "jobTitleCode" });
  const from = validDay(input.effectiveFrom, "effectiveFrom");
  const to = input.effectiveTo ? validDay(input.effectiveTo, "effectiveTo") : null;
  if (to && to < from) throw new ValidationError("The last day must not be before the first day", { field: "effectiveTo" });
  await deps.authorizer.require(ctx, "staff.deployment.manage", { type: "HOSPITAL", hospitalId: input.hospitalId });

  return deps.db.transaction(async (tx) => {
    if (!(await userExists(tx, input.userId))) throw new NotFoundError("Person not found");
    await lockUser(tx, input.userId);
    if (await hasOverlappingDeployment(tx, input.hospitalId, input.userId, from, to)) {
      throw new ConflictError("This person already has a deployment at this hospital in that period", { field: "effectiveFrom" });
    }
    const id = randomUUID();
    await insertDeployment(tx, { id, hospitalId: input.hospitalId, userId: input.userId, jobTitleCode: job, from, to, actorId: actor });
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL", hospitalId: input.hospitalId, actionCode: "iam.deployment.created", resourceType: "StaffDeployment", resourceId: id,
        outcome: "SUCCESS", changeSummary: { userId: input.userId, jobTitleCode: job, effectiveFrom: from, effectiveTo: to },
      },
    });
    return { staffDeploymentId: id };
  });
}

/** Moves a deployment to ON_LEAVE, SUSPENDED, ACTIVE or ENDED. ENDED is final and closes the deployment today. */
export async function changeDeploymentStatus(
  deps: Deps,
  ctx: RequestContext,
  input: { hospitalId: string; staffDeploymentId: string; status: string; today: string },
): Promise<{ status: string }> {
  const actor = principalId(ctx);
  if (!isUuid(input.hospitalId) || !isUuid(input.staffDeploymentId)) throw new ValidationError("Deployment is not valid", { field: "staffDeploymentId" });
  if (!(DEPLOYMENT_STATUSES as readonly string[]).includes(input.status)) throw new ValidationError("Status is not valid", { field: "status" });
  const today = validDay(input.today, "today");
  await deps.authorizer.require(ctx, "staff.deployment.manage", { type: "HOSPITAL", hospitalId: input.hospitalId });

  return deps.db.transaction(async (tx) => {
    const cur = await lockDeployment(tx, input.hospitalId, input.staffDeploymentId);
    if (!cur) throw new NotFoundError("Deployment not found");
    if (cur.employmentStatus === "ENDED") throw new ConflictError("This deployment has ended");
    if (cur.employmentStatus === input.status) return { status: input.status };
    // A person's deployment is not ended before it started: the end day is today or the start day, whichever is later.
    const endDay = input.status === "ENDED" ? (today < cur.effectiveFrom ? cur.effectiveFrom : today) : null;
    await setDeploymentStatus(tx, input.staffDeploymentId, input.status, endDay, actor);
    await recordCommandEffects(tx, ctx, {
      audit: {
        scopeType: "HOSPITAL", hospitalId: input.hospitalId, actionCode: "iam.deployment.status", resourceType: "StaffDeployment", resourceId: input.staffDeploymentId,
        outcome: "SUCCESS", changeSummary: { userId: cur.userId, from: cur.employmentStatus, to: input.status },
      },
    });
    return { status: input.status };
  });
}

/** Pick-list of people who hold a role at this hospital. Needs `staff.deployment.manage` or `session.revoke` at that hospital. */
export async function listHospitalStaff(deps: Deps, ctx: RequestContext, hospitalId: string): Promise<HospitalStaffRow[]> {
  if (!isUuid(hospitalId)) throw new ValidationError("Hospital id is not valid", { field: "hospitalId" });
  const scope = { type: "HOSPITAL", hospitalId } as const;
  try {
    await deps.authorizer.require(ctx, "staff.deployment.manage", scope);
  } catch (err) {
    if (!(err instanceof ForbiddenError)) throw err;
    await deps.authorizer.require(ctx, "session.revoke", scope);
  }
  return deps.db.transaction((tx) => findHospitalStaff(tx, hospitalId, 300));
}
