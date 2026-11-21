// A minimal patient line (name, date of birth, gender) for staff lists such as a doctor's appointments. No permission check here: the caller has already
// authorized the list the ids came from. Never returns the CNIC, phone or address.
import type { SqlDb } from "@/shared/sql";
import { findPatientSummaryRows, type PatientSummaryRow } from "../repository/patient-repository";

export type PatientSummary = PatientSummaryRow;
export const listPatientSummaries = (tx: SqlDb, patientIds: readonly string[]): Promise<PatientSummary[]> => findPatientSummaryRows(tx, patientIds);
