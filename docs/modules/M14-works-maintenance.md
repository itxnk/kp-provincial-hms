<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M14 — Works, Assets and Maintenance

**Accountable owner: **Works / Biomedical / Facilities Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Make unsafe or faulty resources visible, route the fault to the responsible division and prevent automatic allocators from using a resource until it is verified safe. |
| In scope | Asset registry and division; fault reporting by authorized hospital staff; ticket classification/priority; automatic division routing; assignment; worklog/parts; maintenance hold; verification; resolve/reopen; SLA monitoring; linkage to beds, theatres, imaging equipment and other resources. |
| Out of scope / boundaries | Housekeeping cleaning/turnover (task belongs to M10/M12); IT/application helpdesk (M15); clinical judgement on patient treatment. |
| Actors | Any authorized hospital staff reporter (including Nurse); Works dispatcher/Supervisor; Biomedical Engineering; Electrical; Plumbing/Medical Gas; HVAC; Civil/Carpentry technician; independent verifier; Hospital Admin for delegation. |
| Screens / user surfaces | Asset registry; report fault; ticket inbox by division/priority; assign technician; worklog; parts used; maintenance hold indicator on resource; verification checklist; overdue/SLA board; ticket history. |
| Canonical data ownership | Asset, MaintenanceTicket, MaintenanceAssignment, RepairWorkLog, RepairVerification; typed resource links to Bed, OtTheatre, ImagingResource and other equipment. |
| Primary workflow | Staff reports fault -> system identifies asset/division and creates ticket -> resource receives maintenance hold in same transaction where the resource is safety-critical -> dispatcher assigns technician -> technician logs diagnosis/work/parts -> submit repair for verification -> authorized independent verifier accepts or returns for rework -> hold cleared only when verification passes and resource’s real operational/cleaning state permits release -> close ticket with complete history. |
| Business rules / validations | Five source divisions: Biomedical Engineering; Electrical; Plumbing/Medical Gas; HVAC; Civil/Carpentry. Priority defaults P1/P2/P3 and SLA targets are configuration/policy, not universal constants unless approved. `maintenanceHold` is independent from operational status. Resolving ticket alone does not make occupied, cleaning or unavailable asset usable. HousekeepingTask is separate from technical maintenance. |
| Permissions / authorization | maintenance.ticket.create for authorized hospital staff; maintenance.ticket.assign/manage for dispatcher; maintenance.worklog.create for assigned technician; maintenance.repair.verify for qualified independent verifier; resource maintenance-hold changes are service-controlled and audited. |
| Commands / queries [PROPOSED] | [PROPOSED] reportAssetFault; assignMaintenanceTicket; startRepair; recordRepairWork; submitRepairForVerification; verifyRepair; reopenTicket; setMaintenanceHold; getMaintenanceBoard. |
| Events [PROPOSED] | [PROPOSED] maintenance.ticket.opened/assigned; maintenance.work.started; maintenance.repair.submitted/verified; asset.maintenance_hold.changed; maintenance.ticket.reopened. |
| Failure / degraded behaviour | If ticketing module is down, static maintenance page and local approved emergency safety procedure apply; no allocator should treat a stale/unverified lock as cleared. Verification failure returns to IN_PROGRESS/REWORK. Worklog/part transaction errors do not mark repair complete. |
| Acceptance / verification | [SOURCE] MNT-001..007; BR-012; AUD-005. Any authorized staff can report; division route correct; ticket/history auditable; lock propagates to bed/OT/imaging allocators; independent verification required where policy says; housekeeping remains separate. |
| Open decisions / owner | [TBD] Asset taxonomy and mapping to all resource types; final P1/P2/P3 SLAs; division-specific qualification and verification rules; parts inventory integration; exact escalation thresholds; site maintenance coverage model. |
| SRS traceability | MNT-001..007; IT-001..003; IPD-001..012; OT-001..013; RAD-001..011; BR-012; AUD-005 |
