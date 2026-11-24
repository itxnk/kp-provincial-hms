// SQL for DoctorSchedule (C-6, D-79) and the booked-slot lookup. Read-only: schedule PUBLISHING (the staff side) is not built yet; rows come from the seed or SQL.
import type { SqlDb } from "@/shared/sql";
import type { ScheduleSession } from "../domain/schedule-rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The OPD sessions of one deployment, in any period (the pure rules decide which count on a day). */
export async function listOpdSessions(db: SqlDb, staffDeploymentId: string): Promise<ScheduleSession[]> {
  if (!UUID.test(staffDeploymentId)) return [];
  const rows = await db.$queryRawUnsafe<Array<{ dayOfWeek: number; startTime: string; endTime: string; effectiveFrom: string; effectiveTo: string | null }>>(
    `SELECT "dayOfWeek"::int AS "dayOfWeek", to_char("startTime",'HH24:MI:SS') AS "startTime", to_char("endTime",'HH24:MI:SS') AS "endTime",
            to_char("effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom", to_char("effectiveTo",'YYYY-MM-DD') AS "effectiveTo"
       FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1::uuid AND "scheduleType" = 'OPD'
      ORDER BY "dayOfWeek", "startTime"`,
    staffDeploymentId,
  );
  return rows.map((r) => ({ dayOfWeek: Number(r.dayOfWeek), startTime: r.startTime, endTime: r.endTime, effectiveFrom: r.effectiveFrom, effectiveTo: r.effectiveTo }));
}

/** The start instants (ms) of the appointments that still hold a slot of this deployment in [from, before). CANCELLED and RESCHEDULED rows do not (same rule as the unique index). */
export async function listHeldStarts(db: SqlDb, staffDeploymentId: string, from: Date, before: Date): Promise<number[]> {
  if (!UUID.test(staffDeploymentId)) return [];
  const rows = await db.$queryRawUnsafe<Array<{ scheduledStartAt: Date | string }>>(
    `SELECT "scheduledStartAt" FROM "OPDAppointment"
      WHERE "staffDeploymentId" = $1::uuid AND "status" NOT IN ('CANCELLED','RESCHEDULED')
        AND "scheduledStartAt" >= $2::timestamptz AND "scheduledStartAt" < $3::timestamptz`,
    staffDeploymentId,
    from.toISOString(),
    before.toISOString(),
  );
  return rows.map((r) => new Date(r.scheduledStartAt).getTime());
}

export interface SchedulableDeployment {
  staffDeploymentId: string;
  hospitalId: string;
  hospitalDepartmentId: string;
}
/** Deployments that have at least one OPD session still running on or after `day` ("YYYY-MM-DD"). */
export async function listSchedulableDeployments(db: SqlDb, day: string): Promise<SchedulableDeployment[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  return db.$queryRawUnsafe<SchedulableDeployment[]>(
    `SELECT DISTINCT "staffDeploymentId", "hospitalId", "hospitalDepartmentId" FROM "DoctorSchedule"
      WHERE "scheduleType" = 'OPD' AND ("effectiveTo" IS NULL OR "effectiveTo" >= $1::date)
      ORDER BY "staffDeploymentId" LIMIT 500`,
    day,
  );
}

// ---- Staff side: publishing a doctor's weekly clinic times ----
export interface ClinicSessionRow {
  staffDeploymentId: string;
  hospitalDepartmentId: string;
  dayOfWeek: number;
  startTime: string; // "HH:MM:SS"
  endTime: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}
/** Every OPD session of one hospital still running on or after `day` (including ones that start later). */
export async function listHospitalSessions(db: SqlDb, hospitalId: string, day: string): Promise<ClinicSessionRow[]> {
  if (!UUID.test(hospitalId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  const rows = await db.$queryRawUnsafe<ClinicSessionRow[]>(
    `SELECT "staffDeploymentId", "hospitalDepartmentId", "dayOfWeek"::int AS "dayOfWeek", to_char("startTime",'HH24:MI:SS') AS "startTime", to_char("endTime",'HH24:MI:SS') AS "endTime",
            to_char("effectiveFrom",'YYYY-MM-DD') AS "effectiveFrom", to_char("effectiveTo",'YYYY-MM-DD') AS "effectiveTo"
       FROM "DoctorSchedule"
      WHERE "hospitalId" = $1::uuid AND "scheduleType" = 'OPD' AND ("effectiveTo" IS NULL OR "effectiveTo" >= $2::date)
      ORDER BY "staffDeploymentId", "dayOfWeek", "startTime"`,
    hospitalId,
    day,
  );
  return rows.map((r) => ({ ...r, dayOfWeek: Number(r.dayOfWeek) }));
}

/** One edit at a time per deployment: two admins saving together queue up instead of mixing their rows. Released at commit or rollback. */
export async function lockDeploymentSchedule(db: SqlDb, staffDeploymentId: string): Promise<void> {
  await db.$queryRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `doctor-schedule:${staffDeploymentId}`);
}

/**
 * Replaces the deployment's OPD timetable from `from` on. Rows that started before `from` and are still open are closed the day before; rows that start on or
 * after `from` are replaced; rows that ended earlier are history and stay. Returns the number of new rows.
 */
export async function replaceOpdTimetable(
  db: SqlDb,
  input: { hospitalId: string; staffDeploymentId: string; hospitalDepartmentId: string; from: string; actorId: string; sessions: Array<{ id: string; dayOfWeek: number; startTime: string; endTime: string }> },
): Promise<{ version: number }> {
  const prev = await db.$queryRawUnsafe<Array<{ v: number | null }>>(
    `SELECT max("scheduleVersion")::int AS v FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1::uuid AND "scheduleType" = 'OPD'`,
    input.staffDeploymentId,
  );
  const version = (prev[0]?.v ?? 0) + 1;
  await db.$executeRawUnsafe(`DELETE FROM "DoctorSchedule" WHERE "staffDeploymentId" = $1::uuid AND "scheduleType" = 'OPD' AND "effectiveFrom" >= $2::date`, input.staffDeploymentId, input.from);
  await db.$executeRawUnsafe(
    `UPDATE "DoctorSchedule" SET "effectiveTo" = ($2::date - 1), "updatedAt" = now(), "updatedByUserId" = $3::uuid
      WHERE "staffDeploymentId" = $1::uuid AND "scheduleType" = 'OPD' AND "effectiveFrom" < $2::date AND ("effectiveTo" IS NULL OR "effectiveTo" >= $2::date)`,
    input.staffDeploymentId,
    input.from,
    input.actorId,
  );
  for (const s of input.sessions) {
    await db.$executeRawUnsafe(
      `INSERT INTO "DoctorSchedule"("doctorScheduleId","hospitalId","staffDeploymentId","hospitalDepartmentId","scheduleType","dayOfWeek","startTime","endTime","effectiveFrom","effectiveTo","scheduleVersion","createdByUserId","updatedAt","updatedByUserId")
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'OPD',$5::smallint,$6::time,$7::time,$8::date,NULL,$9::int,$10::uuid,now(),$10::uuid)`,
      s.id, input.hospitalId, input.staffDeploymentId, input.hospitalDepartmentId, s.dayOfWeek, s.startTime, s.endTime, input.from, version, input.actorId,
    );
  }
  return { version };
}
