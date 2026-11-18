// PD-1 (D-64): AuditEvent.actorPatientId / ipAddress / userAgent (PM V1.2 s.9). Needs Postgres: rebuilds the test database from empty.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { id, resetAndMigrate } from "./helpers";

let db: Client;
beforeAll(async () => { db = await resetAndMigrate(); });
afterAll(async () => { await db.end(); });

const bytes = (n: number, fill = 1) => Buffer.alloc(n, fill);
const rejects = async (p: Promise<unknown>, name: string) => {
  let msg = "";
  try { await p; } catch (e) { msg = String((e as Error).message); }
  expect(msg, "expected the database to refuse this").toContain(name);
};
const patient = async () => {
  const patientId = id();
  await db.query(`INSERT INTO "Patient"("patientId","fullName","phoneLookupHash","identityStatus","recordStatus","portalStatus","updatedAt") VALUES ($1,'Synthetic Patient',$2,'PENDING','ACTIVE','PENDING',now())`, [patientId, bytes(32, 9)]);
  return patientId;
};
const audit = (actor: string, patientId: string | null, extra: { ip?: string; ua?: string } = {}) =>
  db.query(
    `INSERT INTO "AuditEvent"("auditEventId","occurredAt","actorType","actorPatientId","ipAddress","userAgent","scopeType","actionCode","resourceType","outcome","eventHash","updatedAt")
     VALUES ($1,now(),$2,$3,$4,$5,'PATIENT','patient.login','Patient','SUCCESS',$6,now())`,
    [id(), actor, patientId, extra.ip ?? null, extra.ua ?? null, bytes(32)],
  );

describe("AuditEvent patient fields (D-64)", () => {
  it("a PATIENT event stores the patient id, the IP and the user agent; older-style rows without them stay valid", async () => {
    const p = await patient();
    await audit("PATIENT", p, { ip: "203.0.113.9", ua: "TestAgent/1.0" });
    await audit("PATIENT", null);
    const r = await db.query(`SELECT "ipAddress","userAgent" FROM "AuditEvent" WHERE "actorPatientId" = $1`, [p]);
    expect(r.rows).toEqual([{ ipAddress: "203.0.113.9", userAgent: "TestAgent/1.0" }]);
  });
  it("actorPatientId is refused on an event whose actor is not a patient", async () => {
    await rejects(audit("SYSTEM", await patient()), "ck_audit_event_actor_patient");
  });
  it("actorPatientId must be a real Patient", async () => {
    await rejects(audit("PATIENT", id()), "AuditEvent_actorPatientId_fkey");
  });
  it("column sizes are enforced (ip 64, user agent 256)", async () => {
    const p = await patient();
    await rejects(audit("PATIENT", p, { ip: "x".repeat(65) }), "value too long");
    await rejects(audit("PATIENT", p, { ua: "x".repeat(257) }), "value too long");
  });
  it("the audit table stays append-only", async () => {
    const p = await patient();
    await audit("PATIENT", p);
    await rejects(db.query(`UPDATE "AuditEvent" SET "ipAddress" = '1.1.1.1' WHERE "actorPatientId" = $1`, [p]), "append-only");
  });
});
