import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";
import { seedDevHospitals, DEV_HOSPITALS } from "../scripts/seed-dev-hospitals";
import {
  MAX_SECURITY_EVENT_LIMIT,
  SESSION_REVOKED,
  assignRole,
  createAuthorizer,
  deterministicUuid,
  listSecurityEvents,
  manifest,
  revokeSessions,
} from "../src/modules/identity-access";
import { validateReasonCode } from "../src/modules/identity-access/domain/assignment-rules";
import { recordCommandEffects } from "../src/shared/audit-outbox";
import type { Authorizer, ScopeRef } from "../src/shared/authorization";
import { ForbiddenError, NotFoundError, TenantViolationError, UnauthenticatedError, ValidationError } from "../src/shared/errors";
import { systemContext, type RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { compareAsText } from "@/shared/compare";

const NOW = new Date("2026-11-14T10:00:00Z");
const REVOKE = "session.revoke";
const MANAGE = "role.assignment.manage";
const H = Object.fromEntries(DEV_HOSPITALS.map((h) => [h.code, deterministicUuid(`hospital:${h.code}`)])) as Record<"LRH" | "KTH" | "MMC", string>;
const PESHAWAR = deterministicUuid("district:PSH");

let db: Client;
let sql: SqlDb;
let runner: TxRunner;
let authz: Authorizer;
const roles: Record<string, string> = {};
let superId: string;
let adminLrh: string;
let plainId: string;

const newUser = async () => {
  const userId = id();
  await db.query(`INSERT INTO "GlobalUser"("userId","fullName","accountStatus","updatedAt") VALUES ($1,'Synthetic User','ACTIVE',now())`, [userId]);
  return userId;
};
const newRole = async (code: string, perms: string[]) => {
  const roleId = id();
  await db.query(`INSERT INTO "Role"("roleId","roleCode","name","description","updatedAt") VALUES ($1,$2,$2,'test',now())`, [roleId, code]);
  for (const perm of perms) {
    await db.query(
      `INSERT INTO "Permission"("permissionId","permissionCode","resourceCode","actionCode","description","updatedAt") VALUES ($1,$2,'x','y','t',now()) ON CONFLICT ("permissionCode") DO NOTHING`,
      [id(), perm],
    );
    await db.query(
      `INSERT INTO "RolePermission"("rolePermissionId","roleId","permissionId","effect","updatedAt") SELECT $1,$2,"permissionId",'ALLOW',now() FROM "Permission" WHERE "permissionCode"=$3`,
      [id(), roleId, perm],
    );
  }
  roles[code] = roleId;
};
const give = async (userId: string, roleCode: string, scope: ScopeRef) => {
  await db.query(
    `INSERT INTO "UserRoleAssignment"("userRoleAssignmentId","userId","roleId","scopeType","districtId","hospitalId","validFrom","assignedByUserId","status","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,'2026-01-01T00:00:00Z',$7,'ACTIVE',now())`,
    [id(), userId, roles[roleCode], scope.type, scope.type === "DISTRICT" ? scope.districtId : null, scope.type === "HOSPITAL" ? scope.hospitalId : null, superId],
  );
};
const sv = async (userId: string) => BigInt((await db.query(`SELECT "sessionVersion" FROM "GlobalUser" WHERE "userId"=$1`, [userId])).rows[0].sessionVersion);
const ctxFor = async (userId: string, activeHospitalId: string | null = null): Promise<RequestContext> => ({
  principal: { kind: "USER", userId, sessionVersion: await sv(userId) },
  activeHospitalId,
  correlationId: id(),
});
const count = async (table: string, where = "true", params: unknown[] = []) =>
  Number((await db.query(`SELECT count(*)::int n FROM "${table}" WHERE ${where}`, params)).rows[0].n);
const deps = () => ({ db: runner, authorizer: authz, now: () => NOW });
const hospital = (key: keyof typeof H): { type: "HOSPITAL"; hospitalId: string } => ({ type: "HOSPITAL", hospitalId: H[key] });

beforeAll(async () => {
  db = await resetAndMigrate();
  await seedDevHospitals(db);
  sql = {
    $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0,
    $queryRawUnsafe: (async (q: string, ...v: unknown[]) => (await db.query(q, v)).rows) as SqlDb["$queryRawUnsafe"],
  };
  runner = {
    async transaction(fn) {
      await db.query("BEGIN");
      try {
        const r = await fn(sql);
        await db.query("COMMIT");
        return r;
      } catch (e) {
        await db.query("ROLLBACK");
        throw e;
      }
    },
  };
  authz = createAuthorizer({ db: sql, now: () => NOW });
  await newRole("PROVINCIAL_SUPER_ADMIN", [MANAGE, REVOKE]);
  await newRole("HOSPITAL_ADMIN", [MANAGE, REVOKE]);
  await newRole("NURSE_WARD_ER_OT", []);
  superId = await newUser();
  adminLrh = await newUser();
  plainId = await newUser();
  await give(superId, "PROVINCIAL_SUPER_ADMIN", { type: "PROVINCE" });
  await give(adminLrh, "HOSPITAL_ADMIN", hospital("LRH"));
});
afterAll(async () => {
  await db.end();
});

describe("reason codes and manifest", () => {
  it("reason codes fit AuditEvent.reasonCode (40 characters)", () => {
    expect(validateReasonCode("A".repeat(40))).toBe("A".repeat(40));
    expect(() => validateReasonCode("A".repeat(41))).toThrow(ValidationError);
  });
  it("M01 declares session.revoked", () => {
    expect(manifest.publishedEvents).toContain(SESSION_REVOKED);
  });
});

describe("revokeSessions", () => {
  it("ends every open session and writes audit + outbox", async () => {
    const target = await newUser();
    const old = await ctxFor(target);
    const before = await sv(target);
    await revokeSessions(deps(), await ctxFor(superId), { userId: target, scope: { type: "PROVINCE" }, reasonCode: "LOST_DEVICE" });
    expect(await sv(target)).toBe(before + 1n);
    await expect(authz.require(old, MANAGE, { type: "PROVINCE" })).rejects.toBeInstanceOf(UnauthenticatedError);

    const a = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.session.revoke'`, [target])).rows;
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ scopeType: "PROVINCE", hospitalId: null, actorUserId: superId, outcome: "SUCCESS", reasonCode: "LOST_DEVICE", resourceType: "GlobalUser" });
    const o = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1 AND "eventType"=$2`, [target, SESSION_REVOKED])).rows;
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ scopeType: "PROVINCE", hospitalId: null, status: "PENDING", aggregateType: "GlobalUser" });
  });

  it("each call ends sessions again (not a no-op)", async () => {
    const target = await newUser();
    await revokeSessions(deps(), await ctxFor(superId), { userId: target, scope: { type: "PROVINCE" } });
    await revokeSessions(deps(), await ctxFor(superId), { userId: target, scope: { type: "PROVINCE" } });
    expect(await sv(target)).toBe(3n);
    expect(await count("AuditEvent", `"resourceId"=$1 AND "actionCode"='iam.session.revoke'`, [target])).toBe(2);
  });

  it("a hospital scope reaches only people assigned at that hospital", async () => {
    const nurse = await newUser();
    await give(nurse, "NURSE_WARD_ER_OT", hospital("LRH"));
    const elsewhere = await newUser();
    await give(elsewhere, "NURSE_WARD_ER_OT", hospital("KTH"));
    const nobody = await newUser();

    await revokeSessions(deps(), await ctxFor(adminLrh, H.LRH), { userId: nurse, scope: hospital("LRH") });
    const a = (await db.query(`SELECT "scopeType","hospitalId" FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='iam.session.revoke'`, [nurse])).rows[0];
    expect(a).toEqual({ scopeType: "HOSPITAL", hospitalId: H.LRH });

    for (const t of [elsewhere, nobody, id()]) {
      await expect(revokeSessions(deps(), await ctxFor(adminLrh), { userId: t, scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await sv(elsewhere)).toBe(1n);
    await expect(revokeSessions(deps(), await ctxFor(adminLrh), { userId: nurse, scope: hospital("KTH") })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeSessions(deps(), await ctxFor(adminLrh, H.LRH), { userId: elsewhere, scope: hospital("KTH") })).rejects.toBeInstanceOf(TenantViolationError);
    await expect(revokeSessions(deps(), await ctxFor(adminLrh), { userId: nurse, scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a person holding a privileged role needs province authority, wherever the role is held", async () => {
    const peer = await newUser();
    await give(peer, "HOSPITAL_ADMIN", hospital("LRH"));
    const mixed = await newUser();
    await give(mixed, "NURSE_WARD_ER_OT", hospital("LRH"));
    await give(mixed, "HOSPITAL_ADMIN", hospital("KTH"));
    await expect(revokeSessions(deps(), await ctxFor(adminLrh), { userId: peer, scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeSessions(deps(), await ctxFor(adminLrh), { userId: mixed, scope: hospital("LRH") })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await sv(peer)).toBe(1n);
    await revokeSessions(deps(), await ctxFor(superId), { userId: peer, scope: { type: "PROVINCE" } });
    expect(await sv(peer)).toBe(2n);
  });

  it("refuses self-use, no authority, stale sessions, system callers, unknown people and bad input", async () => {
    const target = await newUser();
    const input = { userId: target, scope: { type: "PROVINCE" } as const };
    await expect(revokeSessions(deps(), await ctxFor(superId), { userId: superId, scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeSessions(deps(), await ctxFor(plainId), input)).rejects.toBeInstanceOf(ForbiddenError);
    const stale = await ctxFor(superId);
    await expect(revokeSessions(deps(), { ...stale, principal: { ...stale.principal, sessionVersion: 999n } }, input)).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(revokeSessions(deps(), systemContext(id()), input)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(revokeSessions(deps(), await ctxFor(superId), { userId: id(), scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(NotFoundError);
    await expect(revokeSessions(deps(), await ctxFor(superId), { userId: "nope", scope: { type: "PROVINCE" } })).rejects.toBeInstanceOf(ValidationError);
    await expect(revokeSessions(deps(), await ctxFor(superId), { userId: target, scope: { type: "DISTRICT", districtId: PESHAWAR } as never })).rejects.toBeInstanceOf(ValidationError);
    await expect(revokeSessions(deps(), await ctxFor(superId), { ...input, reasonCode: "has space" })).rejects.toBeInstanceOf(ValidationError);
    expect(await sv(target)).toBe(1n);
  });

  it("rolls back the bump when the outbox write fails", async () => {
    const target = await newUser();
    const failing: TxRunner = {
      transaction: (fn) =>
        runner.transaction((tx) =>
          fn({
            $queryRawUnsafe: tx.$queryRawUnsafe,
            $executeRawUnsafe: async (q, ...v) => {
              if (q.includes('INTO "OutboxEvent"')) throw new Error("outbox down");
              return tx.$executeRawUnsafe(q, ...v);
            },
          }),
        ),
    };
    await expect(revokeSessions({ ...deps(), db: failing }, await ctxFor(superId), { userId: target, scope: { type: "PROVINCE" } })).rejects.toThrow("outbox down");
    expect(await sv(target)).toBe(1n);
    expect(await count("AuditEvent", `"resourceId"=$1`, [target])).toBe(0);
  });
});

describe("listSecurityEvents", () => {
  let person: string;
  beforeAll(async () => {
    person = await newUser();
    const other = await newUser();
    await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") });
    await assignRole(deps(), await ctxFor(superId), { userId: person, roleCode: "NURSE_WARD_ER_OT", scope: hospital("KTH") });
    await assignRole(deps(), await ctxFor(superId), { userId: other, roleCode: "NURSE_WARD_ER_OT", scope: hospital("LRH") });
    await revokeSessions(deps(), await ctxFor(superId), { userId: person, scope: { type: "PROVINCE" } });
    await runner.transaction((tx) =>
      recordCommandEffects(tx, { principal: { kind: "USER", userId: person, sessionVersion: 1n }, activeHospitalId: null, correlationId: id() }, {
        audit: { scopeType: "SYSTEM", actionCode: "iam.staff.logout", resourceType: "GlobalUser", resourceId: person, outcome: "SUCCESS" },
      }),
    );
    await runner.transaction((tx) =>
      recordCommandEffects(tx, systemContext(id()), { audit: { scopeType: "PROVINCE", actionCode: "hospital.created", resourceType: "GlobalUser", resourceId: person, outcome: "SUCCESS" } }),
    );
  });

  it("province authority sees the person's iam events only, newest first, without change summaries", async () => {
    const ev = await listSecurityEvents(deps(), await ctxFor(superId), person, { type: "PROVINCE" });
    expect(ev.map((e) => e.actionCode).sort(compareAsText)).toEqual(["iam.role.assign", "iam.role.assign", "iam.session.revoke", "iam.staff.logout"]);
    const times = ev.map((e) => e.occurredAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(ev.every((e) => !("changeSummary" in e))).toBe(true);
    expect(ev.every((e) => e.actionCode.startsWith("iam."))).toBe(true);
  });

  it("a hospital scope sees only events recorded for that hospital", async () => {
    const ev = await listSecurityEvents(deps(), await ctxFor(adminLrh, H.LRH), person, hospital("LRH"));
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ actionCode: "iam.role.assign", scopeType: "HOSPITAL", hospitalId: H.LRH });
  });

  it("honours the limit and rejects a bad one", async () => {
    expect(await listSecurityEvents(deps(), await ctxFor(superId), person, { type: "PROVINCE" }, { limit: 2 })).toHaveLength(2);
    for (const limit of [0, 1.5, MAX_SECURITY_EVENT_LIMIT + 1]) {
      await expect(listSecurityEvents(deps(), await ctxFor(superId), person, { type: "PROVINCE" }, { limit })).rejects.toBeInstanceOf(ValidationError);
    }
  });

  it("refuses callers without authority at the scope, and gives an empty list for an unknown person", async () => {
    await expect(listSecurityEvents(deps(), await ctxFor(adminLrh), person, hospital("KTH"))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listSecurityEvents(deps(), await ctxFor(adminLrh), person, { type: "PROVINCE" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listSecurityEvents(deps(), await ctxFor(plainId), person, hospital("LRH"))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listSecurityEvents(deps(), await ctxFor(superId), "nope", { type: "PROVINCE" })).rejects.toBeInstanceOf(ValidationError);
    expect(await listSecurityEvents(deps(), await ctxFor(superId), id(), { type: "PROVINCE" })).toEqual([]);
  });
});
