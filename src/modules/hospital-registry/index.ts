/**
 * PUBLIC API of M02 Hospital Registry, Configuration and Onboarding.
 * Only this file may be imported from outside the module.
 */
export { manifest } from "./module";
export { createHospital } from "./commands/create-hospital";
export type { CreateHospitalInput, Deps as HospitalRegistryDeps } from "./commands/create-hospital";
export { updateHospitalProfile } from "./commands/update-hospital-profile";
export type { UpdateHospitalProfileInput } from "./commands/update-hospital-profile";
export { changeHospitalStatus } from "./commands/change-hospital-status";
export type { ChangeHospitalStatusInput } from "./commands/change-hospital-status";
export { getHospitalBySlug } from "./queries/get-hospital-by-slug";
export type { HospitalSummary } from "./queries/get-hospital-by-slug";
export { HOSPITAL_STATUSES, type HospitalStatus } from "./domain/status";
export { listHospitalsByIds } from "./queries/list-hospitals-by-ids";
export { getPlaceNames } from "./queries/get-place-names";
export { listBookableDepartmentIds } from "./queries/list-bookable-departments";
export type { PlaceNames } from "./queries/get-place-names";
export { listHospitals, listDistricts } from "./queries/list-hospitals";
export type { HospitalListItem, DistrictOption } from "./queries/list-hospitals";
export { HOSPITAL_TIERS } from "./domain/hospital-rules";
export { canMove, permissionForMove } from "./domain/status";
