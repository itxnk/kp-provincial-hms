import { createHash, randomUUID } from "node:crypto";
import { compareCodeUnits } from "./compare";
import { ValidationError } from "./errors";
import type { SqlTx } from "./sql";
import type { RequestContext } from "./request-context";

export type { SqlTx } from "./sql";

export type AuditScope = "PROVINCE" | "DISTRICT" | "HOSPITAL" | "PATIENT" | "SYSTEM";
export type AuditOutcome = "SUCCESS" | "DENIED" | "FAILURE";
export type OutboxScope = "PROVINCE" | "HOSPITAL";

export interface AuditInput {
  scopeType: AuditScope;
  /** Defaults to ctx.activeHospitalId for HOSPITAL scope. Required (one way or the other) for HOSPITAL scope. */
  hospitalId?: string | null;
  actionCode: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: AuditOutcome;
  reasonCode?: string | null;
  /** Minimised before/after metadata. Never secrets, never unnecessary clinical narrative. */
  changeSummary?: Record<string, unknown> | null;
  /** The acting patient (PD-1, D-64). Only valid when ctx.principal.kind is PATIENT (CHECK in SQL). */
  actorPatientId?: string | null;
}

export interface OutboxInput {
  scopeType: OutboxScope;
  /** Defaults to ctx.activeHospitalId for HOSPITAL scope; must be absent for PROVINCE scope. */
  hospitalId?: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  eventVersion?: number;
  /** Minimal payload; no unnecessary clinical detail. */
  payload: Record<string, unknown>;
  /** Supply a deterministic key for retried commands; a random one is generated otherwise. */
  idempotencyKey?: string;
}

// Keys that must never appear in an audit change summary (Data Dictionary: "never store secrets").
const FORBIDDEN_SUMMARY_KEY = /pass(word)?|secret|token|otp|credential|hash/i;

function assertNoSecrets(value: unknown, path = "changeSummary"): void {
  if (Array.isArray(value)) return value.forEach((v, i) => assertNoSecrets(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_SUMMARY_KEY.test(k)) {
        throw new ValidationError(`Audit change summary must not contain secret-like key "${k}"`, { path: `${path}.${k}` });
      }
      assertNoSecrets(v, `${path}.${k}`);
    }
  }
}

/** Deterministic JSON: object keys sorted by UTF-16 code unit (`compareCodeUnits`, the same order as the default sort), so the same event always hashes the same. Changing this order changes every stored audit hash. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort(compareCodeUnits)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

export const hashAuditEvent = (fields: Record<string, unknown>, previousHash: Buffer | null): Buffer =>
  createHash("sha256")
    .update(canonicalJson({ ...fields, previousHash: previousHash ? previousHash.toString("hex") : null }))
    .digest();

function resolveHospital(
  scopeType: string,
  explicit: string | null | undefined,
  ctx: RequestContext,
  what: string,
): string | null {
  const hospitalId = explicit !== undefined ? explicit : scopeType === "HOSPITAL" ? ctx.activeHospitalId : null;
  if (scopeType === "HOSPITAL" && !hospitalId) {
    throw new ValidationError(`${what} with HOSPITAL scope needs a hospital (none given and no active hospital)`);
  }
  return hospitalId ?? null;
}

/** Insert one AuditEvent inside the caller's transaction. */
export async function writeAudit(tx: SqlTx, ctx: RequestContext, input: AuditInput): Promise<{ auditEventId: string }> {
  if (input.changeSummary) assertNoSecrets(input.changeSummary);
  const hospitalId = resolveHospital(input.scopeType, input.hospitalId, ctx, "Audit event");

  const auditEventId = randomUUID();
  const occurredAt = new Date();
  const fields = {
    auditEventId,
    occurredAt: occurredAt.toISOString(),
    actorUserId: ctx.principal.userId,
    actorType: ctx.principal.kind,
    hospitalId,
    scopeType: input.scopeType,
    actionCode: input.actionCode,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    outcome: input.outcome,
    reasonCode: input.reasonCode ?? null,
    correlationId: ctx.correlationId,
    changeSummary: input.changeSummary ?? null,
    // PD-1: undefined when absent, so the hash of an event without them is unchanged (canonicalJson skips undefined) and old hashes still verify.
    actorPatientId: input.actorPatientId ?? undefined,
    ipAddress: ctx.client?.ipAddress ? ctx.client.ipAddress.slice(0, 64) : undefined,
    userAgent: ctx.client?.userAgent ? ctx.client.userAgent.slice(0, 256) : undefined,
  };
  // previousHash stays NULL until the hash-chain policy is decided (D-12).
  const eventHash = hashAuditEvent(fields, null);

  await tx.$executeRawUnsafe(
    `INSERT INTO "AuditEvent"("auditEventId","occurredAt","actorUserId","actorType","hospitalId","scopeType","actionCode",
       "resourceType","resourceId","outcome","reasonCode","correlationId","changeSummary","previousHash","eventHash","actorPatientId","ipAddress","userAgent","updatedAt")
     VALUES ($1::uuid,$2::timestamptz,$3::uuid,$4,$5::uuid,$6,$7,$8,$9::uuid,$10,$11,$12::uuid,$13::jsonb,NULL,$14::bytea,$15::uuid,$16,$17,now())`,
    auditEventId,
    occurredAt.toISOString(),
    fields.actorUserId,
    fields.actorType,
    hospitalId,
    fields.scopeType,
    fields.actionCode,
    fields.resourceType,
    fields.resourceId,
    fields.outcome,
    fields.reasonCode,
    fields.correlationId,
    fields.changeSummary === null ? null : JSON.stringify(fields.changeSummary),
    eventHash,
    fields.actorPatientId ?? null,
    fields.ipAddress ?? null,
    fields.userAgent ?? null,
  );
  return { auditEventId };
}

/** Insert one OutboxEvent (status PENDING) inside the caller's transaction. Delivery is M18's job, after commit. */
export async function writeOutbox(tx: SqlTx, ctx: RequestContext, input: OutboxInput): Promise<{ outboxEventId: string }> {
  if (input.scopeType === "PROVINCE" && input.hospitalId) {
    throw new ValidationError("Outbox event with PROVINCE scope must not carry a hospital");
  }
  const hospitalId = resolveHospital(input.scopeType, input.hospitalId, ctx, "Outbox event");

  const outboxEventId = randomUUID();
  await tx.$executeRawUnsafe(
    `INSERT INTO "OutboxEvent"("outboxEventId","scopeType","hospitalId","aggregateType","aggregateId","eventType","eventVersion",
       "payload","idempotencyKey","status","attemptCount","updatedAt")
     VALUES ($1::uuid,$2,$3::uuid,$4,$5::uuid,$6,$7::int,$8::jsonb,$9::uuid,'PENDING',0,now())`,
    outboxEventId,
    input.scopeType,
    hospitalId,
    input.aggregateType,
    input.aggregateId,
    input.eventType,
    input.eventVersion ?? 1,
    JSON.stringify(input.payload),
    input.idempotencyKey ?? randomUUID(),
  );
  return { outboxEventId };
}

/**
 * The tail of every write command: audit event plus (optionally) outbox event, in the caller's transaction,
 * so they commit or roll back together with the business change.
 */
export async function recordCommandEffects(
  tx: SqlTx,
  ctx: RequestContext,
  effects: { audit: AuditInput; outbox?: OutboxInput },
): Promise<{ auditEventId: string; outboxEventId: string | null }> {
  const { auditEventId } = await writeAudit(tx, ctx, effects.audit);
  const outboxEventId = effects.outbox ? (await writeOutbox(tx, ctx, effects.outbox)).outboxEventId : null;
  return { auditEventId, outboxEventId };
}
