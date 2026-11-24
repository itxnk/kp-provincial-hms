import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import type { Authorizer, ScopeRef } from "../src/shared/authorization";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";
import type { SqlDb, TxRunner } from "../src/shared/sql";
import { changeHospitalStatus, createHospital, getHospitalBySlug, updateHospitalProfile } from "../src/modules/hospital-registry";
import { canMove, HOSPITAL_STATUSES, isActivation, permissionForMove } from "../src/modules/hospital-registry/domain/status";
import { validateHospitalCode, validateSlug, validateTier } from "../src/modules/hospital-registry/domain/hospital-rules";

let db: Client;
let s: Awaited<ReturnType<typeof seed>>;
let sql: SqlDb;
let runner: TxRunner;
let ctx: RequestContext;

interface Call {
  permission: string;
  scope: ScopeRef;
}
const calls: Call[] = [];
let denyAll = false;
const authorizer: Authorizer = {
  async require(_ctx, permission, scope) {
    calls.push({ permission, scope });
    if (denyAll) throw new ForbiddenError("denied by test");
  },
};
const deps = () => ({ db: runner, authorizer });

beforeAll(async () => {
  db = await resetAndMigrate();
  s = await seed(db);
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
  ctx = { principal: { kind: "USER", userId: s.adminId, sessionVersion: 1n }, activeHospitalId: null, correlationId: id() };
});
afterAll(async () => {
  await db.end();
});

const count = async (table: string, where = "true", params: unknown[] = []) =>
  Number((await db.query(`SELECT count(*)::int n FROM "${table}" WHERE ${where}`, params)).rows[0].n);
const newHospital = (over: Record<string, unknown> = {}) => ({
  hospitalCode: `H-${id().slice(0, 8)}`,
  slug: `h-${id().slice(0, 8)}`,
  name: "Test Hospital",
  tier: "DHQ",
  districtId: s.districtA,
  ...over,
});

describe("domain rules", () => {
  it("validates slugs", () => {
    expect(validateSlug("  Lady-Reading  ")).toBe("lady-reading");
    for (const bad of ["ab", "1abc", "-abc", "abc-", "a--b", "has space", "UPPER_case", "x".repeat(81)]) expect(() => validateSlug(bad), bad).toThrow(ValidationError);
  });
  it("validates code and tier", () => {
    expect(validateHospitalCode(" LRH-1 ")).toBe("LRH-1");
    expect(() => validateHospitalCode("has space")).toThrow(ValidationError);
    expect(() => validateHospitalCode("")).toThrow(ValidationError);
    expect(validateTier("THQ")).toBe("THQ");
    expect(() => validateTier("PRIVATE")).toThrow(ValidationError);
  });
  it("allows only the defined status moves and never activates through changeHospitalStatus", () => {
    expect(canMove("DRAFT", "CONFIGURING")).toBe(true);
    expect(canMove("TESTING", "CONFIGURING")).toBe(true);
    expect(canMove("DRAFT", "TESTING")).toBe(false);
    expect(canMove("ACTIVE", "ACTIVE")).toBe(false);
    expect(canMove("RETIRED", "DRAFT")).toBe(false);
    expect(canMove("SUSPENDED", "ACTIVE")).toBe(false);
    expect(isActivation("READY_FOR_APPROVAL", "ACTIVE")).toBe(true);
    for (const from of HOSPITAL_STATUSES) expect(canMove(from, "ACTIVE"), `${from}->ACTIVE`).toBe(false);
  });
  it("maps moves to permissions", () => {
    expect(permissionForMove("CONFIGURING")).toBe("hospital.onboarding.manage");
    expect(permissionForMove("SUSPENDED")).toBe("hospital.registry.update");
    expect(permissionForMove("RETIRED")).toBe("hospital.registry.update");
  });
});

describe("createHospital", () => {
  it("creates a DRAFT hospital with audit and outbox, authorizing at province scope", async () => {
    calls.length = 0;
    const input = newHospital({ slug: "  Mardan-Medical  ", address: { city: "Mardan" } });
    const { hospitalId } = await createHospital(deps(), ctx, input);
    expect(calls).toEqual([{ permission: "hospital.registry.create", scope: { type: "PROVINCE" } }]);
    const row = (await db.query(`SELECT * FROM "Hospital" WHERE "hospitalId"=$1`, [hospitalId])).rows[0];
    expect(row).toMatchObject({ slug: "mardan-medical", status: "DRAFT", tier: "DHQ", address: { city: "Mardan" } });
    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1`, [hospitalId])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actionCode: "hospital.created", outcome: "SUCCESS", hospitalId, actorUserId: s.adminId, correlationId: ctx.correlationId });
    const outbox = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "aggregateId"=$1`, [hospitalId])).rows;
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ eventType: "hospital.created", status: "PENDING", hospitalId });
  });

  it("writes nothing when the caller is not permitted", async () => {
    const before = [await count("Hospital"), await count("AuditEvent"), await count("OutboxEvent")];
    denyAll = true;
    try {
      await expect(createHospital(deps(), ctx, newHospital())).rejects.toThrow(ForbiddenError);
    } finally {
      denyAll = false;
    }
    expect([await count("Hospital"), await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });

  it("rejects a duplicate slug or code and leaves no partial audit/outbox rows", async () => {
    const first = newHospital();
    await createHospital(deps(), ctx, first);
    const before = [await count("Hospital"), await count("AuditEvent"), await count("OutboxEvent")];
    await expect(createHospital(deps(), ctx, newHospital({ slug: first.slug.toUpperCase() }))).rejects.toThrow(ConflictError);
    await expect(createHospital(deps(), ctx, newHospital({ hospitalCode: first.hospitalCode }))).rejects.toThrow(ConflictError);
    expect([await count("Hospital"), await count("AuditEvent"), await count("OutboxEvent")]).toEqual(before);
  });

  it("rejects an unknown district and invalid input without writing", async () => {
    const before = await count("Hospital");
    await expect(createHospital(deps(), ctx, newHospital({ districtId: id() }))).rejects.toThrow(NotFoundError);
    await expect(createHospital(deps(), ctx, newHospital({ tier: "PRIVATE" }))).rejects.toThrow(ValidationError);
    await expect(createHospital(deps(), ctx, newHospital({ slug: "Bad Slug" }))).rejects.toThrow(ValidationError);
    await expect(createHospital(deps(), ctx, newHospital({ name: "   " }))).rejects.toThrow(ValidationError);
    expect(await count("Hospital")).toBe(before);
  });
});

describe("updateHospitalProfile", () => {
  it("updates changed fields, authorizes at hospital scope and audits before/after", async () => {
    calls.length = 0;
    const r = await updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, name: "Lady Reading Hospital", tier: "TERTIARY" });
    expect(calls).toEqual([{ permission: "hospital.registry.update", scope: { type: "HOSPITAL", hospitalId: s.hospitalA } }]);
    expect(r.changed).toEqual(["name"]); // tier was already TERTIARY
    const audit = (await db.query(`SELECT * FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='hospital.profile.updated'`, [s.hospitalA])).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0].changeSummary).toEqual({ changes: { name: { from: "LRH", to: "Lady Reading Hospital" } } });
  });

  it("does nothing, and audits nothing, when nothing changed", async () => {
    const before = await count("AuditEvent");
    const r = await updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, name: "Lady Reading Hospital" });
    expect(r.changed).toEqual([]);
    expect(await count("AuditEvent")).toBe(before);
  });

  it("does not touch another hospital", async () => {
    await updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, address: { city: "Peshawar" } });
    const b = (await db.query(`SELECT "name","address" FROM "Hospital" WHERE "hospitalId"=$1`, [s.hospitalB])).rows[0];
    expect(b).toEqual({ name: "KTH", address: null });
  });

  it("rejects unknown hospital, unknown district and invalid values", async () => {
    await expect(updateHospitalProfile(deps(), ctx, { hospitalId: id(), name: "X" })).rejects.toThrow(NotFoundError);
    await expect(updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, districtId: id() })).rejects.toThrow(NotFoundError);
    await expect(updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, tier: "NOPE" })).rejects.toThrow(ValidationError);
  });

  it("is forbidden when the authorizer denies", async () => {
    denyAll = true;
    try {
      await expect(updateHospitalProfile(deps(), ctx, { hospitalId: s.hospitalA, name: "Nope" })).rejects.toThrow(ForbiddenError);
    } finally {
      denyAll = false;
    }
  });
});

describe("changeHospitalStatus", () => {
  it("walks the onboarding path with the onboarding permission", async () => {
    const { hospitalId } = await createHospital(deps(), ctx, newHospital());
    calls.length = 0;
    for (const to of ["CONFIGURING", "TESTING", "READY_FOR_APPROVAL"]) await changeHospitalStatus(deps(), ctx, { hospitalId, to });
    expect(calls.map((c) => c.permission)).toEqual(Array(3).fill("hospital.onboarding.manage"));
    expect((await db.query(`SELECT "status" FROM "Hospital" WHERE "hospitalId"=$1`, [hospitalId])).rows[0].status).toBe("READY_FOR_APPROVAL");
    expect(await count("AuditEvent", `"resourceId"=$1 AND "actionCode"='hospital.status.changed'`, [hospitalId])).toBe(3);
  });

  it("refuses activation and invalid jumps", async () => {
    const { hospitalId } = await createHospital(deps(), ctx, newHospital());
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId, to: "ACTIVE" })).rejects.toThrow(ConflictError);
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId, to: "TESTING" })).rejects.toThrow(ConflictError);
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId, to: "BOGUS" })).rejects.toThrow(ValidationError);
    for (const to of ["CONFIGURING", "TESTING", "READY_FOR_APPROVAL"]) await changeHospitalStatus(deps(), ctx, { hospitalId, to });
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId, to: "ACTIVE" })).rejects.toThrow(/go-live checklist/);
    expect((await db.query(`SELECT "status" FROM "Hospital" WHERE "hospitalId"=$1`, [hospitalId])).rows[0].status).toBe("READY_FOR_APPROVAL");
  });

  it("suspends an active hospital with the registry permission, a reason and an outbox event", async () => {
    await db.query(`UPDATE "Hospital" SET "status"='ACTIVE' WHERE "hospitalId"=$1`, [s.hospitalB]);
    calls.length = 0;
    const r = await changeHospitalStatus(deps(), ctx, { hospitalId: s.hospitalB, to: "SUSPENDED", reasonCode: "SAFETY_REVIEW" });
    expect(r).toEqual({ from: "ACTIVE", to: "SUSPENDED" });
    expect(calls[0]).toEqual({ permission: "hospital.registry.update", scope: { type: "HOSPITAL", hospitalId: s.hospitalB } });
    const audit = (await db.query(`SELECT "reasonCode","changeSummary" FROM "AuditEvent" WHERE "resourceId"=$1 AND "actionCode"='hospital.status.changed'`, [s.hospitalB])).rows[0];
    expect(audit).toEqual({ reasonCode: "SAFETY_REVIEW", changeSummary: { from: "ACTIVE", to: "SUSPENDED" } });
    expect(await count("OutboxEvent", `"aggregateId"=$1 AND "eventType"='hospital.suspended'`, [s.hospitalB])).toBe(1);
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId: s.hospitalB, to: "ACTIVE" })).rejects.toThrow(ConflictError); // un-suspend not defined
  });

  it("retires a hospital, after which it is locked", async () => {
    const { hospitalId } = await createHospital(deps(), ctx, newHospital());
    await changeHospitalStatus(deps(), ctx, { hospitalId, to: "RETIRED" });
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId, to: "CONFIGURING" })).rejects.toThrow(ConflictError);
    await expect(updateHospitalProfile(deps(), ctx, { hospitalId, name: "Zombie" })).rejects.toThrow(ConflictError);
  });

  it("is not found for an unknown hospital and forbidden when denied", async () => {
    await expect(changeHospitalStatus(deps(), ctx, { hospitalId: id(), to: "CONFIGURING" })).rejects.toThrow(NotFoundError);
    denyAll = true;
    try {
      await expect(changeHospitalStatus(deps(), ctx, { hospitalId: s.hospitalA, to: "CONFIGURING" })).rejects.toThrow(ForbiddenError);
    } finally {
      denyAll = false;
    }
    expect((await db.query(`SELECT "status" FROM "Hospital" WHERE "hospitalId"=$1`, [s.hospitalA])).rows[0].status).toBe("DRAFT");
  });
});

describe("getHospitalBySlug", () => {
  it("finds a hospital case-insensitively and returns minimal data", async () => {
    const h = await getHospitalBySlug(sql, "  LRH ");
    expect(h).toEqual({ hospitalId: s.hospitalA, slug: "lrh", name: "Lady Reading Hospital", tier: "TERTIARY", districtId: s.districtA, status: "DRAFT" });
    expect(h).not.toHaveProperty("address");
  });
  it("returns null for an unknown slug", async () => {
    expect(await getHospitalBySlug(sql, "no-such-hospital")).toBeNull();
  });
});
