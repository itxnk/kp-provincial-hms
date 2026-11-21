// Server-only wiring for the clinic-times screens (M06 commands with M01 and M02 lookups injected). Never import from a client component.
import { listActiveDeploymentsForUser, listClinicDeployments } from "@/modules/identity-access";
import { loadSlotPolicy, localDayOf, type DoctorAppointmentsDeps, type FindClinicDeployment } from "@/modules/opd-scheduling";
import { getAuthorizer } from "@/lib/identity";
import { getTxRunner } from "@/shared/db";

export const findClinicDeployment: FindClinicDeployment = async (tx, hospitalId, staffDeploymentId, day) => {
  const found = (await listClinicDeployments(tx, hospitalId, day)).find((d) => d.staffDeploymentId === staffDeploymentId);
  return found ? { hospitalDepartmentId: found.hospitalDepartmentId } : null;
};
export function getScheduleDeps() {
  return { db: getTxRunner(), authorizer: getAuthorizer(), slotPolicy: loadSlotPolicy(process.env), findDeployment: findClinicDeployment };
}
export const localToday = () => localDayOf(new Date(), loadSlotPolicy(process.env));

// ---- Doctor's own appointment list ----
export function getDoctorAppointmentsDeps(): DoctorAppointmentsDeps {
  return {
    db: getTxRunner(), authorizer: getAuthorizer(), slotPolicy: loadSlotPolicy(process.env),
    findOwnDeployments: async (tx, userId, hospitalId, day) => (await listActiveDeploymentsForUser(tx, userId, day)).filter((d) => d.hospitalId === hospitalId).map((d) => d.staffDeploymentId),
  };
}
