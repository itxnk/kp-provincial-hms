<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M02 — Hospital Registry, Configuration and Onboarding

**Accountable owner: **Hospital Registry / Onboarding Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Add hospitals as configuration data and ensure each facility is independently configured, tested, approved and activated. |
| In scope | Global hospital registry; slug and official codes; district/tier/status; enabled departments and service capabilities; wards, beds, theatres, PACU, lab, imaging, pharmacy, store, assets and local settings; onboarding checklist, test evidence, UAT, training and go-live approvals. |
| Out of scope / boundaries | A separate database/deployment per hospital; creating code forks per hospital; assuming every hospital offers all 41 services; hospital clinical care or payroll. |
| Actors | Provincial Super Admin; Provincial Policy Authority; Hospital Admin; Hospital Director/MS; onboarding lead; technical tester; end-user testers for doctor, nurse, receptionist, diagnostic, pharmacy, finance, HR, works and IT roles. |
| Screens / user surfaces | Global hospital directory; create/edit hospital; facility profile; department/service enablement; resource setup wizard; local config/version view; onboarding checklist; test evidence; UAT sign-off; go-live approval and status timeline. |
| Canonical data ownership | District, Hospital, DepartmentTemplate, HospitalDepartment, HospitalConfigurationVersion, HospitalGoLiveCheck; Ward, Bed, OtTheatre, ImagingResource, Asset and local catalogues where configured. |
| Primary workflow | Create registry record -> set official details and district/tier -> enable only actual services -> configure departments, wards/resources, staff/roles, schedules, queues, fees, stocks and local settings -> run technical tests -> run role-based end-user UAT -> close critical/high defects -> training and operational readiness -> authorized approval -> ACTIVE. |
| Business rules / validations | Any number of hospitals; unique hospitalId and slug. Hospital status follows DRAFT, CONFIGURING, TESTING, READY_FOR_APPROVAL, ACTIVE, SUSPENDED, RETIRED. Disabled services cannot be booked. Activation blocked until mandatory checklist/evidence and approval complete. Example hospital names in architecture are examples, not hard-coded limits. |
| Permissions / authorization | hospital.registry.create/update; hospital.configuration.manage; hospital.onboarding.manage; hospital.activation.approve. Super Admin global, Hospital Admin own facility, Director/MS local approval under delegation. |
| Commands / queries [PROPOSED] | [PROPOSED] createHospital; updateHospitalProfile; configureDepartment; enableService; publishHospitalConfiguration; createGoLiveCheck; recordTestEvidence; approveHospitalActivation; getHospitalBySlug; getOnboardingStatus. |
| Events [PROPOSED] | [PROPOSED] hospital.created; hospital.department.enabled; hospital.configuration.published; hospital.go_live_check.completed; hospital.activated; hospital.suspended. |
| Failure / degraded behaviour | Incomplete onboarding blocks activation. A failed module or resource test remains visible as FAILED and cannot be marked passed without evidence/authorized waiver. A new hospital must not impair existing tenants. Module-specific health does not automatically deactivate the whole facility unless a critical dependency is unavailable. |
| Acceptance / verification | [SOURCE] ORG-001..008. Add a test hospital using configuration only; ensure no code branch/new DB; disabled service not selectable; checklist retained; end-user tests recorded; activate only after authorized gates. |
| Open decisions / owner | [TBD] First pilot hospital; exact mandatory checklists by facility tier; which go-live approver is authorized; official hospital codes and facility registry; mandatory evidence templates; training completion criteria. |
| SRS traceability | ORG-001..008; REP-006; AUD-005; BR-006; NFR-OPS-001..002 |
