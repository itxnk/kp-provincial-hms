<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M19 — Audit, Security Monitoring, Dashboards and Reports

**Accountable owner: **Security / Compliance and Provincial Reporting Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Make access and operational performance measurable while protecting patient confidentiality and ensuring audit history cannot be silently changed. |
| In scope | Append-only audit event capture; sensitive read/write coverage; tamper evidence; security alerts; scoped dashboard read models; report metric catalogue; aggregate/de-identified export; module health aggregation; break-glass retrospective review. |
| Out of scope / boundaries | Executing source module workflows; general user editing/deleting audit events; patient chart access from monitoring dashboard; patient-level views for DC/monitors. |
| Actors | Provincial Super Admin; DC; Provincial Monitor; Hospital Monitor; Hospital Admin; Hospital Director/MS; Compliance Officer under assigned investigation; Security Operations; patient for own record access handled by M03/M04. |
| Screens / user surfaces | Province dashboard; district/hospital aggregate comparison; hospital operations dashboard; role-specific KPI panels; queue/doctor workload; ER/admission/bed/OT; diagnostics turnaround; pharmacy expiry/stock; maintenance/complaints; financial aggregates; audit search; security alerts; break-glass review; module health; export. |
| Canonical data ownership | AuditEvent, SecurityAlert, ModuleHealthStatus, BreakGlassAccess, PatientClinicalSummary projections and reporting aggregates; event source references. |
| Primary workflow | Every sensitive read/write/export/admin or automated operation emits audit metadata -> protected audit storage appends event/hash chain -> detection evaluates unusual access, repeated denial, large export, after-hours privilege, repeated override or suspicious merge -> scoped dashboards compute aggregate metrics from committed events/data -> user sees only permitted scope -> export is de-identified and audited -> compliance investigator gets time-limited detailed audit view if assigned. |
| Business rules / validations | DC and Provincial Monitors: province-wide aggregates, read-only, no patient-identifiable fields. Hospital Monitor: assigned hospital aggregate only. Hospital Admin/Director: assigned hospital operational reports. Super Admin: system/registry/role/health administration, not unrestricted clinical chart. Compliance Officer detailed audit only under assigned, time-limited scope. Export is separate permission; default aggregate/de-identified. All dashboard access/filter/export is audited. |
| Permissions / authorization | report.aggregate.read_province; report.aggregate.read_hospital; report.export_deidentified; audit.event.read_system; audit.investigation.read_assigned; security.alert.manage_assigned; breakglass.review; module.health.read. |
| Commands / queries [PROPOSED] | [PROPOSED] recordAuditEvent; raiseSecurityAlert; getScopedOperationalReport; getAggregateProvinceReport; getAggregateHospitalReport; exportDeidentifiedReport; openInvestigation; reviewBreakGlass; getModuleHealth. |
| Events [PROPOSED] | [PROPOSED] audit.event.recorded; security.alert.created; breakglass.reviewed; report.exported; module.health.changed. |
| Failure / degraded behaviour | Audit write failure for a sensitive operation must be handled according to fail-closed/high-risk policy; do not silently proceed without required audit evidence. Stale dashboard projection shows watermark/time. Aggregation/export jobs retry without exposing patient-level fields. |
| Acceptance / verification | [SOURCE] REP-001..009; AUD-001..011; IAM-009..010; BR-005. Test role-specific dashboard scope, no patient identifiers for DC/monitors, audit reads/writes, protected append-only log, anomaly alerts, de-identified exports and module outage health. |
| Open decisions / owner | [TBD] Metric definitions/denominators and refresh SLAs; lawful retention schedule; tamper-evidence/immutable archive implementation; alert thresholds; investigation approval/time limit; which export roles may export which report families. |
| SRS traceability | REP-001..009; AUD-001..011; IAM-009..010; BR-005; NFR-SEC-001..007; NFR-AVL-001..007 |
