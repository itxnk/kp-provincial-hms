<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M10 — IPD, Wards, Beds, Transfers and Discharge

**Accountable owner: **Inpatient Operations / Nursing and Admission Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Convert a clinical admission decision into a safe, traceable inpatient episode with conflict-free bed assignment, transfers, discharge and cleaning. |
| In scope | Admission request/confirmation; wards and bed classes; bed availability; atomic allocation; BedAssignment history; transfer; shortage/overflow work item; inpatient care linkage; discharge summary and instructions; bed cleaning/housekeeping handover. |
| Out of scope / boundaries | Clinical decision to admit/discharge itself (M04); OT case scheduling (M11); technical maintenance (M14); payer provider round-trip (M16/M18). |
| Actors | Consultant; authorized MO/TMO; Admission Officer; Bed Manager; Nurse/ward staff; Housekeeping; Hospital Admin for resource configuration; Director/MS for delegated operational approvals. |
| Screens / user surfaces | Admission request/approval; bed availability board/map; ward census; allocate/transfer bed; bed assignment history; bed shortage escalation; inpatient encounter; discharge summary/signature; housekeeping turnover and readiness. |
| Canonical data ownership | Admission, Ward, Bed, BedAssignment, WardTransfer, HousekeepingTask, Encounter, DischargeSummary, Referral, Asset; BillingLedger and PayerClaim references. |
| Primary workflow | Clinician decides and requests admission -> validate required specialty/bed class -> lock/select eligible bed -> commit Admission + BedAssignment + Bed state + Encounter transition atomically -> inpatient treatment continues -> transfer creates a new assignment and closes prior interval -> clinician signs discharge summary -> final medication/instructions/clearance -> release bed to CLEANING -> housekeeping task completed/verified -> bed AVAILABLE only if cleaning and technical holds cleared. |
| Business rules / validations | OPD-to-IPD retains source encounter and creates linked admission. At most one active BedAssignment per bed and per admission. Specialist/neonatal/ICU constraints cannot be silently downgraded. If no suitable bed, record shortage/overflow and escalate. Bed transfer preserves previous history. Payer claim cannot block clinical discharge or bed release. |
| Permissions / authorization | admission.request; admission.confirm (authorized clinician); bed.assignment.manage (authorized bed allocator); ward.transfer; discharge.sign (authorized clinician); housekeeping.task.update. Hospital Admin configures beds but does not make clinical admission decisions. |
| Commands / queries [PROPOSED] | [PROPOSED] requestAdmission; confirmAdmission; findEligibleBeds; allocateBed; transferPatient; releaseBed; createDischargeWorkflow; signDischargeSummary; requestHousekeeping; verifyBedTurnover. |
| Events [PROPOSED] | [PROPOSED] admission.requested; admission.confirmed; bed.assignment.created/released; bed.shortage.created; ward.transfer.completed; discharge.summary.signed; bed.turnover.verified. |
| Failure / degraded behaviour | Bed allocation uses PostgreSQL transaction/row lock such as `FOR UPDATE SKIP LOCKED`; race returns updated availability. No partial admission/bed commit. Technical hold or cleaning state blocks bed availability. Payment/payer outage does not block clinician discharge. |
| Acceptance / verification | [SOURCE] IPD-001..012; BR-011; INT-009. Test OPD-to-IPD preservation, concurrent allocation, no double occupancy, history, safe fallback, transfer, discharge sign, cleaning before availability and payer outage independence. |
| Open decisions / owner | [TBD] Bed classes and fallback policy by facility; ICU/neonatal and isolation eligibility; overflow approval path; admission clerical fields; discharge administrative clearance rules; cleaning verification details. |
| SRS traceability | IPD-001..012; ENC-001..005; OT-001..013; FIN-001..015; BR-011; AUD-002 |
