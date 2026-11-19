import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed, TEST_URL } from "./helpers";
import { createPrisma, createTxRunner } from "../src/shared/db";
import { recordCommandEffects } from "../src/shared/audit-outbox";
import { seedAccessCatalogue } from "../src/modules/identity-access";
import type { RequestContext } from "../src/shared/request-context";

// Proves D-18 against a real Prisma interactive-transaction client (not the thin pg adapter other tests use).
let db: Client;
let prisma: ReturnType<typeof createPrisma>;
let runner: ReturnType<typeof createTxRunner>;
let s: Awaited<ReturnType<typeof seed>>;
const ctxFor = (): RequestContext => ({
  principal: { kind: "USER", userId: s.adminId, sessionVersion: 1n },
  activeHospitalId: s.hospitalA,
  correlationId: id(),
});

beforeAll(async () => {
  db = await resetAndMigrate();
  s = await seed(db);
  prisma = createPrisma(TEST_URL);
  runner = createTxRunner(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
  await db.end();
});

const count = async (sql: string, params: unknown[] = []) => Number((await db.query(sql, params)).rows[0].n);
const audit = (resourceId: string) =>
  ({ scopeType: "HOSPITAL", actionCode: "test.action", resourceType: "Hospital", resourceId, outcome: "SUCCESS", changeSummary: { field: "name" } }) as const;
const outbox = (eventType: string) =>
  ({ scopeType: "HOSPITAL", aggregateType: "Hospital", aggregateId: s.hospitalA, eventType, payload: { a: 1 } }) as const;

describe("Prisma transaction client as SqlDb", () => {
  it("commits audit and outbox rows together, with bytea and jsonb values intact", async () => {
    const ctx = ctxFor();
    const r = await runner.transaction((tx) =>
      recordCommandEffects(tx, ctx, { audit: audit(s.hospitalA), outbox: outbox("commit.test") }),
    );
    const a = (await db.query(`SELECT "eventHash","correlationId" FROM "AuditEvent" WHERE "auditEventId"=$1`, [r.auditEventId])).rows[0];
    expect((a.eventHash as Buffer).length).toBe(32);
    expect(a.correlationId).toBe(ctx.correlationId);
    const o = (await db.query(`SELECT payload->>'a' AS a FROM "OutboxEvent" WHERE "outboxEventId"=$1`, [r.outboxEventId])).rows[0];
    expect(o.a).toBe("1");
  });

  it("rolls back audit and outbox rows when the callback throws", async () => {
    const ctx = ctxFor();
    await expect(
      runner.transaction(async (tx) => {
        await recordCommandEffects(tx, ctx, { audit: audit(s.hospitalA), outbox: outbox("rollback.test") });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await count(`SELECT count(*)::int AS n FROM "AuditEvent" WHERE "correlationId"=$1`, [ctx.correlationId])).toBe(0);
    expect(await count(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "eventType"='rollback.test'`)).toBe(0);
  });

  it("$queryRawUnsafe returns rows through the runner", async () => {
    const rows = await runner.transaction((tx) => tx.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "Hospital"`));
    expect(rows[0]!.n).toBe(2);
  });

  it("seedAccessCatalogue runs on Prisma's transaction client and is idempotent", async () => {
    for (let i = 0; i < 2; i++) await runner.transaction((tx) => seedAccessCatalogue(tx));
    expect(await count(`SELECT count(*)::int AS n FROM "Role"`)).toBe(23);
    expect(await count(`SELECT count(*)::int AS n FROM "Permission"`)).toBe(60);
    expect(await count(`SELECT count(*)::int AS n FROM "RolePermission"`)).toBe(70);
  });
});
