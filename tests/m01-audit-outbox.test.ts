import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate, seed } from "./helpers";
import {
  canonicalJson,
  hashAuditEvent,
  recordCommandEffects,
  writeAudit,
  writeOutbox,
  type SqlTx,
} from "../src/shared/audit-outbox";
import { ValidationError } from "../src/shared/errors";
import type { RequestContext } from "../src/shared/request-context";

let db: Client;
let s: Awaited<ReturnType<typeof seed>>;
let tx: SqlTx;
let ctx: RequestContext;

beforeAll(async () => {
  db = await resetAndMigrate();
  s = await seed(db);
  tx = { $executeRawUnsafe: async (q, ...v) => (await db.query(q, v as unknown[])).rowCount ?? 0 };
  ctx = {
    principal: { kind: "USER", userId: s.adminId, sessionVersion: 1n },
    activeHospitalId: s.hospitalA,
    correlationId: id(),
  };
});
afterAll(async () => {
  await db.end();
});

const count = async (table: string, where = "true", params: unknown[] = []) =>
  Number((await db.query(`SELECT count(*)::int AS n FROM "${table}" WHERE ${where}`, params)).rows[0].n);

const baseAudit = { scopeType: "HOSPITAL", actionCode: "test.action", resourceType: "Hospital", outcome: "SUCCESS" } as const;
const baseOutbox = { scopeType: "HOSPITAL", aggregateType: "Hospital", aggregateId: "", eventType: "test.happened", payload: { a: 1 } } as const;

describe("writeAudit", () => {
  it("inserts an event with actor, correlation id and a 32-byte hash", async () => {
    const { auditEventId } = await writeAudit(tx, ctx, { ...baseAudit, resourceId: s.hospitalA, changeSummary: { field: "name" } });
    const row = (await db.query(`SELECT * FROM "AuditEvent" WHERE "auditEventId"=$1`, [auditEventId])).rows[0];
    expect(row.actorUserId).toBe(s.adminId);
    expect(row.actorType).toBe("USER");
    expect(row.correlationId).toBe(ctx.correlationId);
    expect(row.hospitalId).toBe(s.hospitalA); // defaulted from the active hospital
    expect(row.previousHash).toBeNull();
    expect((row.eventHash as Buffer).length).toBe(32);
  });

  it("records SYSTEM actors without a user id", async () => {
    const sys: RequestContext = { principal: { kind: "SYSTEM", userId: null, sessionVersion: null }, activeHospitalId: null, correlationId: id() };
    const { auditEventId } = await writeAudit(tx, sys, { ...baseAudit, scopeType: "SYSTEM" });
    const row = (await db.query(`SELECT "actorUserId","actorType","hospitalId" FROM "AuditEvent" WHERE "auditEventId"=$1`, [auditEventId])).rows[0];
    expect(row).toEqual({ actorUserId: null, actorType: "SYSTEM", hospitalId: null });
  });

  it("refuses HOSPITAL scope with no hospital (helper error and DB CHECK)", async () => {
    const noHospital: RequestContext = { ...ctx, activeHospitalId: null };
    await expect(writeAudit(tx, noHospital, baseAudit)).rejects.toThrow(ValidationError);
    await expect(
      db.query(
        `INSERT INTO "AuditEvent"("auditEventId","occurredAt","actorType","scopeType","actionCode","resourceType","outcome","eventHash","updatedAt")
         VALUES ($1,now(),'USER','HOSPITAL','x','y','SUCCESS','\\x00',now())`,
        [id()],
      ),
    ).rejects.toThrow(/ck_audit_event_scope_columns/);
  });

  it("rejects secret-like keys anywhere in the change summary", async () => {
    await expect(writeAudit(tx, ctx, { ...baseAudit, changeSummary: { passwordHash: "x" } })).rejects.toThrow(ValidationError);
    await expect(writeAudit(tx, ctx, { ...baseAudit, changeSummary: { after: { otp: "123456" } } })).rejects.toThrow(ValidationError);
  });

  it("rejects an unknown actor (FK) and bad enum values (CHECK)", async () => {
    const ghost: RequestContext = { ...ctx, principal: { kind: "USER", userId: id(), sessionVersion: 1n } };
    await expect(writeAudit(tx, ghost, baseAudit)).rejects.toThrow(/AuditEvent_actorUserId_fkey/);
    await expect(writeAudit(tx, ctx, { ...baseAudit, outcome: "MAYBE" as never })).rejects.toThrow(/ck_audit_event_outcome/);
    await expect(writeAudit(tx, ctx, { ...baseAudit, scopeType: "GALAXY" as never, hospitalId: null })).rejects.toThrow(
      /ck_audit_event_scope_columns/,
    );
  });

  it("is append-only: UPDATE and DELETE are rejected", async () => {
    const { auditEventId } = await writeAudit(tx, ctx, baseAudit);
    await expect(db.query(`UPDATE "AuditEvent" SET "outcome"='FAILURE' WHERE "auditEventId"=$1`, [auditEventId])).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM "AuditEvent" WHERE "auditEventId"=$1`, [auditEventId])).rejects.toThrow(/append-only/);
  });
});

describe("hashing", () => {
  it("is independent of object key order and sensitive to content", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
    const h1 = hashAuditEvent({ a: 1, b: 2 }, null);
    expect(hashAuditEvent({ b: 2, a: 1 }, null).equals(h1)).toBe(true);
    expect(hashAuditEvent({ a: 1, b: 3 }, null).equals(h1)).toBe(false);
    expect(hashAuditEvent({ a: 1, b: 2 }, Buffer.from("aa", "hex")).equals(h1)).toBe(false);
  });
});

describe("writeOutbox", () => {
  it("inserts a PENDING event with attemptCount 0", async () => {
    const { outboxEventId } = await writeOutbox(tx, ctx, { ...baseOutbox, aggregateId: s.hospitalA });
    const row = (await db.query(`SELECT * FROM "OutboxEvent" WHERE "outboxEventId"=$1`, [outboxEventId])).rows[0];
    expect(row).toMatchObject({ status: "PENDING", attemptCount: 0, eventVersion: 1, hospitalId: s.hospitalA, payload: { a: 1 } });
  });

  it("deduplicates on idempotencyKey", async () => {
    const key = id();
    await writeOutbox(tx, ctx, { ...baseOutbox, aggregateId: s.hospitalA, idempotencyKey: key });
    await expect(writeOutbox(tx, ctx, { ...baseOutbox, aggregateId: s.hospitalA, idempotencyKey: key })).rejects.toThrow(
      /OutboxEvent_idempotencyKey_key/,
    );
  });

  it("enforces the scope/hospital pairing (helper error and DB CHECK)", async () => {
    await expect(writeOutbox(tx, ctx, { ...baseOutbox, scopeType: "PROVINCE", hospitalId: s.hospitalA, aggregateId: id() })).rejects.toThrow(ValidationError);
    await expect(writeOutbox(tx, { ...ctx, activeHospitalId: null }, { ...baseOutbox, aggregateId: id() })).rejects.toThrow(ValidationError);
    const raw = (scope: string, hospital: string | null) =>
      db.query(
        `INSERT INTO "OutboxEvent"("outboxEventId","scopeType","hospitalId","aggregateType","aggregateId","eventType","eventVersion","payload","idempotencyKey","status","updatedAt")
         VALUES ($1,$2,$3,'A',$4,'e',1,'{}',$5,'PENDING',now())`,
        [id(), scope, hospital, id(), id()],
      );
    await expect(raw("PROVINCE", s.hospitalA)).rejects.toThrow(/ck_outbox_event_scope_columns/);
    await expect(raw("HOSPITAL", null)).rejects.toThrow(/ck_outbox_event_scope_columns/);
    await raw("PROVINCE", null);
  });

  it("rejects an unknown status", async () => {
    await expect(
      db.query(
        `INSERT INTO "OutboxEvent"("outboxEventId","scopeType","aggregateType","aggregateId","eventType","eventVersion","payload","idempotencyKey","status","updatedAt")
         VALUES ($1,'PROVINCE','A',$2,'e',1,'{}',$3,'DONE',now())`,
        [id(), id(), id()],
      ),
    ).rejects.toThrow(/ck_outbox_event_status/);
  });
});

describe("recordCommandEffects", () => {
  const run = (corr: string) =>
    recordCommandEffects(tx, { ...ctx, correlationId: corr }, {
      audit: baseAudit,
      outbox: { ...baseOutbox, aggregateId: s.hospitalA },
    });

  it("commits audit and outbox together", async () => {
    const corr = id();
    await db.query("BEGIN");
    const r = await run(corr);
    await db.query("COMMIT");
    expect(r.outboxEventId).not.toBeNull();
    expect(await count("AuditEvent", `"correlationId"=$1`, [corr])).toBe(1);
  });

  it("rolls both back with the business transaction", async () => {
    const corr = id();
    const outboxBefore = await count("OutboxEvent");
    await db.query("BEGIN");
    await run(corr);
    await db.query("ROLLBACK");
    expect(await count("AuditEvent", `"correlationId"=$1`, [corr])).toBe(0);
    expect(await count("OutboxEvent")).toBe(outboxBefore);
  });

  it("works without an outbox event", async () => {
    const r = await recordCommandEffects(tx, ctx, { audit: baseAudit });
    expect(r.outboxEventId).toBeNull();
  });
});
