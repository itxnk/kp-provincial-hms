// SQL for the tables M03 owns: Patient and PatientIdentity. Every function takes the CALLER'S transaction: a command in another module
// (M01 patient registration) must be able to create the patient and its OTP in one commit. Bound parameters only.
import type { SqlDb, SqlTx } from '@/shared/sql';

export interface PatientRecord {
  patientId: string;
  portalStatus: string | null;
  phoneEncrypted: Buffer | null;
  phoneLookupHash: Buffer | null;
  identityNumberEncrypted: Buffer;
  createdAt: Date;
}
const buf = (v: unknown): Buffer | null =>
  v === null || v === undefined ? null : Buffer.from(v as Uint8Array);

/** Serialises concurrent work on one CNIC for the rest of the transaction. The UNIQUE index stays the final guard. */
export async function lockIdentity(
  tx: SqlDb,
  identityLookupHash: Buffer,
): Promise<void> {
  // pg_advisory_xact_lock returns void, which the Prisma pg adapter cannot deserialize: select a plain value from it instead.
  await tx.$queryRawUnsafe(
    `SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))) AS l`,
    `patient-identity:${identityLookupHash.toString('hex')}`,
  );
}

export async function findPatientByIdentityHash(
  tx: SqlDb,
  identityLookupHash: Buffer,
): Promise<PatientRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT p."patientId", p."portalStatus", p."phoneEncrypted", p."phoneLookupHash", i."identityNumberEncrypted", p."createdAt"
       FROM "PatientIdentity" i JOIN "Patient" p ON p."patientId" = i."patientId"
      WHERE i."identityLookupHash" = $1::bytea AND i."identityType" = 'CNIC' LIMIT 1`,
    identityLookupHash,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    patientId: r.patientId as string,
    portalStatus: (r.portalStatus as string | null) ?? null,
    phoneEncrypted: buf(r.phoneEncrypted),
    phoneLookupHash: buf(r.phoneLookupHash),
    identityNumberEncrypted: buf(r.identityNumberEncrypted)!,
    createdAt: new Date(r.createdAt as string | Date),
  };
}

export async function findPatientById(
  tx: SqlDb,
  patientId: string,
): Promise<PatientRecord | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT p."patientId", p."portalStatus", p."phoneEncrypted", p."phoneLookupHash", i."identityNumberEncrypted", p."createdAt"
       FROM "Patient" p JOIN "PatientIdentity" i ON i."patientId" = p."patientId" AND i."isPrimary"
      WHERE p."patientId" = $1::uuid LIMIT 1`,
    patientId,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    patientId: r.patientId as string,
    portalStatus: (r.portalStatus as string | null) ?? null,
    phoneEncrypted: buf(r.phoneEncrypted),
    phoneLookupHash: buf(r.phoneLookupHash),
    identityNumberEncrypted: buf(r.identityNumberEncrypted)!,
    createdAt: new Date(r.createdAt as string | Date),
  };
}

export interface NewPendingPatient {
  patientId: string;
  patientIdentityId: string;
  fullName: string;
  dateOfBirth: string | null;
  genderCode: string | null;
  phoneEncrypted: Buffer;
  phoneLookupHash: Buffer;
  addressEncrypted: Buffer | null;
  identityNumberEncrypted: Buffer;
  identityLookupHash: Buffer;
  at: Date;
}

/** A self-registered patient (D-49): identity PENDING, portal PENDING, CNIC SELF_DECLARED and UNAVAILABLE (not NADRA-verified, report 3.2). */
export async function insertPendingPatient(
  tx: SqlTx,
  p: NewPendingPatient,
): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "Patient"("patientId","fullName","dateOfBirth","genderCode","phoneEncrypted","phoneLookupHash","addressEncrypted",
       "identityStatus","recordStatus","portalStatus","createdAt","updatedAt")
     VALUES ($1::uuid,$2,$3::date,$4,$5::bytea,$6::bytea,$7::bytea,'PENDING','ACTIVE','PENDING',$8::timestamptz,$8::timestamptz)`,
    p.patientId,
    p.fullName,
    p.dateOfBirth,
    p.genderCode,
    p.phoneEncrypted,
    p.phoneLookupHash,
    p.addressEncrypted,
    p.at.toISOString(),
  );
  await tx.$executeRawUnsafe(
    `INSERT INTO "PatientIdentity"("patientIdentityId","patientId","identityType","identityNumberEncrypted","identityLookupHash",
       "verificationStatus","verificationSource","isPrimary","createdAt","updatedAt")
     VALUES ($1::uuid,$2::uuid,'CNIC',$3::bytea,$4::bytea,'UNAVAILABLE','SELF_DECLARED',true,$5::timestamptz,$5::timestamptz)`,
    p.patientIdentityId,
    p.patientId,
    p.identityNumberEncrypted,
    p.identityLookupHash,
    p.at.toISOString(),
  );
}

/** Moves the portal status only from the expected one; returns whether a row changed (so a racing second call changes nothing). */
export async function transitionPortalStatus(
  tx: SqlTx,
  patientId: string,
  from: 'PENDING' | 'ACTIVE' | 'DISABLED',
  to: 'PENDING' | 'ACTIVE' | 'DISABLED',
  at: Date,
): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(
    `UPDATE "Patient" SET "portalStatus" = $3, "updatedAt" = $4::timestamptz WHERE "patientId" = $1::uuid AND "portalStatus" = $2`,
    patientId,
    from,
    to,
    at.toISOString(),
  );
  return n === 1;
}

/**
 * Self-registered patients still PENDING after the cutoff (report 3.6: abandoned registrations go after 24 hours). Rows are locked and already-locked
 * rows skipped, so two cleanup runs at once never handle the same patient. `portalStatus = 'PENDING'` is the only status a cleanup may touch: an
 * ACTIVE, DISABLED or hospital-created patient (portalStatus NULL) is never returned.
 */
export async function lockAbandonedPendingPatientIds(tx: SqlDb, createdBefore: Date, limit: number): Promise<string[]> {
  const rows = await tx.$queryRawUnsafe<Array<{ patientId: string }>>(
    `SELECT "patientId" FROM "Patient"
      WHERE "portalStatus" = 'PENDING' AND "recordStatus" = 'ACTIVE' AND "createdAt" < $1::timestamptz
        -- Only SELF-registered records may be removed. A hospital-created patient who started claiming an account is also PENDING, and must never be deleted.
        AND NOT EXISTS (SELECT 1 FROM "PatientIdentity" i WHERE i."patientId" = "Patient"."patientId" AND i."verificationSource" <> 'SELF_DECLARED')
      ORDER BY "createdAt" LIMIT $2::int FOR UPDATE SKIP LOCKED`,
    createdBefore.toISOString(),
    limit,
  );
  return rows.map((r) => r.patientId);
}

/** Deletes the identity rows and then the patient rows, only while the patient is STILL pending (the guard repeats the cutoff rule's status check). */
export async function deletePendingPatients(tx: SqlTx, patientIds: string[]): Promise<number> {
  if (patientIds.length === 0) return 0;
  await tx.$executeRawUnsafe(
    `DELETE FROM "PatientIdentity" WHERE "patientId" = ANY($1::uuid[])
        AND "patientId" IN (SELECT "patientId" FROM "Patient" WHERE "portalStatus" = 'PENDING')`,
    patientIds,
  );
  return tx.$executeRawUnsafe(
    `DELETE FROM "Patient" WHERE "patientId" = ANY($1::uuid[]) AND "portalStatus" = 'PENDING'
        AND NOT EXISTS (SELECT 1 FROM "PatientIdentity" i WHERE i."patientId" = "Patient"."patientId")`,
    patientIds,
  );
}

// ---------------------------------------------------------------- PD-2: the patient's own profile

export interface PatientProfileRow {
  patientId: string;
  fullName: string;
  dateOfBirth: string | null;
  genderCode: string | null;
  phoneEncrypted: Buffer | null;
  addressEncrypted: Buffer | null;
  identityNumberEncrypted: Buffer;
}
export async function findPatientProfileRow(tx: SqlDb, patientId: string): Promise<PatientProfileRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT p."patientId", p."fullName", to_char(p."dateOfBirth", 'YYYY-MM-DD') AS "dateOfBirth", p."genderCode", p."phoneEncrypted", p."addressEncrypted", i."identityNumberEncrypted"
       FROM "Patient" p JOIN "PatientIdentity" i ON i."patientId" = p."patientId" AND i."isPrimary"
      WHERE p."patientId" = $1::uuid LIMIT 1`,
    patientId,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    patientId: r.patientId as string,
    fullName: r.fullName as string,
    dateOfBirth: (r.dateOfBirth as string | null) ?? null,
    genderCode: (r.genderCode as string | null) ?? null,
    phoneEncrypted: buf(r.phoneEncrypted),
    addressEncrypted: buf(r.addressEncrypted),
    identityNumberEncrypted: buf(r.identityNumberEncrypted)!,
  };
}
/** Row lock for the rest of the transaction, so two updates of one patient cannot interleave. False when there is no such patient. */
export async function lockPatientForUpdate(tx: SqlDb, patientId: string): Promise<boolean> {
  const rows = await tx.$queryRawUnsafe<Array<unknown>>(`SELECT 1 AS locked FROM "Patient" WHERE "patientId" = $1::uuid FOR UPDATE`, patientId);
  return rows.length > 0;
}
/** Writes ONLY the contact columns that are given. Never touches the CNIC, name, date of birth, gender or any status. */
export async function updatePatientContactRow(tx: SqlDb, patientId: string, c: { phoneEncrypted?: Buffer; phoneLookupHash?: Buffer; addressEncrypted?: Buffer }, now: Date): Promise<void> {
  await tx.$executeRawUnsafe(
    `UPDATE "Patient" SET "phoneEncrypted" = COALESCE($2::bytea, "phoneEncrypted"), "phoneLookupHash" = COALESCE($3::bytea, "phoneLookupHash"), "addressEncrypted" = COALESCE($4::bytea, "addressEncrypted"), "updatedAt" = $5::timestamptz WHERE "patientId" = $1::uuid`,
    patientId,
    c.phoneEncrypted ?? null,
    c.phoneLookupHash ?? null,
    c.addressEncrypted ?? null,
    now.toISOString(),
  );
}

// ---------------------------------------------------------------- claiming a hospital-created record

export interface ClaimRow {
  patientId: string;
  portalStatus: string | null;
  phoneEncrypted: Buffer | null;
  phoneLookupHash: Buffer | null;
  dateOfBirth: string | null;
  /** The CNIC row's source: SELF_DECLARED for self-registration, anything else for a record the hospital made. */
  verificationSource: string;
}
/** The patient behind a CNIC hash with what a claim needs. Read inside the caller's transaction. */
export async function findClaimRow(tx: SqlDb, identityLookupHash: Buffer): Promise<ClaimRow | null> {
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT p."patientId", p."portalStatus", p."phoneEncrypted", p."phoneLookupHash", to_char(p."dateOfBirth", 'YYYY-MM-DD') AS "dateOfBirth", i."verificationSource"
       FROM "PatientIdentity" i JOIN "Patient" p ON p."patientId" = i."patientId"
      WHERE i."identityLookupHash" = $1::bytea AND i."identityType" = 'CNIC' AND p."recordStatus" = 'ACTIVE' LIMIT 1 FOR UPDATE OF p`,
    identityLookupHash,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    patientId: r.patientId as string,
    portalStatus: (r.portalStatus as string | null) ?? null,
    phoneEncrypted: buf(r.phoneEncrypted),
    phoneLookupHash: buf(r.phoneLookupHash),
    dateOfBirth: (r.dateOfBirth as string | null) ?? null,
    verificationSource: r.verificationSource as string,
  };
}
/** NULL -> PENDING for a hospital-created patient who starts claiming the portal account. False when it is no longer NULL (someone else moved it). */
export async function startPortalClaimRow(tx: SqlTx, patientId: string, at: Date): Promise<boolean> {
  const n = await tx.$executeRawUnsafe(`UPDATE "Patient" SET "portalStatus" = 'PENDING', "updatedAt" = $2::timestamptz WHERE "patientId" = $1::uuid AND "portalStatus" IS NULL`, patientId, at.toISOString());
  return n > 0;
}

export interface PatientSummaryRow { patientId: string; fullName: string; dateOfBirth: string | null; genderCode: string | null }
/** Name, date of birth and gender of a set of patients. NO identity number, phone or address: for a care-team list that must not carry more than it needs. */
export async function findPatientSummaryRows(tx: SqlDb, patientIds: readonly string[]): Promise<PatientSummaryRow[]> {
  const ids = [...new Set(patientIds)].filter((v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
  if (ids.length === 0) return [];
  const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "patientId", "fullName", to_char("dateOfBirth", 'YYYY-MM-DD') AS "dateOfBirth", "genderCode" FROM "Patient" WHERE "patientId" = ANY($1::uuid[])`,
    ids,
  );
  return rows.map((r) => ({ patientId: r.patientId as string, fullName: r.fullName as string, dateOfBirth: (r.dateOfBirth as string | null) ?? null, genderCode: (r.genderCode as string | null) ?? null }));
}
