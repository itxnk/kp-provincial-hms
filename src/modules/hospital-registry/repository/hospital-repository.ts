import type { SqlDb, SqlTx } from "@/shared/sql";
import type { HospitalStatus } from "../domain/status";

export interface HospitalRow {
  hospitalId: string;
  hospitalCode: string;
  slug: string;
  name: string;
  tier: string;
  districtId: string;
  address: Record<string, unknown> | null;
  status: HospitalStatus;
}

const COLUMNS = `"hospitalId","hospitalCode","slug","name","tier","districtId","address","status"`;

export const findHospitalBySlug = async (db: SqlDb, slug: string): Promise<HospitalRow | null> =>
  (await db.$queryRawUnsafe<HospitalRow[]>(`SELECT ${COLUMNS} FROM "Hospital" WHERE "slug"=$1`, slug))[0] ?? null;

/** Locks the row for the rest of the transaction so concurrent edits and status moves serialise. */
export const lockHospitalById = async (db: SqlDb, hospitalId: string): Promise<HospitalRow | null> =>
  (await db.$queryRawUnsafe<HospitalRow[]>(`SELECT ${COLUMNS} FROM "Hospital" WHERE "hospitalId"=$1::uuid FOR UPDATE`, hospitalId))[0] ?? null;

export const districtExists = async (db: SqlDb, districtId: string): Promise<boolean> =>
  (await db.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "District" WHERE "districtId"=$1::uuid AND "isActive"=true`, districtId)).length > 0;

export async function insertHospital(tx: SqlTx, h: HospitalRow): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "Hospital"("hospitalId","hospitalCode","slug","name","tier","districtId","address","status","updatedAt")
     VALUES ($1::uuid,$2,$3,$4,$5,$6::uuid,$7::jsonb,$8,now())`,
    h.hospitalId,
    h.hospitalCode,
    h.slug,
    h.name,
    h.tier,
    h.districtId,
    h.address === null ? null : JSON.stringify(h.address),
    h.status,
  );
}

export async function updateHospitalProfileFields(
  tx: SqlTx,
  hospitalId: string,
  f: { name: string; tier: string; districtId: string; address: Record<string, unknown> | null },
): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "Hospital" SET "name"=$2,"tier"=$3,"districtId"=$4::uuid,"address"=$5::jsonb,"updatedAt"=now() WHERE "hospitalId"=$1::uuid`,
    hospitalId,
    f.name,
    f.tier,
    f.districtId,
    f.address === null ? null : JSON.stringify(f.address),
  );
}

export const setHospitalStatus = async (tx: SqlTx, hospitalId: string, status: HospitalStatus): Promise<void> => {
  await tx.$executeRawUnsafe(`UPDATE "Hospital" SET "status"=$2,"updatedAt"=now() WHERE "hospitalId"=$1::uuid`, hospitalId, status);
};

export const findHospitalsByIds = async (db: SqlDb, hospitalIds: readonly string[]): Promise<HospitalRow[]> =>
  db.$queryRawUnsafe<HospitalRow[]>(
    `SELECT ${COLUMNS} FROM "Hospital" WHERE "hospitalId" = ANY($1::uuid[]) AND "status" <> 'RETIRED' ORDER BY "name"`,
    [...hospitalIds],
  );
