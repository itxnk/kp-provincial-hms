import type { SqlDb } from "@/shared/sql";
import { deletePendingPatients, lockAbandonedPendingPatientIds } from "../repository/patient-repository";

/** Step 1 of the cleanup (M01 runs it): lock the abandoned PENDING patients. M01 then removes ITS rows for them and calls `removePendingPatients`. */
export const findAbandonedPendingPatients = (tx: SqlDb, createdBefore: Date, limit: number): Promise<string[]> =>
  lockAbandonedPendingPatientIds(tx, createdBefore, limit);

/** Step 2: delete the patients (and their CNIC identity rows) that are still PENDING. Returns how many patients were deleted. */
export const removePendingPatients = (tx: SqlDb, patientIds: string[]): Promise<number> => deletePendingPatients(tx, patientIds);
