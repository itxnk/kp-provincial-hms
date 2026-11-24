-- KP Provincial HMS - E2 Authoritative Prisma Schema supplemental PostgreSQL migration v0.1
-- GENERATED FROM KP-HMS-DB-001 Data Dictionary v0.1; review names/semantics before merging.
-- The Prisma schema uses relationMode="prisma" so Prisma Migrate does not generate weaker
-- single-column foreign keys. This migration installs database-enforced foreign keys.
-- TEN-002: tenant -> tenant references include hospitalId in BOTH sides of the FK.
-- PatientAllergy.sourceEncounterId uses sourceHospitalId + sourceEncounterId as the tenant pair.
-- Apply only after base tables, primary/unique keys, and indexes have been created.
-- One-time migration content; deploy through reviewed Prisma migration history, not manually in prod.

BEGIN;

-- Required by GiST exclusion constraints later in this file.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- -----------------------------------------------------------------------------
-- Database foreign keys (649 total). Prisma Client relations are navigational;
-- PostgreSQL remains the authoritative integrity boundary for all write paths.
-- -----------------------------------------------------------------------------
ALTER TABLE "Hospital"
  ADD CONSTRAINT "fk_hospital_districtid" FOREIGN KEY ("districtId")
  REFERENCES "District" ("districtId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Hospital"
  ADD CONSTRAINT "fk_hospital_goliveapprovedbyuserid" FOREIGN KEY ("goLiveApprovedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specialty"
  ADD CONSTRAINT "fk_specialty_parentspecialtyid" FOREIGN KEY ("parentSpecialtyId")
  REFERENCES "Specialty" ("specialtyId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Patient"
  ADD CONSTRAINT "fk_patient_mergedintopatientid" FOREIGN KEY ("mergedIntoPatientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientIdentity"
  ADD CONSTRAINT "fk_patientidentity_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientGuardianLink"
  ADD CONSTRAINT "fk_patientguardianlink_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientGuardianLink"
  ADD CONSTRAINT "fk_patientguardianlink_guardianpatientid" FOREIGN KEY ("guardianPatientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientMergeEvent"
  ADD CONSTRAINT "fk_patientmergeevent_sourcepatientid" FOREIGN KEY ("sourcePatientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientMergeEvent"
  ADD CONSTRAINT "fk_patientmergeevent_targetpatientid" FOREIGN KEY ("targetPatientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientMergeEvent"
  ADD CONSTRAINT "fk_patientmergeevent_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RolePermission"
  ADD CONSTRAINT "fk_rolepermission_roleid" FOREIGN KEY ("roleId")
  REFERENCES "Role" ("roleId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RolePermission"
  ADD CONSTRAINT "fk_rolepermission_permissionid" FOREIGN KEY ("permissionId")
  REFERENCES "Permission" ("permissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "fk_userroleassignment_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "fk_userroleassignment_roleid" FOREIGN KEY ("roleId")
  REFERENCES "Role" ("roleId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "fk_userroleassignment_districtid" FOREIGN KEY ("districtId")
  REFERENCES "District" ("districtId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "fk_userroleassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "fk_userroleassignment_assignedbyuserid" FOREIGN KEY ("assignedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserCredential"
  ADD CONSTRAINT "fk_usercredential_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OneTimeCodeChallenge"
  ADD CONSTRAINT "fk_onetimecodechallenge_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OneTimeCodeChallenge"
  ADD CONSTRAINT "fk_onetimecodechallenge_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalDepartment"
  ADD CONSTRAINT "fk_hospitaldepartment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalDepartment"
  ADD CONSTRAINT "fk_hospitaldepartment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalDepartment"
  ADD CONSTRAINT "fk_hospitaldepartment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalDepartment"
  ADD CONSTRAINT "fk_hospitaldepartment_departmenttemplateid" FOREIGN KEY ("departmentTemplateId")
  REFERENCES "DepartmentTemplate" ("departmentTemplateId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_specialtyid" FOREIGN KEY ("specialtyId")
  REFERENCES "Specialty" ("specialtyId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffSpecialtyQualification"
  ADD CONSTRAINT "fk_staffspecialtyqualification_verifiedbyuserid" FOREIGN KEY ("verifiedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_specialtyid" FOREIGN KEY ("specialtyId")
  REFERENCES "Specialty" ("specialtyId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffDeployment"
  ADD CONSTRAINT "fk_staffdeployment_supervisordeploymentid" FOREIGN KEY ("hospitalId", "supervisorDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_departmentid" FOREIGN KEY ("hospitalId", "departmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Encounter"
  ADD CONSTRAINT "fk_encounter_sourceencounterid" FOREIGN KEY ("hospitalId", "sourceEncounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmergencyCase"
  ADD CONSTRAINT "fk_emergencycase_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmergencyCase"
  ADD CONSTRAINT "fk_emergencycase_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmergencyCase"
  ADD CONSTRAINT "fk_emergencycase_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmergencyCase"
  ADD CONSTRAINT "fk_emergencycase_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmergencyCase"
  ADD CONSTRAINT "fk_emergencycase_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalNote"
  ADD CONSTRAINT "fk_clinicalnote_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalNote"
  ADD CONSTRAINT "fk_clinicalnote_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalNote"
  ADD CONSTRAINT "fk_clinicalnote_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalNote"
  ADD CONSTRAINT "fk_clinicalnote_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalNote"
  ADD CONSTRAINT "fk_clinicalnote_authoruserid" FOREIGN KEY ("authorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Diagnosis"
  ADD CONSTRAINT "fk_diagnosis_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Diagnosis"
  ADD CONSTRAINT "fk_diagnosis_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Diagnosis"
  ADD CONSTRAINT "fk_diagnosis_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Diagnosis"
  ADD CONSTRAINT "fk_diagnosis_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Diagnosis"
  ADD CONSTRAINT "fk_diagnosis_recordedbyuserid" FOREIGN KEY ("recordedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VitalObservation"
  ADD CONSTRAINT "fk_vitalobservation_observedbyuserid" FOREIGN KEY ("observedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_targethospitalid" FOREIGN KEY ("targetHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Referral"
  ADD CONSTRAINT "fk_referral_targetdepartmenttemplateid" FOREIGN KEY ("targetDepartmentTemplateId")
  REFERENCES "DepartmentTemplate" ("departmentTemplateId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DischargeSummary"
  ADD CONSTRAINT "fk_dischargesummary_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DischargeSummary"
  ADD CONSTRAINT "fk_dischargesummary_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DischargeSummary"
  ADD CONSTRAINT "fk_dischargesummary_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DischargeSummary"
  ADD CONSTRAINT "fk_dischargesummary_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DischargeSummary"
  ADD CONSTRAINT "fk_dischargesummary_authoruserid" FOREIGN KEY ("authorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_clinicalnoteid" FOREIGN KEY ("hospitalId", "clinicalNoteId")
  REFERENCES "ClinicalNote" ("hospitalId", "clinicalNoteId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_diagnosisid" FOREIGN KEY ("hospitalId", "diagnosisId")
  REFERENCES "Diagnosis" ("hospitalId", "diagnosisId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_vitalobservationid" FOREIGN KEY ("hospitalId", "vitalObservationId")
  REFERENCES "VitalObservation" ("hospitalId", "vitalObservationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_medicationorderid" FOREIGN KEY ("hospitalId", "medicationOrderId")
  REFERENCES "MedicationOrder" ("hospitalId", "medicationOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_referralid" FOREIGN KEY ("hospitalId", "referralId")
  REFERENCES "Referral" ("hospitalId", "referralId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_dischargesummaryid" FOREIGN KEY ("hospitalId", "dischargeSummaryId")
  REFERENCES "DischargeSummary" ("hospitalId", "dischargeSummaryId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "fk_clinicalamendment_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientAllergy"
  ADD CONSTRAINT "fk_patientallergy_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientAllergy"
  ADD CONSTRAINT "fk_patientallergy_sourcehospitalid" FOREIGN KEY ("sourceHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientAllergy"
  ADD CONSTRAINT "fk_patientallergy_sourceencounterid" FOREIGN KEY ("sourceHospitalId", "sourceEncounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientAllergy"
  ADD CONSTRAINT "fk_patientallergy_recordedbyuserid" FOREIGN KEY ("recordedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EncounterCareTeamMember"
  ADD CONSTRAINT "fk_encountercareteammember_assignedbyuserid" FOREIGN KEY ("assignedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientClinicalSummary"
  ADD CONSTRAINT "fk_patientclinicalsummary_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BreakGlassAccess"
  ADD CONSTRAINT "fk_breakglassaccess_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BreakGlassAccess"
  ADD CONSTRAINT "fk_breakglassaccess_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BreakGlassAccess"
  ADD CONSTRAINT "fk_breakglassaccess_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BreakGlassAccess"
  ADD CONSTRAINT "fk_breakglassaccess_reviewedbyuserid" FOREIGN KEY ("reviewedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueInterruptionPolicy"
  ADD CONSTRAINT "fk_queueinterruptionpolicy_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueInterruptionPolicy"
  ADD CONSTRAINT "fk_queueinterruptionpolicy_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueInterruptionPolicy"
  ADD CONSTRAINT "fk_queueinterruptionpolicy_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueInterruptionPolicy"
  ADD CONSTRAINT "fk_queueinterruptionpolicy_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "fk_doctorschedule_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "fk_doctorschedule_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "fk_doctorschedule_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "fk_doctorschedule_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorSchedule"
  ADD CONSTRAINT "fk_doctorschedule_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DoctorCapacity"
  ADD CONSTRAINT "fk_doctorcapacity_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OPDAppointment"
  ADD CONSTRAINT "fk_opdappointment_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Queue"
  ADD CONSTRAINT "fk_queue_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Queue"
  ADD CONSTRAINT "fk_queue_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Queue"
  ADD CONSTRAINT "fk_queue_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueCounter"
  ADD CONSTRAINT "fk_queuecounter_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueCounter"
  ADD CONSTRAINT "fk_queuecounter_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueCounter"
  ADD CONSTRAINT "fk_queuecounter_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueCounter"
  ADD CONSTRAINT "fk_queuecounter_queueid" FOREIGN KEY ("hospitalId", "queueId")
  REFERENCES "Queue" ("hospitalId", "queueId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_queueid" FOREIGN KEY ("hospitalId", "queueId")
  REFERENCES "Queue" ("hospitalId", "queueId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueTicket"
  ADD CONSTRAINT "fk_queueticket_opdappointmentid" FOREIGN KEY ("hospitalId", "opdAppointmentId")
  REFERENCES "OPDAppointment" ("hospitalId", "opdAppointmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueEvent"
  ADD CONSTRAINT "fk_queueevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueEvent"
  ADD CONSTRAINT "fk_queueevent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueEvent"
  ADD CONSTRAINT "fk_queueevent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueEvent"
  ADD CONSTRAINT "fk_queueevent_queueticketid" FOREIGN KEY ("hospitalId", "queueTicketId")
  REFERENCES "QueueTicket" ("hospitalId", "queueTicketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueEvent"
  ADD CONSTRAINT "fk_queueevent_actoruserid" FOREIGN KEY ("actorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueAllocationDecision"
  ADD CONSTRAINT "fk_queueallocationdecision_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueAllocationDecision"
  ADD CONSTRAINT "fk_queueallocationdecision_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueAllocationDecision"
  ADD CONSTRAINT "fk_queueallocationdecision_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueAllocationDecision"
  ADD CONSTRAINT "fk_queueallocationdecision_queueticketid" FOREIGN KEY ("hospitalId", "queueTicketId")
  REFERENCES "QueueTicket" ("hospitalId", "queueTicketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QueueAllocationDecision"
  ADD CONSTRAINT "fk_queueallocationdecision_selectedstaffdeploymentid" FOREIGN KEY ("hospitalId", "selectedStaffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryTest"
  ADD CONSTRAINT "fk_laboratorytest_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryTest"
  ADD CONSTRAINT "fk_laboratorytest_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryTest"
  ADD CONSTRAINT "fk_laboratorytest_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_laboratorytestid" FOREIGN KEY ("hospitalId", "laboratoryTestId")
  REFERENCES "LaboratoryTest" ("hospitalId", "laboratoryTestId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaboratoryOrder"
  ADD CONSTRAINT "fk_laboratoryorder_orderedbyuserid" FOREIGN KEY ("orderedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specimen"
  ADD CONSTRAINT "fk_specimen_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specimen"
  ADD CONSTRAINT "fk_specimen_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specimen"
  ADD CONSTRAINT "fk_specimen_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specimen"
  ADD CONSTRAINT "fk_specimen_laboratoryorderid" FOREIGN KEY ("hospitalId", "laboratoryOrderId")
  REFERENCES "LaboratoryOrder" ("hospitalId", "laboratoryOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Specimen"
  ADD CONSTRAINT "fk_specimen_collectedbyuserid" FOREIGN KEY ("collectedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_laboratoryorderid" FOREIGN KEY ("hospitalId", "laboratoryOrderId")
  REFERENCES "LaboratoryOrder" ("hospitalId", "laboratoryOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_specimenid" FOREIGN KEY ("hospitalId", "specimenId")
  REFERENCES "Specimen" ("hospitalId", "specimenId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabWorklistItem"
  ADD CONSTRAINT "fk_labworklistitem_assignedtouserid" FOREIGN KEY ("assignedToUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_laboratoryorderid" FOREIGN KEY ("hospitalId", "laboratoryOrderId")
  REFERENCES "LaboratoryOrder" ("hospitalId", "laboratoryOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_specimenid" FOREIGN KEY ("hospitalId", "specimenId")
  REFERENCES "Specimen" ("hospitalId", "specimenId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LabResult"
  ADD CONSTRAINT "fk_labresult_enteredbyuserid" FOREIGN KEY ("enteredByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResultVerification"
  ADD CONSTRAINT "fk_resultverification_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResultVerification"
  ADD CONSTRAINT "fk_resultverification_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResultVerification"
  ADD CONSTRAINT "fk_resultverification_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResultVerification"
  ADD CONSTRAINT "fk_resultverification_labresultid" FOREIGN KEY ("hospitalId", "labResultId")
  REFERENCES "LabResult" ("hospitalId", "labResultId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResultVerification"
  ADD CONSTRAINT "fk_resultverification_verifieruserid" FOREIGN KEY ("verifierUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalResultAlert"
  ADD CONSTRAINT "fk_criticalresultalert_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalResultAlert"
  ADD CONSTRAINT "fk_criticalresultalert_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalResultAlert"
  ADD CONSTRAINT "fk_criticalresultalert_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalResultAlert"
  ADD CONSTRAINT "fk_criticalresultalert_labresultid" FOREIGN KEY ("hospitalId", "labResultId")
  REFERENCES "LabResult" ("hospitalId", "labResultId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalResultAlert"
  ADD CONSTRAINT "fk_criticalresultalert_recipientuserid" FOREIGN KEY ("recipientUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingProcedureCatalog"
  ADD CONSTRAINT "fk_imagingprocedurecatalog_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingProcedureCatalog"
  ADD CONSTRAINT "fk_imagingprocedurecatalog_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingProcedureCatalog"
  ADD CONSTRAINT "fk_imagingprocedurecatalog_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingResource"
  ADD CONSTRAINT "fk_imagingresource_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingResource"
  ADD CONSTRAINT "fk_imagingresource_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingResource"
  ADD CONSTRAINT "fk_imagingresource_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingResource"
  ADD CONSTRAINT "fk_imagingresource_departmentid" FOREIGN KEY ("hospitalId", "departmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingResource"
  ADD CONSTRAINT "fk_imagingresource_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingOrder"
  ADD CONSTRAINT "fk_imagingorder_orderedbyuserid" FOREIGN KEY ("orderedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAppointment"
  ADD CONSTRAINT "fk_imagingappointment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAppointment"
  ADD CONSTRAINT "fk_imagingappointment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAppointment"
  ADD CONSTRAINT "fk_imagingappointment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAppointment"
  ADD CONSTRAINT "fk_imagingappointment_imagingorderid" FOREIGN KEY ("hospitalId", "imagingOrderId")
  REFERENCES "ImagingOrder" ("hospitalId", "imagingOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAppointment"
  ADD CONSTRAINT "fk_imagingappointment_imagingresourceid" FOREIGN KEY ("hospitalId", "imagingResourceId")
  REFERENCES "ImagingResource" ("hospitalId", "imagingResourceId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingStudy"
  ADD CONSTRAINT "fk_imagingstudy_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingStudy"
  ADD CONSTRAINT "fk_imagingstudy_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingStudy"
  ADD CONSTRAINT "fk_imagingstudy_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingStudy"
  ADD CONSTRAINT "fk_imagingstudy_imagingorderid" FOREIGN KEY ("hospitalId", "imagingOrderId")
  REFERENCES "ImagingOrder" ("hospitalId", "imagingOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingStudy"
  ADD CONSTRAINT "fk_imagingstudy_performedbyuserid" FOREIGN KEY ("performedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyReport"
  ADD CONSTRAINT "fk_radiologyreport_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyReport"
  ADD CONSTRAINT "fk_radiologyreport_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyReport"
  ADD CONSTRAINT "fk_radiologyreport_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyReport"
  ADD CONSTRAINT "fk_radiologyreport_imagingstudyid" FOREIGN KEY ("hospitalId", "imagingStudyId")
  REFERENCES "ImagingStudy" ("hospitalId", "imagingStudyId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyReport"
  ADD CONSTRAINT "fk_radiologyreport_radiologistuserid" FOREIGN KEY ("radiologistUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAmendment"
  ADD CONSTRAINT "fk_reportamendment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAmendment"
  ADD CONSTRAINT "fk_reportamendment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAmendment"
  ADD CONSTRAINT "fk_reportamendment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAmendment"
  ADD CONSTRAINT "fk_reportamendment_radiologyreportid" FOREIGN KEY ("hospitalId", "radiologyReportId")
  REFERENCES "RadiologyReport" ("hospitalId", "radiologyReportId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAmendment"
  ADD CONSTRAINT "fk_reportamendment_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalImagingAlert"
  ADD CONSTRAINT "fk_criticalimagingalert_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalImagingAlert"
  ADD CONSTRAINT "fk_criticalimagingalert_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalImagingAlert"
  ADD CONSTRAINT "fk_criticalimagingalert_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalImagingAlert"
  ADD CONSTRAINT "fk_criticalimagingalert_radiologyreportid" FOREIGN KEY ("hospitalId", "radiologyReportId")
  REFERENCES "RadiologyReport" ("hospitalId", "radiologyReportId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CriticalImagingAlert"
  ADD CONSTRAINT "fk_criticalimagingalert_recipientuserid" FOREIGN KEY ("recipientUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAvailability"
  ADD CONSTRAINT "fk_imagingavailability_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAvailability"
  ADD CONSTRAINT "fk_imagingavailability_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAvailability"
  ADD CONSTRAINT "fk_imagingavailability_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAvailability"
  ADD CONSTRAINT "fk_imagingavailability_imagingresourceid" FOREIGN KEY ("hospitalId", "imagingResourceId")
  REFERENCES "ImagingResource" ("hospitalId", "imagingResourceId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImagingAvailability"
  ADD CONSTRAINT "fk_imagingavailability_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Ward"
  ADD CONSTRAINT "fk_ward_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Ward"
  ADD CONSTRAINT "fk_ward_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Ward"
  ADD CONSTRAINT "fk_ward_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Ward"
  ADD CONSTRAINT "fk_ward_departmentid" FOREIGN KEY ("hospitalId", "departmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed"
  ADD CONSTRAINT "fk_bed_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed"
  ADD CONSTRAINT "fk_bed_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed"
  ADD CONSTRAINT "fk_bed_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed"
  ADD CONSTRAINT "fk_bed_wardid" FOREIGN KEY ("hospitalId", "wardId")
  REFERENCES "Ward" ("hospitalId", "wardId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed"
  ADD CONSTRAINT "fk_bed_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_consultantdeploymentid" FOREIGN KEY ("hospitalId", "consultantDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Admission"
  ADD CONSTRAINT "fk_admission_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_bedid" FOREIGN KEY ("hospitalId", "bedId")
  REFERENCES "Bed" ("hospitalId", "bedId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "fk_bedassignment_assignedbyuserid" FOREIGN KEY ("assignedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_frombedassignmentid" FOREIGN KEY ("hospitalId", "fromBedAssignmentId")
  REFERENCES "BedAssignment" ("hospitalId", "bedAssignmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_tobedassignmentid" FOREIGN KEY ("hospitalId", "toBedAssignmentId")
  REFERENCES "BedAssignment" ("hospitalId", "bedAssignmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WardTransfer"
  ADD CONSTRAINT "fk_wardtransfer_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_bedid" FOREIGN KEY ("hospitalId", "bedId")
  REFERENCES "Bed" ("hospitalId", "bedId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_wardid" FOREIGN KEY ("hospitalId", "wardId")
  REFERENCES "Ward" ("hospitalId", "wardId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_ottheatreid" FOREIGN KEY ("hospitalId", "otTheatreId")
  REFERENCES "OtTheatre" ("hospitalId", "otTheatreId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_assignedtouserid" FOREIGN KEY ("assignedToUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask"
  ADD CONSTRAINT "fk_housekeepingtask_verifiedbyuserid" FOREIGN KEY ("verifiedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtTheatre"
  ADD CONSTRAINT "fk_ottheatre_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtTheatre"
  ADD CONSTRAINT "fk_ottheatre_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtTheatre"
  ADD CONSTRAINT "fk_ottheatre_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtTheatre"
  ADD CONSTRAINT "fk_ottheatre_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtTheatre"
  ADD CONSTRAINT "fk_ottheatre_departmentid" FOREIGN KEY ("hospitalId", "departmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtSession"
  ADD CONSTRAINT "fk_otsession_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtSession"
  ADD CONSTRAINT "fk_otsession_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtSession"
  ADD CONSTRAINT "fk_otsession_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtSession"
  ADD CONSTRAINT "fk_otsession_ottheatreid" FOREIGN KEY ("hospitalId", "otTheatreId")
  REFERENCES "OtTheatre" ("hospitalId", "otTheatreId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtSession"
  ADD CONSTRAINT "fk_otsession_scheduleversionid" FOREIGN KEY ("scheduleVersionId")
  REFERENCES "ScheduleVersion" ("scheduleVersionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalRequest"
  ADD CONSTRAINT "fk_surgicalrequest_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalWaitingListEntry"
  ADD CONSTRAINT "fk_surgicalwaitinglistentry_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalWaitingListEntry"
  ADD CONSTRAINT "fk_surgicalwaitinglistentry_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalWaitingListEntry"
  ADD CONSTRAINT "fk_surgicalwaitinglistentry_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SurgicalWaitingListEntry"
  ADD CONSTRAINT "fk_surgicalwaitinglistentry_surgicalrequestid" FOREIGN KEY ("hospitalId", "surgicalRequestId")
  REFERENCES "SurgicalRequest" ("hospitalId", "surgicalRequestId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_surgicalrequestid" FOREIGN KEY ("hospitalId", "surgicalRequestId")
  REFERENCES "SurgicalRequest" ("hospitalId", "surgicalRequestId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_otsessionid" FOREIGN KEY ("hospitalId", "otSessionId")
  REFERENCES "OtSession" ("hospitalId", "otSessionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_ottheatreid" FOREIGN KEY ("hospitalId", "otTheatreId")
  REFERENCES "OtTheatre" ("hospitalId", "otTheatreId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OtProcedure"
  ADD CONSTRAINT "fk_otprocedure_surgeondeploymentid" FOREIGN KEY ("hospitalId", "surgeonDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_otprocedureid" FOREIGN KEY ("hospitalId", "otProcedureId")
  REFERENCES "OtProcedure" ("hospitalId", "otProcedureId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_ottheatreid" FOREIGN KEY ("hospitalId", "otTheatreId")
  REFERENCES "OtTheatre" ("hospitalId", "otTheatreId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "fk_resourcereservation_recoveryslotid" FOREIGN KEY ("hospitalId", "recoverySlotId")
  REFERENCES "RecoverySlot" ("hospitalId", "recoverySlotId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecoverySlot"
  ADD CONSTRAINT "fk_recoveryslot_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecoverySlot"
  ADD CONSTRAINT "fk_recoveryslot_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecoverySlot"
  ADD CONSTRAINT "fk_recoveryslot_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecoverySlot"
  ADD CONSTRAINT "fk_recoveryslot_otprocedureid" FOREIGN KEY ("hospitalId", "otProcedureId")
  REFERENCES "OtProcedure" ("hospitalId", "otProcedureId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduleVersion"
  ADD CONSTRAINT "fk_scheduleversion_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduleVersion"
  ADD CONSTRAINT "fk_scheduleversion_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduleChange"
  ADD CONSTRAINT "fk_schedulechange_scheduleversionid" FOREIGN KEY ("scheduleVersionId")
  REFERENCES "ScheduleVersion" ("scheduleVersionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduleChange"
  ADD CONSTRAINT "fk_schedulechange_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduleChange"
  ADD CONSTRAINT "fk_schedulechange_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FormularyItem"
  ADD CONSTRAINT "fk_formularyitem_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FormularyItem"
  ADD CONSTRAINT "fk_formularyitem_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FormularyItem"
  ADD CONSTRAINT "fk_formularyitem_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FormularyItem"
  ADD CONSTRAINT "fk_formularyitem_medicineid" FOREIGN KEY ("medicineId")
  REFERENCES "Medicine" ("medicineId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyLocation"
  ADD CONSTRAINT "fk_pharmacylocation_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyLocation"
  ADD CONSTRAINT "fk_pharmacylocation_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyLocation"
  ADD CONSTRAINT "fk_pharmacylocation_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyLocation"
  ADD CONSTRAINT "fk_pharmacylocation_parentlocationid" FOREIGN KEY ("hospitalId", "parentLocationId")
  REFERENCES "PharmacyLocation" ("hospitalId", "pharmacyLocationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyStockBatch"
  ADD CONSTRAINT "fk_pharmacystockbatch_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyStockBatch"
  ADD CONSTRAINT "fk_pharmacystockbatch_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyStockBatch"
  ADD CONSTRAINT "fk_pharmacystockbatch_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyStockBatch"
  ADD CONSTRAINT "fk_pharmacystockbatch_pharmacylocationid" FOREIGN KEY ("hospitalId", "pharmacyLocationId")
  REFERENCES "PharmacyLocation" ("hospitalId", "pharmacyLocationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PharmacyStockBatch"
  ADD CONSTRAINT "fk_pharmacystockbatch_medicineid" FOREIGN KEY ("medicineId")
  REFERENCES "Medicine" ("medicineId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockLedger"
  ADD CONSTRAINT "fk_stockledger_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockLedger"
  ADD CONSTRAINT "fk_stockledger_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockLedger"
  ADD CONSTRAINT "fk_stockledger_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockLedger"
  ADD CONSTRAINT "fk_stockledger_pharmacystockbatchid" FOREIGN KEY ("hospitalId", "pharmacyStockBatchId")
  REFERENCES "PharmacyStockBatch" ("hospitalId", "pharmacyStockBatchId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockLedger"
  ADD CONSTRAINT "fk_stockledger_postedbyuserid" FOREIGN KEY ("postedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_fromlocationid" FOREIGN KEY ("hospitalId", "fromLocationId")
  REFERENCES "PharmacyLocation" ("hospitalId", "pharmacyLocationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_tolocationid" FOREIGN KEY ("hospitalId", "toLocationId")
  REFERENCES "PharmacyLocation" ("hospitalId", "pharmacyLocationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "fk_stocktransfer_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_prescriberuserid" FOREIGN KEY ("prescriberUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrder"
  ADD CONSTRAINT "fk_medicationorder_clinicalnoteref" FOREIGN KEY ("hospitalId", "clinicalNoteRef")
  REFERENCES "ClinicalNote" ("hospitalId", "clinicalNoteId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "fk_medicationorderline_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "fk_medicationorderline_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "fk_medicationorderline_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "fk_medicationorderline_medicationorderid" FOREIGN KEY ("hospitalId", "medicationOrderId")
  REFERENCES "MedicationOrder" ("hospitalId", "medicationOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicationOrderLine"
  ADD CONSTRAINT "fk_medicationorderline_medicineid" FOREIGN KEY ("medicineId")
  REFERENCES "Medicine" ("medicineId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_medicationorderid" FOREIGN KEY ("hospitalId", "medicationOrderId")
  REFERENCES "MedicationOrder" ("hospitalId", "medicationOrderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_pharmacylocationid" FOREIGN KEY ("hospitalId", "pharmacyLocationId")
  REFERENCES "PharmacyLocation" ("hospitalId", "pharmacyLocationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispense"
  ADD CONSTRAINT "fk_dispense_dispensedbyuserid" FOREIGN KEY ("dispensedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_dispenseid" FOREIGN KEY ("hospitalId", "dispenseId")
  REFERENCES "Dispense" ("hospitalId", "dispenseId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_medicationorderlineid" FOREIGN KEY ("hospitalId", "medicationOrderLineId")
  REFERENCES "MedicationOrderLine" ("hospitalId", "medicationOrderLineId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispenseLine"
  ADD CONSTRAINT "fk_dispenseline_pharmacystockbatchid" FOREIGN KEY ("hospitalId", "pharmacyStockBatchId")
  REFERENCES "PharmacyStockBatch" ("hospitalId", "pharmacyStockBatchId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Supplier"
  ADD CONSTRAINT "fk_supplier_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Supplier"
  ADD CONSTRAINT "fk_supplier_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Supplier"
  ADD CONSTRAINT "fk_supplier_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_requestingdepartmentid" FOREIGN KEY ("hospitalId", "requestingDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndent"
  ADD CONSTRAINT "fk_storeindent_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndentLine"
  ADD CONSTRAINT "fk_storeindentline_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndentLine"
  ADD CONSTRAINT "fk_storeindentline_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndentLine"
  ADD CONSTRAINT "fk_storeindentline_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreIndentLine"
  ADD CONSTRAINT "fk_storeindentline_storeindentid" FOREIGN KEY ("hospitalId", "storeIndentId")
  REFERENCES "StoreIndent" ("hospitalId", "storeIndentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceipt"
  ADD CONSTRAINT "fk_goodsreceipt_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceipt"
  ADD CONSTRAINT "fk_goodsreceipt_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceipt"
  ADD CONSTRAINT "fk_goodsreceipt_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceipt"
  ADD CONSTRAINT "fk_goodsreceipt_supplierid" FOREIGN KEY ("hospitalId", "supplierId")
  REFERENCES "Supplier" ("hospitalId", "supplierId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceipt"
  ADD CONSTRAINT "fk_goodsreceipt_receivedbyuserid" FOREIGN KEY ("receivedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceiptLine"
  ADD CONSTRAINT "fk_goodsreceiptline_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceiptLine"
  ADD CONSTRAINT "fk_goodsreceiptline_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceiptLine"
  ADD CONSTRAINT "fk_goodsreceiptline_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceiptLine"
  ADD CONSTRAINT "fk_goodsreceiptline_goodsreceiptid" FOREIGN KEY ("hospitalId", "goodsReceiptId")
  REFERENCES "GoodsReceipt" ("hospitalId", "goodsReceiptId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GoodsReceiptLine"
  ADD CONSTRAINT "fk_goodsreceiptline_medicineid" FOREIGN KEY ("medicineId")
  REFERENCES "Medicine" ("medicineId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilizationLoad"
  ADD CONSTRAINT "fk_sterilizationload_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilizationLoad"
  ADD CONSTRAINT "fk_sterilizationload_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilizationLoad"
  ADD CONSTRAINT "fk_sterilizationload_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilizationLoad"
  ADD CONSTRAINT "fk_sterilizationload_machineassetid" FOREIGN KEY ("hospitalId", "machineAssetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilePack"
  ADD CONSTRAINT "fk_sterilepack_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilePack"
  ADD CONSTRAINT "fk_sterilepack_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilePack"
  ADD CONSTRAINT "fk_sterilepack_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SterilePack"
  ADD CONSTRAINT "fk_sterilepack_sterilizationloadid" FOREIGN KEY ("hospitalId", "sterilizationLoadId")
  REFERENCES "SterilizationLoad" ("hospitalId", "sterilizationLoadId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodDonor"
  ADD CONSTRAINT "fk_blooddonor_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodDonor"
  ADD CONSTRAINT "fk_blooddonor_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodDonor"
  ADD CONSTRAINT "fk_blooddonor_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodDonor"
  ADD CONSTRAINT "fk_blooddonor_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodDonor"
  ADD CONSTRAINT "fk_blooddonor_screenedbyuserid" FOREIGN KEY ("screenedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodUnit"
  ADD CONSTRAINT "fk_bloodunit_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodUnit"
  ADD CONSTRAINT "fk_bloodunit_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodUnit"
  ADD CONSTRAINT "fk_bloodunit_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BloodUnit"
  ADD CONSTRAINT "fk_bloodunit_blooddonorid" FOREIGN KEY ("hospitalId", "bloodDonorId")
  REFERENCES "BloodDonor" ("hospitalId", "bloodDonorId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_bloodunitid" FOREIGN KEY ("hospitalId", "bloodUnitId")
  REFERENCES "BloodUnit" ("hospitalId", "bloodUnitId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrossmatchReservation"
  ADD CONSTRAINT "fk_crossmatchreservation_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_bloodunitid" FOREIGN KEY ("hospitalId", "bloodUnitId")
  REFERENCES "BloodUnit" ("hospitalId", "bloodUnitId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionEvent"
  ADD CONSTRAINT "fk_transfusionevent_administeredbyuserid" FOREIGN KEY ("administeredByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionReaction"
  ADD CONSTRAINT "fk_transfusionreaction_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionReaction"
  ADD CONSTRAINT "fk_transfusionreaction_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionReaction"
  ADD CONSTRAINT "fk_transfusionreaction_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionReaction"
  ADD CONSTRAINT "fk_transfusionreaction_transfusioneventid" FOREIGN KEY ("hospitalId", "transfusionEventId")
  REFERENCES "TransfusionEvent" ("hospitalId", "transfusionEventId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransfusionReaction"
  ADD CONSTRAINT "fk_transfusionreaction_reportedbyuserid" FOREIGN KEY ("reportedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DialysisSession"
  ADD CONSTRAINT "fk_dialysissession_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EndoscopySession"
  ADD CONSTRAINT "fk_endoscopysession_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EndoscopySession"
  ADD CONSTRAINT "fk_endoscopysession_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EndoscopySession"
  ADD CONSTRAINT "fk_endoscopysession_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EndoscopySession"
  ADD CONSTRAINT "fk_endoscopysession_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EndoscopySession"
  ADD CONSTRAINT "fk_endoscopysession_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapyPlan"
  ADD CONSTRAINT "fk_therapyplan_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapyPlan"
  ADD CONSTRAINT "fk_therapyplan_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapyPlan"
  ADD CONSTRAINT "fk_therapyplan_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapyPlan"
  ADD CONSTRAINT "fk_therapyplan_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapyPlan"
  ADD CONSTRAINT "fk_therapyplan_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapySession"
  ADD CONSTRAINT "fk_therapysession_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapySession"
  ADD CONSTRAINT "fk_therapysession_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapySession"
  ADD CONSTRAINT "fk_therapysession_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapySession"
  ADD CONSTRAINT "fk_therapysession_therapyplanid" FOREIGN KEY ("hospitalId", "therapyPlanId")
  REFERENCES "TherapyPlan" ("hospitalId", "therapyPlanId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TherapySession"
  ADD CONSTRAINT "fk_therapysession_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Roster"
  ADD CONSTRAINT "fk_roster_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Roster"
  ADD CONSTRAINT "fk_roster_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Roster"
  ADD CONSTRAINT "fk_roster_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Roster"
  ADD CONSTRAINT "fk_roster_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_rosterid" FOREIGN KEY ("hospitalId", "rosterId")
  REFERENCES "Roster" ("hospitalId", "rosterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ShiftAssignment"
  ADD CONSTRAINT "fk_shiftassignment_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_shiftassignmentid" FOREIGN KEY ("hospitalId", "shiftAssignmentId")
  REFERENCES "ShiftAssignment" ("hospitalId", "shiftAssignmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "fk_attendanceevent_recordedbyuserid" FOREIGN KEY ("recordedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "fk_leaverequest_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "fk_leaverequest_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "fk_leaverequest_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "fk_leaverequest_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "fk_leaverequest_decidedbyuserid" FOREIGN KEY ("decidedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingRecord"
  ADD CONSTRAINT "fk_trainingrecord_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingRecord"
  ADD CONSTRAINT "fk_trainingrecord_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingRecord"
  ADD CONSTRAINT "fk_trainingrecord_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingRecord"
  ADD CONSTRAINT "fk_trainingrecord_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CoverageDemand"
  ADD CONSTRAINT "fk_coveragedemand_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CoverageDemand"
  ADD CONSTRAINT "fk_coveragedemand_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CoverageDemand"
  ADD CONSTRAINT "fk_coveragedemand_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CoverageDemand"
  ADD CONSTRAINT "fk_coveragedemand_hospitaldepartmentid" FOREIGN KEY ("hospitalId", "hospitalDepartmentId")
  REFERENCES "HospitalDepartment" ("hospitalId", "hospitalDepartmentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FairnessLedger"
  ADD CONSTRAINT "fk_fairnessledger_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FairnessLedger"
  ADD CONSTRAINT "fk_fairnessledger_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FairnessLedger"
  ADD CONSTRAINT "fk_fairnessledger_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FairnessLedger"
  ADD CONSTRAINT "fk_fairnessledger_rosterid" FOREIGN KEY ("hospitalId", "rosterId")
  REFERENCES "Roster" ("hospitalId", "rosterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FairnessLedger"
  ADD CONSTRAINT "fk_fairnessledger_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffTransferOrder"
  ADD CONSTRAINT "fk_stafftransferorder_userid" FOREIGN KEY ("userId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffTransferOrder"
  ADD CONSTRAINT "fk_stafftransferorder_fromhospitalid" FOREIGN KEY ("fromHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffTransferOrder"
  ADD CONSTRAINT "fk_stafftransferorder_tohospitalid" FOREIGN KEY ("toHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffTransferOrder"
  ADD CONSTRAINT "fk_stafftransferorder_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset"
  ADD CONSTRAINT "fk_asset_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset"
  ADD CONSTRAINT "fk_asset_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset"
  ADD CONSTRAINT "fk_asset_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceTicket"
  ADD CONSTRAINT "fk_maintenanceticket_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceTicket"
  ADD CONSTRAINT "fk_maintenanceticket_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceTicket"
  ADD CONSTRAINT "fk_maintenanceticket_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceTicket"
  ADD CONSTRAINT "fk_maintenanceticket_assetid" FOREIGN KEY ("hospitalId", "assetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceTicket"
  ADD CONSTRAINT "fk_maintenanceticket_reportedbyuserid" FOREIGN KEY ("reportedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_maintenanceticketid" FOREIGN KEY ("hospitalId", "maintenanceTicketId")
  REFERENCES "MaintenanceTicket" ("hospitalId", "maintenanceTicketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_assignedtodeploymentid" FOREIGN KEY ("hospitalId", "assignedToDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceAssignment"
  ADD CONSTRAINT "fk_maintenanceassignment_assignedbyuserid" FOREIGN KEY ("assignedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairWorkLog"
  ADD CONSTRAINT "fk_repairworklog_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairWorkLog"
  ADD CONSTRAINT "fk_repairworklog_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairWorkLog"
  ADD CONSTRAINT "fk_repairworklog_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairWorkLog"
  ADD CONSTRAINT "fk_repairworklog_maintenanceticketid" FOREIGN KEY ("hospitalId", "maintenanceTicketId")
  REFERENCES "MaintenanceTicket" ("hospitalId", "maintenanceTicketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairWorkLog"
  ADD CONSTRAINT "fk_repairworklog_technicianuserid" FOREIGN KEY ("technicianUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairVerification"
  ADD CONSTRAINT "fk_repairverification_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairVerification"
  ADD CONSTRAINT "fk_repairverification_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairVerification"
  ADD CONSTRAINT "fk_repairverification_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairVerification"
  ADD CONSTRAINT "fk_repairverification_maintenanceticketid" FOREIGN KEY ("hospitalId", "maintenanceTicketId")
  REFERENCES "MaintenanceTicket" ("hospitalId", "maintenanceTicketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairVerification"
  ADD CONSTRAINT "fk_repairverification_verifiedbyuserid" FOREIGN KEY ("verifiedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ITSupportTicket"
  ADD CONSTRAINT "fk_itsupportticket_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ITSupportTicket"
  ADD CONSTRAINT "fk_itsupportticket_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ITSupportTicket"
  ADD CONSTRAINT "fk_itsupportticket_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ITSupportTicket"
  ADD CONSTRAINT "fk_itsupportticket_reportedbyuserid" FOREIGN KEY ("reportedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeSchedule"
  ADD CONSTRAINT "fk_feeschedule_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeSchedule"
  ADD CONSTRAINT "fk_feeschedule_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeScheduleVersion"
  ADD CONSTRAINT "fk_feescheduleversion_feescheduleid" FOREIGN KEY ("feeScheduleId")
  REFERENCES "FeeSchedule" ("feeScheduleId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeScheduleVersion"
  ADD CONSTRAINT "fk_feescheduleversion_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeLine"
  ADD CONSTRAINT "fk_feeline_feescheduleversionid" FOREIGN KEY ("feeScheduleVersionId")
  REFERENCES "FeeScheduleVersion" ("feeScheduleVersionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_feescheduleversionid" FOREIGN KEY ("feeScheduleVersionId")
  REFERENCES "FeeScheduleVersion" ("feeScheduleVersionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingLedger"
  ADD CONSTRAINT "fk_billingledger_postedbyuserid" FOREIGN KEY ("postedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "fk_invoice_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "fk_invoice_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "fk_invoice_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "fk_invoice_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "fk_invoice_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceLine"
  ADD CONSTRAINT "fk_invoiceline_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceLine"
  ADD CONSTRAINT "fk_invoiceline_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceLine"
  ADD CONSTRAINT "fk_invoiceline_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceLine"
  ADD CONSTRAINT "fk_invoiceline_invoiceid" FOREIGN KEY ("hospitalId", "invoiceId")
  REFERENCES "Invoice" ("hospitalId", "invoiceId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceLine"
  ADD CONSTRAINT "fk_invoiceline_billingledgerid" FOREIGN KEY ("hospitalId", "billingLedgerId")
  REFERENCES "BillingLedger" ("hospitalId", "billingLedgerId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentTransaction"
  ADD CONSTRAINT "fk_paymenttransaction_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentTransaction"
  ADD CONSTRAINT "fk_paymenttransaction_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentTransaction"
  ADD CONSTRAINT "fk_paymenttransaction_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentTransaction"
  ADD CONSTRAINT "fk_paymenttransaction_invoiceid" FOREIGN KEY ("hospitalId", "invoiceId")
  REFERENCES "Invoice" ("hospitalId", "invoiceId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentTransaction"
  ADD CONSTRAINT "fk_paymenttransaction_receivedbyuserid" FOREIGN KEY ("receivedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DigitalReceipt"
  ADD CONSTRAINT "fk_digitalreceipt_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DigitalReceipt"
  ADD CONSTRAINT "fk_digitalreceipt_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DigitalReceipt"
  ADD CONSTRAINT "fk_digitalreceipt_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DigitalReceipt"
  ADD CONSTRAINT "fk_digitalreceipt_paymenttransactionid" FOREIGN KEY ("hospitalId", "paymentTransactionId")
  REFERENCES "PaymentTransaction" ("hospitalId", "paymentTransactionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_paymenttransactionid" FOREIGN KEY ("hospitalId", "paymentTransactionId")
  REFERENCES "PaymentTransaction" ("hospitalId", "paymentTransactionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RefundRequest"
  ADD CONSTRAINT "fk_refundrequest_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_billingledgerid" FOREIGN KEY ("hospitalId", "billingLedgerId")
  REFERENCES "BillingLedger" ("hospitalId", "billingLedgerId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialAdjustment"
  ADD CONSTRAINT "fk_financialadjustment_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashierShift"
  ADD CONSTRAINT "fk_cashiershift_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashierShift"
  ADD CONSTRAINT "fk_cashiershift_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashierShift"
  ADD CONSTRAINT "fk_cashiershift_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashierShift"
  ADD CONSTRAINT "fk_cashiershift_cashieruserid" FOREIGN KEY ("cashierUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DailyReconciliation"
  ADD CONSTRAINT "fk_dailyreconciliation_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DailyReconciliation"
  ADD CONSTRAINT "fk_dailyreconciliation_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DailyReconciliation"
  ADD CONSTRAINT "fk_dailyreconciliation_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DailyReconciliation"
  ADD CONSTRAINT "fk_dailyreconciliation_preparedbyuserid" FOREIGN KEY ("preparedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DailyReconciliation"
  ADD CONSTRAINT "fk_dailyreconciliation_reviewedbyuserid" FOREIGN KEY ("reviewedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayerClaim"
  ADD CONSTRAINT "fk_payerclaim_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayerClaim"
  ADD CONSTRAINT "fk_payerclaim_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayerClaim"
  ADD CONSTRAINT "fk_payerclaim_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayerClaim"
  ADD CONSTRAINT "fk_payerclaim_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientComplaint"
  ADD CONSTRAINT "fk_patientcomplaint_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientComplaint"
  ADD CONSTRAINT "fk_patientcomplaint_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientComplaint"
  ADD CONSTRAINT "fk_patientcomplaint_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientComplaint"
  ADD CONSTRAINT "fk_patientcomplaint_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientComplaint"
  ADD CONSTRAINT "fk_patientcomplaint_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_patientcomplaintid" FOREIGN KEY ("hospitalId", "patientComplaintId")
  REFERENCES "PatientComplaint" ("hospitalId", "patientComplaintId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_assignedtouserid" FOREIGN KEY ("assignedToUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintAssignment"
  ADD CONSTRAINT "fk_complaintassignment_assignedbyuserid" FOREIGN KEY ("assignedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintEvent"
  ADD CONSTRAINT "fk_complaintevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintEvent"
  ADD CONSTRAINT "fk_complaintevent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintEvent"
  ADD CONSTRAINT "fk_complaintevent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintEvent"
  ADD CONSTRAINT "fk_complaintevent_patientcomplaintid" FOREIGN KEY ("hospitalId", "patientComplaintId")
  REFERENCES "PatientComplaint" ("hospitalId", "patientComplaintId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ComplaintEvent"
  ADD CONSTRAINT "fk_complaintevent_actoruserid" FOREIGN KEY ("actorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_targetpatientidentityid" FOREIGN KEY ("targetPatientIdentityId")
  REFERENCES "PatientIdentity" ("patientIdentityId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_requestedbyuserid" FOREIGN KEY ("requestedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordCorrectionRequest"
  ADD CONSTRAINT "fk_recordcorrectionrequest_reviewedbyuserid" FOREIGN KEY ("reviewedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_recordcorrectionrequestid" FOREIGN KEY ("hospitalId", "recordCorrectionRequestId")
  REFERENCES "RecordCorrectionRequest" ("hospitalId", "recordCorrectionRequestId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_patientidentityid" FOREIGN KEY ("patientIdentityId")
  REFERENCES "PatientIdentity" ("patientIdentityId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "fk_recordamendment_appliedbyuserid" FOREIGN KEY ("appliedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "IntegrationProviderConfig"
  ADD CONSTRAINT "fk_integrationproviderconfig_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OutboxEvent"
  ADD CONSTRAINT "fk_outboxevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "IntegrationAttempt"
  ADD CONSTRAINT "fk_integrationattempt_outboxeventid" FOREIGN KEY ("outboxEventId")
  REFERENCES "OutboxEvent" ("outboxEventId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReconciliationCase"
  ADD CONSTRAINT "fk_reconciliationcase_assignedtouserid" FOREIGN KEY ("assignedToUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Notification"
  ADD CONSTRAINT "fk_notification_recipientuserid" FOREIGN KEY ("recipientUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Notification"
  ADD CONSTRAINT "fk_notification_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "fk_auditevent_actoruserid" FOREIGN KEY ("actorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "fk_auditevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SecurityAlert"
  ADD CONSTRAINT "fk_securityalert_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SecurityAlert"
  ADD CONSTRAINT "fk_securityalert_actoruserid" FOREIGN KEY ("actorUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SecurityAlert"
  ADD CONSTRAINT "fk_securityalert_assignedtouserid" FOREIGN KEY ("assignedToUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ModuleHealthStatus"
  ADD CONSTRAINT "fk_modulehealthstatus_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ModuleHealthStatus"
  ADD CONSTRAINT "fk_modulehealthstatus_changedbyuserid" FOREIGN KEY ("changedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalGoLiveCheck"
  ADD CONSTRAINT "fk_hospitalgolivecheck_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalGoLiveCheck"
  ADD CONSTRAINT "fk_hospitalgolivecheck_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalGoLiveCheck"
  ADD CONSTRAINT "fk_hospitalgolivecheck_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalGoLiveCheck"
  ADD CONSTRAINT "fk_hospitalgolivecheck_testedbyuserid" FOREIGN KEY ("testedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalGoLiveCheck"
  ADD CONSTRAINT "fk_hospitalgolivecheck_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalConfigurationVersion"
  ADD CONSTRAINT "fk_hospitalconfigurationversion_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalConfigurationVersion"
  ADD CONSTRAINT "fk_hospitalconfigurationversion_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalConfigurationVersion"
  ADD CONSTRAINT "fk_hospitalconfigurationversion_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalConfigurationVersion"
  ADD CONSTRAINT "fk_hospitalconfigurationversion_changedbyuserid" FOREIGN KEY ("changedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalConfigurationVersion"
  ADD CONSTRAINT "fk_hospitalconfigurationversion_approvedbyuserid" FOREIGN KEY ("approvedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportCrewAssignment"
  ADD CONSTRAINT "fk_transportcrewassignment_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportCrewAssignment"
  ADD CONSTRAINT "fk_transportcrewassignment_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportCrewAssignment"
  ADD CONSTRAINT "fk_transportcrewassignment_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportCrewAssignment"
  ADD CONSTRAINT "fk_transportcrewassignment_transportrunid" FOREIGN KEY ("hospitalId", "transportRunId")
  REFERENCES "TransportRun" ("hospitalId", "transportRunId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportCrewAssignment"
  ADD CONSTRAINT "fk_transportcrewassignment_staffdeploymentid" FOREIGN KEY ("hospitalId", "staffDeploymentId")
  REFERENCES "StaffDeployment" ("hospitalId", "staffDeploymentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DietOrder"
  ADD CONSTRAINT "fk_dietorder_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DietOrder"
  ADD CONSTRAINT "fk_dietorder_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DietOrder"
  ADD CONSTRAINT "fk_dietorder_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DietOrder"
  ADD CONSTRAINT "fk_dietorder_admissionid" FOREIGN KEY ("hospitalId", "admissionId")
  REFERENCES "Admission" ("hospitalId", "admissionId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DietOrder"
  ADD CONSTRAINT "fk_dietorder_orderedbyuserid" FOREIGN KEY ("orderedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_sourcehospitalid" FOREIGN KEY ("sourceHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_destinationhospitalid" FOREIGN KEY ("destinationHospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TransportRun"
  ADD CONSTRAINT "fk_transportrun_vehicleassetid" FOREIGN KEY ("hospitalId", "vehicleAssetId")
  REFERENCES "Asset" ("hospitalId", "assetId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MortuaryCase"
  ADD CONSTRAINT "fk_mortuarycase_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MortuaryCase"
  ADD CONSTRAINT "fk_mortuarycase_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MortuaryCase"
  ADD CONSTRAINT "fk_mortuarycase_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MortuaryCase"
  ADD CONSTRAINT "fk_mortuarycase_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MortuaryCase"
  ADD CONSTRAINT "fk_mortuarycase_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_createdbyuserid" FOREIGN KEY ("createdByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_updatedbyuserid" FOREIGN KEY ("updatedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_encounterid" FOREIGN KEY ("hospitalId", "encounterId")
  REFERENCES "Encounter" ("hospitalId", "encounterId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_wardid" FOREIGN KEY ("hospitalId", "wardId")
  REFERENCES "Ward" ("hospitalId", "wardId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InfectionControlEvent"
  ADD CONSTRAINT "fk_infectioncontrolevent_reportedbyuserid" FOREIGN KEY ("reportedByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImmunizationRecord"
  ADD CONSTRAINT "fk_immunizationrecord_patientid" FOREIGN KEY ("patientId")
  REFERENCES "Patient" ("patientId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImmunizationRecord"
  ADD CONSTRAINT "fk_immunizationrecord_hospitalid" FOREIGN KEY ("hospitalId")
  REFERENCES "Hospital" ("hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ImmunizationRecord"
  ADD CONSTRAINT "fk_immunizationrecord_administeredbyuserid" FOREIGN KEY ("administeredByUserId")
  REFERENCES "GlobalUser" ("userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- -----------------------------------------------------------------------------
-- Supplemental partial unique, check, exclusion, and append-only constraints
-- -----------------------------------------------------------------------------

-- PAT-004: only one active primary identity row per patient.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_patient_identity_primary_per_patient"
  ON "PatientIdentity" ("patientId")
  WHERE "isPrimary" = TRUE;

-- BED-001 / BED-002: an admission and a bed can each have at most one active assignment.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_bed_assignment_active_per_bed"
  ON "BedAssignment" ("bedId")
  WHERE "assignmentStatus" = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS "uq_bed_assignment_active_per_admission"
  ON "BedAssignment" ("admissionId")
  WHERE "assignmentStatus" = 'ACTIVE';

-- ROLE-001: scope discriminator must agree with populated scope foreign keys.
ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "ck_user_role_assignment_scope_columns"
  CHECK (
    ("scopeType" = 'PROVINCE' AND "districtId" IS NULL AND "hospitalId" IS NULL)
    OR ("scopeType" = 'DISTRICT' AND "districtId" IS NOT NULL AND "hospitalId" IS NULL)
    OR ("scopeType" = 'HOSPITAL' AND "districtId" IS NULL AND "hospitalId" IS NOT NULL)
  );

-- ROLE-002: disallow overlapping active/pending duplicate assignments at the same scope.
-- Separate predicates avoid treating NULL scope IDs as equal through a synthetic sentinel.
ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "ex_user_role_assignment_province_period"
  EXCLUDE USING gist (
    "userId" WITH =,
    "roleId" WITH =,
    tstzrange("validFrom", COALESCE("validTo", 'infinity'::timestamptz), '[)') WITH &&
  )
  WHERE ("scopeType" = 'PROVINCE' AND "status" IN ('PENDING', 'ACTIVE'));

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "ex_user_role_assignment_district_period"
  EXCLUDE USING gist (
    "userId" WITH =,
    "roleId" WITH =,
    "districtId" WITH =,
    tstzrange("validFrom", COALESCE("validTo", 'infinity'::timestamptz), '[)') WITH &&
  )
  WHERE ("scopeType" = 'DISTRICT' AND "status" IN ('PENDING', 'ACTIVE'));

ALTER TABLE "UserRoleAssignment"
  ADD CONSTRAINT "ex_user_role_assignment_hospital_period"
  EXCLUDE USING gist (
    "userId" WITH =,
    "roleId" WITH =,
    "hospitalId" WITH =,
    tstzrange("validFrom", COALESCE("validTo", 'infinity'::timestamptz), '[)') WITH &&
  )
  WHERE ("scopeType" = 'HOSPITAL' AND "status" IN ('PENDING', 'ACTIVE'));

-- SCH-001: active OT/resource reservations cannot overlap for the same resource.
ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ck_resource_reservation_time_order"
  CHECK ("endAt" > "startAt");

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ck_resource_reservation_target_matches_type"
  CHECK (
    ("targetType" = 'STAFF' AND "staffDeploymentId" IS NOT NULL AND num_nonnulls("staffDeploymentId", "otTheatreId", "assetId", "recoverySlotId", "bedClassCode") = 1)
    OR ("targetType" = 'THEATRE' AND "otTheatreId" IS NOT NULL AND num_nonnulls("staffDeploymentId", "otTheatreId", "assetId", "recoverySlotId", "bedClassCode") = 1)
    OR ("targetType" = 'ASSET' AND "assetId" IS NOT NULL AND num_nonnulls("staffDeploymentId", "otTheatreId", "assetId", "recoverySlotId", "bedClassCode") = 1)
    OR ("targetType" = 'RECOVERY_SLOT' AND "recoverySlotId" IS NOT NULL AND num_nonnulls("staffDeploymentId", "otTheatreId", "assetId", "recoverySlotId", "bedClassCode") = 1)
    OR ("targetType" = 'BED_CLASS' AND "bedClassCode" IS NOT NULL AND num_nonnulls("staffDeploymentId", "otTheatreId", "assetId", "recoverySlotId", "bedClassCode") = 1)
  );

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ex_resource_reservation_staff_period"
  EXCLUDE USING gist (
    "hospitalId" WITH =,
    "staffDeploymentId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("targetType" = 'STAFF' AND "status" IN ('HELD', 'CONFIRMED'));

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ex_resource_reservation_theatre_period"
  EXCLUDE USING gist (
    "hospitalId" WITH =,
    "otTheatreId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("targetType" = 'THEATRE' AND "status" IN ('HELD', 'CONFIRMED'));

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ex_resource_reservation_asset_period"
  EXCLUDE USING gist (
    "hospitalId" WITH =,
    "assetId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("targetType" = 'ASSET' AND "status" IN ('HELD', 'CONFIRMED'));

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ex_resource_reservation_recovery_period"
  EXCLUDE USING gist (
    "hospitalId" WITH =,
    "recoverySlotId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("targetType" = 'RECOVERY_SLOT' AND "status" IN ('HELD', 'CONFIRMED'));

ALTER TABLE "ResourceReservation"
  ADD CONSTRAINT "ex_resource_reservation_bed_class_period"
  EXCLUDE USING gist (
    "hospitalId" WITH =,
    "bedClassCode" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE ("targetType" = 'BED_CLASS' AND "status" IN ('HELD', 'CONFIRMED'));

-- RES-001: typed target references must agree with targetType (not a generic table/id pair).
ALTER TABLE "ClinicalAmendment"
  ADD CONSTRAINT "ck_clinical_amendment_target_matches_type"
  CHECK (
    ("targetType" = 'CLINICAL_NOTE' AND "clinicalNoteId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
    OR ("targetType" = 'DIAGNOSIS' AND "diagnosisId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
    OR ("targetType" = 'VITAL_OBSERVATION' AND "vitalObservationId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
    OR ("targetType" = 'MEDICATION_ORDER' AND "medicationOrderId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
    OR ("targetType" = 'REFERRAL' AND "referralId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
    OR ("targetType" = 'DISCHARGE_SUMMARY' AND "dischargeSummaryId" IS NOT NULL AND num_nonnulls("clinicalNoteId", "diagnosisId", "vitalObservationId", "medicationOrderId", "referralId", "dischargeSummaryId") = 1)
  );

ALTER TABLE "RecordAmendment"
  ADD CONSTRAINT "ck_record_amendment_target_matches_type"
  CHECK (
    ("targetType" = 'PATIENT' AND "patientId" IS NOT NULL AND "patientIdentityId" IS NULL)
    OR ("targetType" = 'PATIENT_IDENTITY' AND "patientIdentityId" IS NOT NULL AND "patientId" IS NULL)
  );

-- FIN-001: effective fee periods cannot overlap for approved/active versions of one schedule.
ALTER TABLE "FeeScheduleVersion"
  ADD CONSTRAINT "ck_fee_schedule_version_period_order"
  CHECK ("effectiveTo" IS NULL OR "effectiveTo" > "effectiveFrom");

ALTER TABLE "FeeScheduleVersion"
  ADD CONSTRAINT "ex_fee_schedule_version_periods"
  EXCLUDE USING gist (
    "feeScheduleId" WITH =,
    tstzrange("effectiveFrom", COALESCE("effectiveTo", 'infinity'::timestamptz), '[)') WITH &&
  )
  WHERE ("status" IN ('APPROVED', 'ACTIVE'));

-- Append-only histories: corrections/reversals are new rows, not updates/deletes.
CREATE OR REPLACE FUNCTION "reject_append_only_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; create a compensating or amendment record instead.', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "trg_patient_merge_event_immutable"
  BEFORE UPDATE OR DELETE ON "PatientMergeEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_queue_event_immutable"
  BEFORE UPDATE OR DELETE ON "QueueEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_stock_ledger_immutable"
  BEFORE UPDATE OR DELETE ON "StockLedger"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_attendance_event_immutable"
  BEFORE UPDATE OR DELETE ON "AttendanceEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_repair_work_log_immutable"
  BEFORE UPDATE OR DELETE ON "RepairWorkLog"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_complaint_event_immutable"
  BEFORE UPDATE OR DELETE ON "ComplaintEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_clinical_amendment_immutable"
  BEFORE UPDATE OR DELETE ON "ClinicalAmendment"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_report_amendment_immutable"
  BEFORE UPDATE OR DELETE ON "ReportAmendment"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_record_amendment_immutable"
  BEFORE UPDATE OR DELETE ON "RecordAmendment"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();

CREATE TRIGGER "trg_audit_event_immutable"
  BEFORE UPDATE OR DELETE ON "AuditEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_append_only_mutation"();



-- Intentionally not encoded here and must remain separate reviewed work:
-- * HousekeepingTask targetType='OTHER' has no typed target FK in DB v0.1; owner must resolve DB-TBD-21.
-- * Hospital ACTIVE transition depends on related checklist/approval evidence and must be guarded by domain command + tests.
-- * Outbox enqueue atomicity belongs in the same business transaction, not an after-commit worker action.
-- * Tenant RLS policies require an approved transaction-scoped tenant context and privileged bypass policy.
-- * Provider, clinical, finance, retention and terminology policies remain owner-controlled TBDs.

COMMIT;
