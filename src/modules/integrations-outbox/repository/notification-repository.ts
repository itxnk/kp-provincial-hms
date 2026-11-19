// SQL for the one table M18 owns so far: Notification. Every function takes the CALLER'S transaction (SqlDb). Bound parameters only; the only text
// put into a statement is chosen from the fixed maps below, never from the request.
import type { SqlDb } from "@/shared/sql";

/** A notification as the owner sees it. `patientId` is kept on the row so a caller can re-check ownership; it is not part of the API answer. */
export interface NotificationRow {
  notificationId: string;
  patientId: string;
  templateCode: string;
  payload: Record<string, string | number | boolean>;
  readAt: string | null;
  createdAt: string;
}
export interface ListFilter {
  isRead?: boolean;
  /** createdAt >= createdFrom */
  createdFrom?: Date;
  /** createdAt < createdBefore (exclusive, so an end date can be passed as the start of the next day) */
  createdBefore?: Date;
}
export type SortField = "created_at" | "is_read";

const COLUMNS = `"notificationId","patientId","templateCode","payload","readAt","createdAt"`;
const iso = (v: unknown): string => (v instanceof Date ? v : new Date(v as string)).toISOString();
function toRow(r: Record<string, unknown>): NotificationRow {
  const p = r.payload;
  return {
    notificationId: r.notificationId as string,
    patientId: r.patientId as string,
    templateCode: r.templateCode as string,
    payload: p !== null && typeof p === "object" && !Array.isArray(p) ? (p as NotificationRow["payload"]) : {},
    readAt: r.readAt === null || r.readAt === undefined ? null : iso(r.readAt),
    createdAt: iso(r.createdAt),
  };
}

// The sort whitelist as SQL. `is_read` sorts unread first on asc (false < true). A stable tie-break keeps pages from repeating or skipping rows.
const ORDER: Record<SortField, (dir: "ASC" | "DESC") => string> = {
  created_at: (d) => `"createdAt" ${d}, "notificationId" ${d}`,
  is_read: (d) => `("readAt" IS NOT NULL) ${d}, "createdAt" DESC, "notificationId" DESC`,
};

function where(patientId: string, f: ListFilter): { sql: string; params: unknown[] } {
  const params: unknown[] = [patientId];
  let sql = `"patientId" = $1::uuid AND "channelCode" = 'IN_APP'`;
  if (f.isRead !== undefined) {
    params.push(f.isRead);
    sql += ` AND ("readAt" IS NOT NULL) = $${params.length}::boolean`;
  }
  if (f.createdFrom) {
    params.push(f.createdFrom.toISOString());
    sql += ` AND "createdAt" >= $${params.length}::timestamptz`;
  }
  if (f.createdBefore) {
    params.push(f.createdBefore.toISOString());
    sql += ` AND "createdAt" < $${params.length}::timestamptz`;
  }
  return { sql, params };
}

export async function listInAppNotifications(
  tx: SqlDb,
  patientId: string,
  f: ListFilter,
  sort: { field: SortField; direction: "asc" | "desc" },
  page: { limit: number; offset: number },
): Promise<{ rows: NotificationRow[]; total: number }> {
  const w = where(patientId, f);
  const totalRows = await tx.$queryRawUnsafe<Array<{ total: number | bigint | string }>>(`SELECT count(*)::int AS total FROM "Notification" WHERE ${w.sql}`, ...w.params);
  const total = Number(totalRows[0]?.total ?? 0);
  const order = ORDER[sort.field](sort.direction === "asc" ? "ASC" : "DESC");
  const n = w.params.length;
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT ${COLUMNS} FROM "Notification" WHERE ${w.sql} ORDER BY ${order} LIMIT $${n + 1}::int OFFSET $${n + 2}::int`,
    ...w.params,
    page.limit,
    page.offset,
  );
  return { rows: rows.map(toRow), total };
}

/** Marks one of the patient's IN_APP notifications read (keeps the first read time if it already was). No row means missing OR someone else's: the caller cannot tell. */
export async function markInAppRead(tx: SqlDb, patientId: string, notificationId: string, now: Date): Promise<NotificationRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `UPDATE "Notification"
        SET "readAt" = COALESCE("readAt", $3::timestamptz),
            "updatedAt" = CASE WHEN "readAt" IS NULL THEN $3::timestamptz ELSE "updatedAt" END
      WHERE "notificationId" = $1::uuid AND "patientId" = $2::uuid AND "channelCode" = 'IN_APP'
      RETURNING ${COLUMNS}`,
    notificationId,
    patientId,
    now.toISOString(),
  );
  return rows[0] ? toRow(rows[0]) : null;
}

/** Marks every unread IN_APP notification of the patient read. Returns how many rows changed (0 is a normal answer). */
export async function markAllInAppRead(tx: SqlDb, patientId: string, now: Date): Promise<number> {
  return tx.$executeRawUnsafe(
    `UPDATE "Notification" SET "readAt" = $2::timestamptz, "updatedAt" = $2::timestamptz
      WHERE "patientId" = $1::uuid AND "channelCode" = 'IN_APP' AND "readAt" IS NULL`,
    patientId,
    now.toISOString(),
  );
}

export async function insertInAppNotification(
  tx: SqlDb,
  row: { notificationId: string; patientId: string; templateCode: string; payload: Record<string, unknown>; idempotencyKey: string; now: Date },
): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `INSERT INTO "Notification"("notificationId","patientId","channelCode","templateCode","payload","status","idempotencyKey","sentAt","createdAt","updatedAt")
     VALUES ($1::uuid,$2::uuid,'IN_APP',$3,$4::jsonb,'SENT',$5::uuid,$6::timestamptz,$6::timestamptz,$6::timestamptz)
     ON CONFLICT ("idempotencyKey") DO NOTHING`,
    row.notificationId,
    row.patientId,
    row.templateCode,
    JSON.stringify(row.payload),
    row.idempotencyKey,
    row.now.toISOString(),
  );
  return n === 1;
}

export async function findByIdempotencyKey(tx: SqlDb, idempotencyKey: string): Promise<{ notificationId: string; patientId: string | null; templateCode: string; channelCode: string } | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "notificationId","patientId","templateCode","channelCode" FROM "Notification" WHERE "idempotencyKey" = $1::uuid`,
    idempotencyKey,
  );
  const r = rows[0];
  return r ? { notificationId: r.notificationId as string, patientId: (r.patientId as string | null) ?? null, templateCode: r.templateCode as string, channelCode: r.channelCode as string } : null;
}
