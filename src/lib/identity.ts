// Server-side wiring for calling M01 commands from Server Actions and pages. Server-only: never import from a client component.
import { randomUUID } from "node:crypto";
import { createAuthorizer } from "@/modules/identity-access";
import type { Authorizer } from "@/shared/authorization";
import { getPrisma, getTxRunner } from "@/shared/db";
import type { RequestContext } from "@/shared/request-context";
import type { SqlDb, TxRunner } from "@/shared/sql";
import type { SignedInUser } from "./session";

/**
 * The context a command receives. The person comes from the verified session, never from the request body. `activeHospitalId`
 * is set only by a hospital workspace page from its route slug (D-32); the command centre passes null.
 */
export function requestContextFor(user: SignedInUser, activeHospitalId: string | null = null, correlationId: string = randomUUID()): RequestContext {
  return { principal: { kind: "USER", userId: user.userId, sessionVersion: user.sessionVersion }, activeHospitalId, correlationId };
}

// Same thin adapter the tests use: Prisma's raw-query methods, typed as SqlDb.
function prismaAsSql(): SqlDb {
  const prisma = getPrisma();
  return {
    $executeRawUnsafe: (query, ...values) => prisma.$executeRawUnsafe(query, ...values),
    $queryRawUnsafe: ((query: string, ...values: unknown[]) => prisma.$queryRawUnsafe(query, ...values)) as SqlDb["$queryRawUnsafe"],
  };
}

export function getAuthorizer(): Authorizer {
  return createAuthorizer({ db: prismaAsSql() });
}

/** `deps` for assignRole, revokeRoleAssignment, listAssignmentsForUser and the other M01 commands that take `{ db, authorizer }`. */
export function getCommandDeps(): { db: TxRunner; authorizer: Authorizer } {
  return { db: getTxRunner(), authorizer: getAuthorizer() };
}
