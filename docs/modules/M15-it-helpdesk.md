<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M15 — IT Helpdesk and Module Health

**Accountable owner: **Provincial IT Operations / Service Desk Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Support staff technology issues and expose module-level health so one failing module does not unnecessarily disable unrelated hospital workflows. |
| In scope | IT support tickets for login/access/device/network/printer/application issues; local/provincial assignment and escalation; module health state; maintenance notice; dependency health; maintenance/outage routing; restoration evidence. |
| Out of scope / boundaries | Clinical chart access; technical maintenance of hospital equipment managed by Works (M14); database administration by general Hospital Admin; patient clinical operations. |
| Actors | Hospital staff reporter; local IT Support; Provincial IT; Hospital Admin for assigned hospital health view; Super Admin/platform ops; Monitor/DC for aggregate service health only. |
| Screens / user surfaces | Create IT ticket; support board; assignment/escalation; ticket timeline; per-module health board; maintenance message setup; outage notice; restored-service status. |
| Canonical data ownership | ITSupportTicket, ModuleHealthStatus, GlobalUser, Hospital; SecurityAlert and AuditEvent; technical telemetry references. |
| Primary workflow | User reports issue -> classify/priority -> assign local IT or provincial team -> diagnose and update status -> resolve/verify with reporter -> close. For module incident, service health moves HEALTHY/DEGRADED/MAINTENANCE/UNAVAILABLE with timestamps and message -> module routes affected users to static maintenance page while unrelated modules remain available -> restore with health confirmation and audit. |
| Business rules / validations | IT Support has no patient clinical record access. Module-specific outage should not cause system-wide outage page if other modules are healthy. System-wide static outage is used when central app/database/infrastructure is unavailable. Maintenance page must not imply a failed write succeeded. Support ticket content must avoid unnecessary patient data. |
| Permissions / authorization | it.support.ticket.create; it.support.ticket.manage_assigned; module.health.read/manage within assigned technical scope; platform health global for authorized platform ops. No patient.record permission. |
| Commands / queries [PROPOSED] | [PROPOSED] createITSupportTicket; assignITSupportTicket; updateITSupportTicket; escalateITSupportTicket; setModuleMaintenanceState; restoreModuleService; getModuleHealth; getDependencyHealth. |
| Events [PROPOSED] | [PROPOSED] it.ticket.opened/updated/resolved; module.health.changed; module.maintenance.started; module.service.restored. |
| Failure / degraded behaviour | A static module maintenance page does not rely on the failing module’s database path where possible. Shared DB/app failure uses system static page. Ticket submission may fall back to local support contact only if policy provides it; no false success message. |
| Acceptance / verification | [SOURCE] IT-001..003; AUD-009..011; NFR-AVL. Test module-specific failure leaves unrelated modules functioning; system-level outage fallback is static; role scope enforced; no patient chart access; restoration audit. |
| Open decisions / owner | [TBD] IT ticket priority/SLA by site; support escalation contacts; exact static pages/localization; health-check intervals/dependency taxonomy; maintenance authorization and communication approval. |
| SRS traceability | IT-001..003; AUD-009..011; MNT-001..007; IAM-001..012; NFR-AVL-001..007 |
