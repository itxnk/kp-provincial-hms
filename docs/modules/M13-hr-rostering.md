<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M13 — HR, Staff Deployment, Attendance and Rostering

**Accountable owner: **HR / Workforce Planning Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Maintain one staff identity province-wide, manage hospital deployments and produce equitable, feasible rosters with human approval. |
| In scope | Global staff account reference; dated StaffDeployment; department/job/specialty/qualification assignment; staff transfer; leave; skills/training; attendance events; coverage demand; weekly roster generation; hard constraints; fairness ledger; human review, approval, versioned publication and notifications. |
| Out of scope / boundaries | Full payroll and double-entry accounting (out of initial scope); account authentication engine (M01); clinical schedule approval/OT allocator (M06/M11), although its published availability consumes staff schedules. |
| Actors | Provincial HR authority where appointed; Hospital Admin; Hospital Director/MS or delegate; HR officer; department lead; staff member; roster solver service. |
| Screens / user surfaces | Staff directory/deployment; staff profile; qualifications and expiry; transfer order; leave request/approval; attendance corrections; coverage demand; roster draft; constraint/conflict view; fairness ledger; approval/publish history; personal roster. |
| Canonical data ownership | GlobalUser, StaffDeployment, StaffSpecialtyQualification, StaffTransferOrder, Roster, ShiftAssignment, AttendanceEvent, LeaveRequest, TrainingRecord, CoverageDemand, FairnessLedger. |
| Primary workflow | Create/maintain one GlobalUser -> assign hospital deployment(s) with effective dates -> capture qualifications/leave/training/availability -> define coverage demand and hard rules -> solver generates draft roster and fairness metrics -> supervisors review constraints -> Director/MS/delegate approves -> publish immutable version -> notify staff and provide read access to own roster -> attendance events feed future fairness and planning -> transfers close prior deployment and create next deployment transactionally. |
| Business rules / validations | A staff member has one global identity and may have dated deployments to more than one hospital. Transfer changes deployment, not duplicate account. Solver cannot violate hard constraints; fairness score is visible/explainable; solver never approves its own roster. Published roster is versioned; changes require authority and audit. Attendance corrections are reasoned and approved. |
| Permissions / authorization | staff.deployment.manage; hr.leave.request/decide; attendance.record/correct; roster.generate; roster.review; roster.approve; roster.publish; staff.transfer.request/approve. Staff reads own roster/leave/attendance only. |
| Commands / queries [PROPOSED] | [PROPOSED] deployStaff; requestStaffTransfer; approveStaffTransfer; requestLeave; decideLeave; recordAttendanceEvent; defineCoverageDemand; generateRoster; reviewRoster; approveRoster; publishRoster; getFairnessLedger. |
| Events [PROPOSED] | [PROPOSED] staff.deployment.changed; staff.transfer.completed; leave.requested/decided; roster.generated; roster.approved; roster.published; attendance.event.recorded. |
| Failure / degraded behaviour | Solver failure does not publish a partial roster; preserve prior approved roster. Unfeasible hard constraints produce explicit conflicts for manual resolution, not hidden violations. Transfer/role revocation invalidates stale sessions promptly. Attendance device outage retains approved manual capture/reconciliation path as defined. |
| Acceptance / verification | [SOURCE] HR-001..009; IAM-007..008; BR workforce constraints. Verify no duplicate staff account, effective transfer, qualifications, leave, constraint-based roster, fairness ledger, human approval, publication version and notifications. |
| Open decisions / owner | [TBD] Pilot facility staffing rules, mandatory rests/shift lengths, specialty skills, leave categories, fairness weights, approval hierarchy and inter-hospital transfer authority; attendance device protocols. |
| SRS traceability | HR-001..009; IAM-007..008, IAM-011..012; MNT-001..007; OT-001..013; BR workforce rules; AUD-005 |
