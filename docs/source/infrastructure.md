KP PROVINCIAL HMS  |  INFRASTRUCTURE & DEPLOYMENT DESIGN

**INFRASTRUCTURE ****&**
**DEPLOYMENT DESIGN**

**KP Provincial Hospital Management System**

E7 engineering deliverable • central hosting • application deployment • data resilience • security • operations

**DOCUMENT STATUS  **Version 0.1 — infrastructure/deployment design baseline for review. It translates Architecture v1.5 E7 into an implementable hosting and operations design. Source requirements are distinguished from proposed controls and government/vendor decisions still required. It is not a procurement specification or a tested production topology.

**Document ID: **KP-HMS-INF-001

**Version / date: **v0.1 / 11 November 2026

**Deliverable: **Architecture Appendix E — E7 Infrastructure / Deployment Design

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5, 10 November 2026

**Requirements baseline: **KP Provincial HMS SRS v0.1

**Data/security baselines: **Database ERD & Data Dictionary v0.1; Roles & Permissions Matrix v0.1

**Module/API baselines: **Master Module Specifications v0.1; API & Module Contracts v0.1

**Primary audience: **Government data-centre/hosting authority, cloud-platform, DevOps/SRE, database, security and development teams

# Document Control and Interpretation

| **Control** | **Definition** |
| --- | --- |
| Purpose | Define how the centralized HMS is hosted, deployed, secured, observed, backed up, recovered and operated across all participating government hospitals. |
| E7 scope | Data-centre/hosting topology, DB HA/DR, network, backups, keys/secrets, observability, incident response and load sizing, as defined by Architecture Appendix E. |
| Design maturity | Logical and operational design baseline. Exact government data-centre sites, procurement, network circuits, hardware sizing, storage tiers, backup retention and operational ownership need approval. |
| No module databases | One logical PostgreSQL database/schema is shared by the modular monolith. Separate databases per module or hospital are not part of this phase. |
| Status labels | [SOURCE] = explicit Architecture/SRS baseline; [PROPOSED] = implementation control recommended to make the design operable; [TBD] = a government authority/vendor/technical owner must decide. |
| Acceptance | The design is not production-ready until the target infrastructure is procured/configured and failover, restore, security, load, incident and rollout tests pass. |

## 1. Source hierarchy and non-negotiable decisions

Architecture v1.5 controls architecture topology, deployment units, database strategy, security, availability, degraded operation, hospital onboarding and phase gates.

SRS v0.1 controls testable non-functional requirements NFR-SEC, NFR-AVL, NFR-PERF, NFR-MNT and NFR-OPS.

API & Module Contracts v0.1 controls the shared command layer, worker/webhook boundary, provider retry and contract-test expectations.

Database ERD/Data Dictionary v0.1 controls entity names, hospitalId tenancy and schema/migration discipline. It does not define a second database for each module.

Roles & Permissions Matrix v0.1 controls operator scope. Infrastructure administrators may operate platform resources but do not thereby receive patient clinical-chart access.

Earlier approved project decisions remain in force: patientId is the internal patient key; no physical kiosks or offline clinical writes in the initial release; module-specific failure pages do not isolate a shared database outage; synthetic data only outside production.

**SOURCE-BOUNDARY RULE  **This document does not select a cloud vendor, data-centre city, storage class, network carrier, KMS/HSM product, backup retention period or exact server sizing where the source documents leave those choices open. Such items are explicitly assigned in the TBD register.

# Contents

2. Executive Infrastructure Decisions

3. Logical Hosting and Deployment Topology

4. Technology Baseline and Deployable Units

5. Environments and Release Promotion

6. Network Zones and Traffic Boundaries

7. Compute / Kubernetes Deployment Design

8. PostgreSQL, Redis and Data-Service Architecture

9. Backup, Restore and Disaster Recovery

10. Security, Keys and Secret Management

11. CI/CD, Release and Migration Controls

12. Observability and Operational Dashboards

13. Capacity and Load Sizing Method

14. Incident Response and Degraded Operations

15. Operations Ownership and RACI

16. Infrastructure Verification and Acceptance Plan

17. Open Decisions and Government Approvals

18. Production Readiness and Go-Live Checklist

Appendix A. SRS Traceability

Appendix B. Infrastructure Runbook Index

Appendix C. Source References

# 2. Executive Infrastructure Decisions

| **Decision area** | **Controlling design** |
| --- | --- |
| Deployment pattern | [SOURCE] One centrally hosted modular monolith, one repository and one application core. Do not deploy a microservice per module or a separate HMS deployment per hospital. |
| Hospital tenancy | [SOURCE] One logical PostgreSQL database/schema; hospital-owned operational rows are isolated by hospitalId and server-side tenant guard/RLS controls. |
| Application availability | [SOURCE] Stateless and horizontally scalable application nodes; minimum two production application replicas. [PROPOSED] Place replicas across separate failure domains where the approved cluster supports it. |
| Runtime platform | [SOURCE] OCI containers / Docker and Kubernetes 1.37 baseline; exact supported patch versions and compatibility verified at engineering kickoff. |
| Deployable units | [SOURCE] web, worker-outbox, worker-jobs and migrate. Domain modules remain inside shared app/domain code. |
| Database resilience | [SOURCE] PostgreSQL primary + synchronous standby + geographically separate DR site/replica + independent protected backups. |
| Recovery targets | [SOURCE] RPO <= 5 minutes and RTO <= 60 minutes are engineering targets, not approved service promises until demonstrated and accepted. |
| Redis | [SOURCE] Cache/pub-sub/ephemeral coordination only. Redis can be rebuilt from PostgreSQL and never stores the only copy of patient, queue, stock or billing truth. |
| Security | [SOURCE] TLS in transit; database-volume and backup encryption at rest; managed/controlled keys, rotation and separation of duties; secrets in approved secret manager. |
| Operations | [SOURCE] Centralized logs, metrics, tracing, health checks and alerting cover web, database, Redis, workers and integrations. |
| Release controls | [SOURCE] Same image digest promoted through development, staging and production; schema migrations are reviewed and run through controlled migrate job before new web version receives traffic. |
| Recovery/degradation | [SOURCE] Module-specific fault uses module maintenance page; shared DB or central platform failure uses system-wide static outage page and approved downtime procedures. |

**NO SEPARATE DATABASES  **The previous discussion considered module-specific databases and a central DB failure. Architecture v1.5 resolves this: retain one logical PostgreSQL schema and manage the risk through HA, geographic DR and independent protected backups. Do not create independent module databases in this phase.

# 3. Logical Hosting and Deployment Topology

The following is a logical topology, not a final physical data-centre rack/network diagram. Physical sites, network circuits, IP plans, capacity and vendor services require government infrastructure approval.

*Figure 1. Logical infrastructure and data-resilience topology.*

| **Layer** | **Components** | **Required boundary / responsibility** |
| --- | --- | --- |
| Client / access | Patient Portal, Hospital Portal, Provincial Command Centre; supported browsers. | Secure browser access; role/scope determines screen/action. The browser is not authoritative. |
| Network edge | DNS, approved edge protection, TLS load balancer, Next.js proxy.ts. | Authenticate session, resolve hospital slug or /command scope, apply coarse route checks and pass trusted scope. |
| Application | Kubernetes-hosted stateless web container replicas. | RSC reads, Server Actions writes, external webhook receiver boundary; no first-party custom REST API. |
| Shared domain layer | Server-only domain modules imported by web, worker-outbox and worker-jobs. | One business-rule implementation, authorization, tenant context, validation, transaction, audit and idempotency. |
| Data services | One logical PostgreSQL database/schema; Redis cache/pub-sub. | PostgreSQL authoritative; Redis rebuildable/non-authoritative. |
| Recovery services | Synchronous standby; separate geographic DR; independent backup vault. | Failover, site recovery and logical-corruption/ransomware recovery are distinct use cases. |
| External integration | Identity, payer, SMS/OTP, PACS, LIS/RIS, approved other providers. | Controlled outbound egress; authenticated callback receiver; provider outages remain retryable and do not block core clinical flow. |
| Operations plane | CI/CD, secret/key management, central logs/metrics/traces/alerts, runbooks. | Separated from clinical business roles; privileged operations are audited. |

# 4. Technology Baseline and Deployable Units

## 4.1 Architecture baseline

| **Layer** | **Baseline from Architecture v1.5** | **Control** |
| --- | --- | --- |
| Application | Next.js 16 App Router; React 19.3. | Pin exact compatible package versions in lockfile; server-first execution. |
| Language/runtime | TypeScript 7 strict; Node.js 26 LTS. | Strict compiler, lint and type checks in CI; patch/support status rechecked at kickoff. |
| Database/ORM | PostgreSQL 18; Prisma ORM 7. | One authoritative schema; reviewed migrations; Prisma client generated from approved schema. |
| Realtime/cache | Redis 8. | Queue display updates, cache/pub-sub and ephemeral coordination only; rebuild from PostgreSQL. |
| Authentication | Auth.js v5. | Short-lived/revocable sessions; server permission lookup remains authoritative. |
| Container/orchestration | OCI/Docker containers; Kubernetes 1.37. | Promote same image digest; exact node/container/cluster patches and support compatibility to be checked at kickoff. |

**VERSION PINNING  **Architecture v1.5 specifies baseline major/minor lines but requires exact patch versions, driver adapters and package compatibility to be verified and locked in the repository at engineering kickoff. Do not copy unverified patch numbers into deployment manifests.

## 4.2 Deployable units

| **Unit** | **Contents / responsibility** | **Scaling / execution** |
| --- | --- | --- |
| web | Next.js pages, proxy.ts, Server Actions, Patient/Hospital/Provincial portals and external webhook endpoints. | Stateless; at least two production replicas. Scale on measured request load/latency and resource saturation. |
| worker-outbox | External-provider submissions, message deliveries, retries, reconciliation and payer claim status processing. | One or more workers; scale on durable queue depth/age and provider rate limits. Never execute on clinical request path. |
| worker-jobs | Roster generation, follow-up tasks, scheduled alert sweeps, retention tasks and other scheduled jobs. | Run on schedules or controlled triggers; long-running jobs expose progress/health and use idempotent checkpoints. |
| migrate | Prisma migration job using reviewed expand/contract migrations. | One controlled release job before new web image receives traffic; not a continuously running replica. |
| shared domain layer | Server-only business services and shared auth/tenant/validation/audit/idempotency helpers. | Code library within the same repository/image family, not an independently deployed microservice. |

## 4.3 Runtime design controls [PROPOSED implementation]

Web containers remain stateless: no user session, file upload, authoritative queue, clinical record or payment state is kept only in local container memory/disk.

Use Kubernetes readiness and liveness probes that distinguish temporary dependency unavailability from a process that must restart. A database outage must not trigger an uncontrolled restart storm.

Use graceful shutdown and connection draining so in-flight requests and worker jobs are completed or safely retried before a pod is terminated.

Use resource requests/limits and workload-specific autoscaling only after pilot load testing; exact CPU, memory, replica maximums and autoscaling thresholds remain TBD.

Schedule application replicas across separate nodes/failure domains where feasible; use disruption budgets and rollout controls to prevent routine maintenance from removing all web replicas at once.

Use separate deployment/service accounts for web, worker-outbox, worker-jobs and migrate. Grant each only the database, secret and network privileges needed for its function.

# 5. Environments and Release Promotion

| **Environment** | **Purpose and data** | **Provider mode / controls** | **Promotion gate** |
| --- | --- | --- | --- |
| Developer workstation | Local development, unit tests and contract fixtures. Synthetic-only data; no production identifiers or secrets. | SIMULATED providers; local isolated config; no production network/DB access. | Branch checks and local tests. |
| CI / ephemeral test | Automated builds, schema validation, unit/contract/tenant/security tests; ephemeral synthetic database. | Provider simulators and test secret references; environment destroyed/recreated reproducibly. | Required CI suite passes; secret/dependency scans pass. |
| Integration / shared test | Module integration, webhook/retry and end-to-end tests with realistic synthetic hospital tenants. | SIMULATED or approved SANDBOX only; no OFFICIAL_PRODUCTION endpoint by default. | Module owner + QA approval and traceable test evidence. |
| Staging / pre-production | Production-shaped topology for load tests, migration rehearsal, failover/restore rehearsal and release candidate verification. | Synthetic data; provider sandbox/simulation; same immutable image digest intended for production. | Release candidate, security, load, restore, DR and UAT checks pass. |
| Production | Centrally hosted provincial HMS with authorized real operational data. | OFFICIAL_PRODUCTION integrations only after partner/legal/security approval; privileged access audited. | Change approval, successful migrate, health checks, rollback readiness. |
| Geographic DR | Recovery capability for loss of primary site; replica and required recovery services/configuration. | Protected network and keys; recovery access controlled; regularly rehearsed. | Documented failover/site-loss drill and measured RPO/RTO accepted. |

Promote an identical image digest through environments. Do not rebuild a different artifact for production after staging validation.

Keep database credentials, provider secrets, encryption keys and patient datasets environment-specific. Staging must never reuse production secrets or production patient records.

DR site must have the minimum application, network, identity/secret access, PostgreSQL replica and operational runbooks needed to restore service; the exact warm/standby capacity model is a government infrastructure decision.

Keep production provider endpoints disabled from development, CI and test. Use explicit environment allowlists so a test worker cannot submit a simulated claim to a live payer.

# 6. Network Zones and Traffic Boundaries

| **Zone** | **Allowed traffic** | **Controls / prohibited exposure** |
| --- | --- | --- |
| External user edge | Browsers to approved public/government entry point and TLS load balancer. | TLS required; approved edge protections/rate controls recommended. No direct browser route to PostgreSQL, Redis, Kubernetes API or worker ports. |
| Application zone | Load balancer/proxy to web replicas; permitted internal service calls to domain runtime. | Only required ingress ports. Trusted hospital scope derived server-side; never accept browser hospitalId as authority. |
| Worker zone | worker-outbox/worker-jobs to PostgreSQL, Redis if used, approved provider egress and telemetry. | Service-account identity, least privilege, egress allowlist, bounded retries and audited job identity. |
| Database zone | Application/worker/migration connections to PostgreSQL through private approved endpoints. | Not internet-accessible; encrypted transport; firewall/security-group allowlist; separate credentials and role grants. |
| Cache zone | Application/workers to Redis service. | Private network only; Redis stores no authoritative patient/queue/stock/billing state. |
| Integration boundary | Outbound provider calls and inbound callbacks terminating at authenticated `/api` receivers. | Validate provider signature, timestamp, replay and event ID; no long-running business logic in public callback handler. |
| Management plane | Authorized platform/DB/DevOps administrators to cluster, nodes, database, logs, secrets and backup controls. | MFA, separate admin identities, just-in-time/approved access where supported, immutable admin audit and no default clinical chart access. |
| Backup / key zone | Database backup traffic to independent protected storage; controlled key operations. | Separate administrative access and failure domain; encrypted backup; backup deletion/retention restricted. |

## 6.1 Network implementation decisions [PROPOSED]

Use private address space for application, database, cache, worker and management services. Only the approved ingress endpoint is public/reachable from user networks.

Use explicit network policies/firewall rules between zones. Default deny between namespaces/services and open only required application, database, cache, monitoring and provider paths.

Separate north-south user traffic from east-west service traffic; use TLS for browser-to-server and service-to-service connections.

Restrict outbound integration traffic by approved provider hostnames/IP ranges and port/protocol where technically feasible; log allow/deny outcomes without recording sensitive payloads.

Provide a controlled management access path for operators; do not expose Kubernetes API, database administration ports, Redis or secret manager to the public internet.

Network segmentation implementation, DDoS/WAF product, VPN/private link, certificate authority and IP allowlists require government network/security architecture approval.

# 7. Compute / Kubernetes Deployment Design

## 7.1 Cluster responsibilities

| **Control plane / service** | **Required behaviour** |
| --- | --- |
| Kubernetes control plane | Operate the approved Kubernetes 1.37 baseline; access restricted to platform administrators; audit administrative changes. |
| Worker nodes | Run stateless web and worker containers; capacity/placement policies; health and node failure monitoring. |
| Ingress / load balancing | Route approved HTTPS traffic to web replicas; health-check backends; drain during rolling releases. |
| Container registry | Store versioned OCI images; access controlled; production deploys immutable digest rather than floating tag. |
| Configuration | Non-secret runtime config separated from secret values; environment-specific; versioned and reviewed. |
| Secrets injection | Inject credentials at runtime from approved secret manager; do not bake them into image layers, repo or logs. |
| Persistent data | PostgreSQL and backup storage use approved stateful data services; application pods are disposable. |
| Observability agents | Collect centralized logs, metrics and traces from web, DB, Redis, workers, ingress and integration handlers. |

## 7.2 Deployment controls [PROPOSED]

Separate namespaces or equivalent logical boundaries for development, test/staging and production; cluster-level isolation may be chosen by the government hosting authority.

Use separate workload identities and least-privilege RBAC for web, worker-outbox, worker-jobs and migrate.

Use image scanning, approved base images, non-root containers, read-only root filesystem where compatible, dropped Linux capabilities and resource limits as security engineering controls.

Use readiness gates and rolling or blue/green rollout. The exact rollout strategy is selected in the platform implementation plan after staging rehearsal.

For worker jobs, prevent accidental duplicate scheduled execution using durable job identity/leases/idempotency; handle pod restart and graceful stop safely.

Do not mount database volumes or backup repositories into application containers. Database service owns its storage; backup system owns protected backup access.

# 8. PostgreSQL, Redis and Data-Service Architecture

## 8.1 PostgreSQL topology

| **Component** | **Role** | **Required proof** |
| --- | --- | --- |
| Primary PostgreSQL | Normal transactional workload for the one logical database/schema. | Health/capacity monitoring, query/connection monitoring, backup verification and database performance tests. |
| Synchronous standby | Rapid recovery from primary-node failure with minimal committed-data loss according to synchronous configuration. | Failover/fencing/quorum test; split-brain prevention; connection reconnection; transaction consistency test. |
| Geographic DR site/replica | Recovery when primary facility/site is unavailable. Replication mode must account for network latency and target RPO. | Site-loss exercise; controlled promote/reconnect; measured data loss/RPO and time/RTO. |
| Independent protected backups | Recovery after accidental deletion, logical corruption, ransomware or replication of bad state. | Isolated restore; integrity verification; application-level recovery drill. Backups independent of primary and replicas. |
| Redis | Queue display acceleration, cache/pub-sub and ephemeral coordination. | Delete/restart/rebuild test demonstrates authoritative records remain in PostgreSQL. |

**APPROVED DATABASE STRATEGY  **One logical PostgreSQL database/schema is shared by the modular-monolith platform. Do not create a database for each module or hospital in this phase. Resilience is provided by HA, geographic DR and protected independent backups.

## 8.2 Database connection and tenancy controls

Application and workers connect through approved private PostgreSQL endpoints; connection pools are bounded and monitored.

Tenant context is derived from authenticated route/session or an explicit narrowly scoped service workflow. Browser-provided hospitalId is never trusted.

Prisma tenant guard and PostgreSQL Row-Level Security provide defense in depth. RLS context is transaction-local; pooled connection tenant-context leakage is tested.

Tenant restrictions cover unique reads, nested relations, upserts, bulk operations, workers, webhook processing and raw SQL paths.

Use separate database roles for runtime reads/writes, migration and backup operations. Migrate has schema-change privileges only during controlled release; backup role has only necessary backup privileges.

Database failover requires connection reconnection and transaction retry rules. A request whose commit outcome is ambiguous must be reconciled/idempotent before the user is told it succeeded.

## 8.3 Redis controls

Redis is used for cache, pub/sub, ephemeral coordination and live queue/display acceleration only.

QueueTicket, patient identity, clinical/financial state, stock balance and other authoritative records remain in PostgreSQL.

A Redis flush/failover/restart must rebuild required views from PostgreSQL without inventing or losing a confirmed token or transaction.

Cache invalidation/repopulation is observable. If Redis is down, degrade live refresh gracefully; never report cache loss as a loss of committed database state.

# 9. Backup, Restore and Disaster Recovery

## 9.1 Recovery objectives and status

| **Objective** | **Architecture position** | **Governance status** |
| --- | --- | --- |
| RPO <= 5 minutes | Maximum engineering target for data loss during recovery. | [SOURCE] Target only; must be measured in DR exercises and approved by infrastructure authority before service commitment. |
| RTO <= 60 minutes | Maximum engineering target for restoring service. | [SOURCE] Target only; must be measured in timed failover/site-loss/restore exercises and approved. |
| Backup retention | Independent backup must protect against deletion, corruption and ransomware/replication of bad state. | [TBD] Retention periods, legal records requirements, full/incremental schedule and archive duration. |
| DR geography | Geographically separate DR site/replica. | [TBD] Approved site/location, connectivity, replication mode, distance, data sovereignty and procurement. |
| Backup immutability | Protected backups separate from primary/replica. | [PROPOSED] Immutable/object-locked or offline copy where feasible, with separate admin credentials and deletion protection. |

## 9.2 Backup design [PROPOSED implementation]

Use PostgreSQL-consistent base backups plus continuous write-ahead-log (WAL) archiving to support point-in-time recovery; exact schedule, tooling and retention require approval.

Encrypt backup payloads in transit and at rest using managed keys. Keep key-management access separate from backup storage administration and test key recovery as part of restore exercises.

Store backups in a logically and administratively independent location from the primary PostgreSQL and synchronous standby. Replication is not a backup.

Protect backup catalogues, manifests, checksums, configuration and restore instructions. A backup is not considered valid until its contents can be restored and verified.

Include the data necessary to restore the service: PostgreSQL data/WAL and required schema/extension metadata; deployment manifests/config references; approved secret/key recovery procedure. Do not place plaintext secrets inside backup archives.

Retention must follow approved Government records, legal, clinical and finance retention schedules; do not assume the architecture’s illustrative 10-year audit retention is an approved backup retention period.

## 9.3 Restore and recovery procedure

**1. **Declare incident and identify whether the event is a primary-node failure, primary-site loss, logical corruption/deletion, ransomware/security compromise or application-only fault.

**2. **Protect evidence and prevent further damage. For suspected corruption/ransomware, do not automatically replicate/promote contaminated state; involve security and database incident owners.

**3. **For primary-node failure, verify standby health, quorum/fencing and replication state; promote according to approved DBA runbook; update connection endpoint/service discovery and verify transactions.

**4. **For site loss, activate geographic DR; verify replica freshness and measured RPO; promote only after primary site fencing or the approved authority’s split-brain prevention decision.

**5. **For logical corruption or ransomware, select a clean recovery point from independent backups/WAL; restore into an isolated environment; validate schema, constraints, tenant isolation, critical workflows and data integrity before production cutover.

**6. **Restore application services and workers from approved image digests; run health checks and dependency checks. Rebuild Redis from authoritative PostgreSQL data.

**7. **Reconcile in-flight outbox/provider callbacks and ambiguous payment/claim/notification submissions using idempotency and provider references before replay.

**8. **Communicate restored status only after verified service checks; record actual data loss, recovery time, exceptions, approvals and post-incident actions.

## 9.4 Mandatory recovery drills

| **Drill** | **Scenario** | **Pass evidence** |
| --- | --- | --- |
| DB node failover | Primary PostgreSQL node is lost unexpectedly. | Fencing/quorum prevents split brain; standby promotion; app reconnect; no duplicate/partial committed transaction; measured time/data loss. |
| Geographic site loss | Primary data-centre/site is unavailable. | DR promotion, DNS/endpoint changes, workers and web reconnect; measured RPO/RTO; incident comms and return-to-primary plan. |
| Point-in-time restore | Accidental deletion or logical corruption at a known time. | Restore from independent backup/WAL into isolated environment; verify critical workflows and tenant isolation. |
| Ransomware / backup compromise | Primary and/or online credentials considered compromised. | Backup copy remains independently protected; restore uses clean credential/key process; evidence preserved. |
| Redis loss | Cache and pub/sub are wiped or unavailable. | PostgreSQL authoritative records remain intact; queue/availability projections rebuild; no duplicate token/stock/finance event. |
| Restore credential/key loss | A required key or administrator credential is unavailable. | Approved key escrow/recovery and dual-control process works; no single user can bypass security. |

**REPLICA VS BACKUP  **The synchronous standby and geographic replica protect service availability and site recovery. They can also reproduce logical corruption or malicious deletion. The independent protected backup exists specifically for recovery from those cases.

# 10. Security, Keys and Secret Management

| **Control area** | **Minimum design requirement** | **Verification** |
| --- | --- | --- |
| Transport encryption | TLS for all browser-to-server and service-to-service communication. Database/cache/provider links use approved encrypted paths. | Certificate and network scan; no plaintext internal hop. |
| Storage encryption | Encrypt PostgreSQL data volumes and independent backups at rest. | Infrastructure configuration review and restore test. |
| Key management | Managed/controlled keys, rotation, access separation and recovery procedure. | Key access audit, rotation drill and break-glass/dual-control review. |
| Secrets | Approved secrets manager/runtime injection; no secrets in Git, images, client bundles, screenshots, logs or consumer AI prompts. | Secret scanning, image/repo scan, runtime injection and rotation test. |
| Identity and MFA | Auth.js v5 session baseline; privileged users including Hospital Admin, Super Admin, DC and monitors use MFA under current policy. | MFA/recovery, revocation and session-freshness tests. |
| Authorization/tenancy | Current account, role, permission, scope, deployment, record ownership and care/operational relationship on every server path. RLS provides additional isolation. | Cross-tenant negative tests including workers, webhooks, raw SQL and connection-pool context. |
| Audit/security monitoring | Append-only audit, tamper-evident or write-once archival controls for high-assurance retention; log sensitive reads/access, privilege and worker/provider events. | Audit integrity, privileged access and security alert tests. |
| Data minimization | No patient names, CNIC/B-Form, diagnosis, prescription or identifiable clinical record in general infrastructure logs or DC/monitor dashboards. | Log/telemetry scans and dashboard role tests. |
| Synthetic environment | No production patient records, identity numbers, secrets or identifiable production logs in development, CI, staging synthetic datasets or consumer AI tools. | Data-loss-prevention/process scan and synthetic dataset review. |

## 10.1 Privileged infrastructure access [PROPOSED]

Separate personal operator accounts from workload service accounts; no shared root or generic administrator login for routine work.

Grant platform, Kubernetes, database, backup and key-management privileges by job responsibility and environment. Review/revoke access when staff transfer or leave.

Require MFA for privileged access; use just-in-time/approved elevation and dual control for destructive backup/key/database operations where supported.

Record actor, scope, target resource, timestamp, reason/change reference and outcome for configuration, access and recovery actions.

Platform administration does not create permission to read clinical charts. Hospital Admin, DC and monitor roles retain the privacy boundaries in the Roles & Permissions Matrix.

# 11. CI/CD, Release and Migration Controls

## 11.1 Required pipeline sequence

| **Pipeline stage** | **Required action/evidence** |
| --- | --- |
| 1. Change request / pull request | Requirement, module owner, impact and acceptance tests identified; shared schema/API/permissions changes reviewed by their owners. |
| 2. Static validation | Formatting/lint, strict TypeScript, unit tests, Prisma format/validate/generate and shared contract validation. |
| 3. Security validation | Secret scan, dependency/license/security checks, container base-image scan and sensitive test-data scan. |
| 4. Migration validation | Run migrations from empty DB and supported prior schema; test upgrade path; verify expand/contract compatibility and rollback/forward-fix plan. |
| 5. Build immutable artifacts | Build OCI images for web, worker-outbox, worker-jobs and migrate from the same reviewed commit; record immutable image digest and provenance. |
| 6. Deploy integration/test | Deploy image digest; run module/contract/integration, tenant isolation, RBAC, provider simulation, webhook and concurrency tests. |
| 7. Staging rehearsal | Promote same digest to production-shaped staging; rehearse migration, smoke, load/performance, backup/restore, failover and rollback. |
| 8. Production approval | Change owner approves release window, risk, monitoring, rollback and communication; platform/security approvals as required. |
| 9. Migration before web traffic | Run controlled migrate job with reviewed Prisma expand/contract migration; verify schema health and compatibility. |
| 10. Progressive rollout | Deploy the same digest to production web/workers; health gates, smoke tests and queue/outbox checks; preserve previous image digest. |
| 11. Post-release verification | Validate clinical/operational synthetic smoke paths where safe, database health, replication lag, worker backlog, module health, audit and user-visible error status. |
| 12. Close release | Record deployed digest, migration IDs, approvals, test evidence, incidents, rollback/forward-fix status and release notes. |

## 11.2 Migration and rollback rules

One authoritative Prisma schema and one controlled migration history; no module-specific database migration streams.

Migrations are reviewed, tested from empty and upgrade states, and run by the migrate deployable unit. Application pods do not race to migrate on startup.

Use expand/contract changes: add compatible fields/tables first; deploy code that can coexist with prior schema; migrate/backfill; only later remove obsolete structures after all consumers are upgraded.

Application rollback restores the previous image digest. A database migration is not assumed reversible; use a tested forward-fix or separately approved restore plan when schema/data change has committed.

Do not rollback a migration that would lose committed patient, clinical, queue, stock, payment or audit history.

Production must not run preview or release-candidate dependencies. Exact dependency patch/security updates follow the architecture’s version-governance and phase-gate process.

## 11.3 Release and rollback decision record

| **Required field** | **Record** |
| --- | --- |
| Release identity | Release ID, source commit, image digest for each deployable unit, dependency lockfile hash and migration IDs. |
| Scope | Modules/workflows affected, environments, hospitals/users impacted and feature/config flags changed. |
| Approvals | Technical owner, module owners, QA, platform/DevOps, security and clinical/finance approvers where applicable. |
| Pre-release state | Backup/recovery checkpoint status, DB/replication/worker/Redis health, open incidents and baseline metrics. |
| Rollback criteria | Defined health threshold, error spike, tenant/security issue, failed migration or critical workflow failure; exact authority to stop/rollback. |
| Post-release state | Smoke-test evidence, alert status, release owner, known issues and communication/closure. |

# 12. Observability and Operational Dashboards

SRS NFR-OPS-001 requires centralized logs, metrics, tracing, health checks and alerting for web, database, Redis, workers and integrations. The precise telemetry stack/vendor is not specified in Architecture v1.5 and remains a procurement/technical decision.

| **Component** | **Telemetry to collect** | **Operational alert examples [PROPOSED]** |
| --- | --- | --- |
| Web / ingress | Request volume, p50/p95 latency, error rate, saturation, replica count, readiness, TLS/certificate expiry, route status. | No ready web replica; sustained 5xx/latency breach; ingress saturation; certificate nearing expiry. |
| PostgreSQL | Availability, connections/pool use, query latency, locks/deadlocks, replication status/lag, disk/storage, WAL/archive health, backup age/failure. | Primary/standby degraded; replication lag threatens RPO; backup/WAL archive failed; storage/connection exhaustion. |
| Redis | Availability, memory/evictions, latency, connections, pub/sub delivery and rebuild state. | Redis unreachable/evictions elevated; queue display stale; rebuild process failure. |
| worker-outbox | Pending count/age, processing duration, retries, dead-letter count, provider latency/error, reconciliation backlog. | Oldest event exceeds approved threshold; backlog grows; dead-letter/retry storm; provider outage. |
| worker-jobs | Scheduled job run/lag/duration/failure, roster solver status, retention/alert sweep health. | Missed/late job; repeated failure; overlapping job execution; uncompleted batch. |
| External providers | Availability, response latency, normalized outcome, callback verification failures, rate limits, retry/reconciliation state. | Provider unavailable; signature/replay failures; persistent reconciliation backlog. |
| Security / identity | MFA failures, role/scope changes, denied access, unusual reads/exports, privileged actions, suspicious service-account activity. | Repeated failed MFA; cross-tenant denial patterns; abnormal export; suspicious privileged/worker behaviour. |
| Hospital modules | Module health state, maintenance/unavailable state, dependency status and user-facing error status. | Module-specific outage or shared dependency outage; static page not available; false-success regression. |

## 12.1 Logging, metrics and trace standards

Use a correlationId/trace context across Server Action, domain service, database transaction, outbox event, worker attempt and provider callback where relevant.

Logs include event type, service/module, environment, outcome/error code, correlationId, request/worker ID, duration and non-identifying scope metadata needed for operations.

Do not log raw CNIC/B-Form, patient name, diagnosis, prescription, clinical narrative, credentials, access tokens, secret values or raw provider payloads containing sensitive information.

Dashboard views for DC and monitors are aggregate/de-identified and read-only; infrastructure operators see service health, not patient charts.

Use p50/p95 queue waiting times and key workflow latency as defined performance/monitoring indicators; metrics must reconcile to source events and show data freshness/watermark.

Telemetry retention, metric cardinality, storage region, sampling, alert routing and on-call integration need platform/security approval.

# 13. Capacity and Load Sizing Method

**NO INVENTED SERVER SIZING  **Architecture v1.5 and SRS v0.1 do not provide approved CPU/RAM/storage, bandwidth, replica maximums or exact latency/throughput commitments. These are sized from a workload model and pilot measurements, then approved by the infrastructure authority.

## 13.1 Workload model inputs

| **Dimension** | **Inputs to collect for tertiary, DHQ and THQ facilities** |
| --- | --- |
| Facility footprint | Number of hospitals by tier; enabled services per hospital; staff/doctor accounts and deployments; active patients; beds, theatres, diagnostic devices, pharmacy locations. |
| Concurrent users | Peak logged-in and active users by role/department/shift; simultaneous reception, OPD, ER, nursing, diagnostics, pharmacy, billing and command-centre usage. |
| Patient/workflow volume | Registrations, encounters, queue tickets, diagnostic orders/results, admissions/transfers/discharges, OT reservations, medication dispenses, bill/payment events per hour/day. |
| Burst profile | Shift start/change, morning OPD opening, emergency surge, mass-casualty scenario, public holidays, batch roster generation and after-discharge notification bursts. |
| Data growth | Clinical notes/observations, audit events, identity references, queue events, reports, billing ledger, outbox attempts, indexes and WAL growth. |
| External dependencies | Identity/payer/SMS/PACS/LIS/RIS rate limits, request/response distributions, callback volumes, outages and retry storms. |
| Connectivity | Hospital last-mile bandwidth/latency, redundancy where available, packet loss and site-to-data-centre path reliability. |
| Recovery needs | Backup size/throughput, WAL generation, replication bandwidth/lag, restore time, DR network capacity and key/secret recovery dependencies. |

## 13.2 Sizing and benchmarking process

**1. **Select a representative tertiary pilot and at least a modeled DHQ/THQ workload mix; confirm real concurrent user counts and peak operational periods with hospital IT/product leads.

**2. **Create production-shaped synthetic datasets with realistic row counts, hospital distribution, queue traffic, report volume, indexes and growth assumptions.

**3. **Benchmark web request concurrency, RSC page latency, Server Action write latency, queue throughput, database transaction/lock load, worker throughput, provider callbacks and dashboard aggregation.

**4. **Measure p50/p95 workflow latency, error rate, throughput, CPU/memory, database connections/IOPS, cache use, worker lag, replication lag and storage/WAL growth.

**5. **Test scale-out of stateless web replicas and workers; validate database does not become the limiting point and that Redis usage does not introduce correctness dependencies.

**6. **Run sustained, peak, burst, soak and failure-injection tests; include emergency bursts and shift transitions, not only average OPD traffic.

**7. **Use measured results to set resource requests/limits, replica bounds, connection pool sizing, storage, network and scaling thresholds. Record assumptions and approval before production sizing.

## 13.3 Capacity outputs

| **Output** | **Must be recorded** |
| --- | --- |
| Workload baseline | Per hospital tier: users/roles, workflow counts, peak windows, enabled services and growth assumption. |
| Application sizing | Web/worker replica floor and ceiling, CPU/memory requests/limits, autoscaling signals, disruption budget and node failure headroom. |
| Database sizing | CPU/RAM/storage/IOPS, connection pool, index and WAL growth, backup window, replication link and failover headroom. |
| Cache sizing | Redis capacity based on cache/pub-sub workload only; rebuild time and fallback mode. |
| Network sizing | Ingress/egress throughput, inter-site replication and backup bandwidth, provider egress and redundant paths if available. |
| Refresh/review triggers | New hospital wave, workload growth, new module/service, provider traffic increase, p95 regression or repeated capacity alert. |

# 14. Incident Response and Degraded Operations

## 14.1 Incident categories

| **Incident class** | **Examples** | **Required response** |
| --- | --- | --- |
| Module-specific | Radiology module deployment fault; one worker/job module issue. | Show the affected module’s static maintenance/error page. Unrelated modules continue if dependencies remain healthy. Create/assign IT incident and restore with health checks. |
| External provider | NADRA, payer, SMS, PACS/LIS/RIS unavailable or timing out. | Core clinical workflow remains available; event stays pending/retryable; status visible to owning module; outbox/reconciliation handles recovery. |
| Database / data service | PostgreSQL primary failure, standby failure, storage fault, corruption. | Database-backed modules may all be affected; serve system-wide static page, stop falsely confirming writes, execute DB/DR runbook and notify incident lead. |
| Application / cluster | No web replicas, control-plane/ingress/cluster failure. | Serve static/system outage message where possible; restore cluster and web image; reconcile outstanding requests. |
| Network at hospital | Hospital site cannot reach central service. | No offline clinical writes in initial release. Show unavailable state; emergency care follows approved downtime documentation/workflow; reconcile with original event time/entry time/author/evidence on recovery. |
| Security incident | Compromised credentials, suspicious export, ransomware or provider secret exposure. | Contain affected identity/workload/network path, preserve audit/evidence, revoke/rotate credentials, assess backup integrity and invoke security incident plan. |

## 14.2 Incident management sequence

**1. **Detect and declare: monitoring, user report or provider callback identifies the incident; record timestamp, affected services/hospitals and severity.

**2. **Triage: determine whether the fault is isolated to a module/provider or affects shared authentication, network, cluster, PostgreSQL, Redis or data centre.

**3. **Contain: stop dangerous retries, isolate compromised resource, fence failed primary if necessary and preserve audit/forensic evidence.

**4. **Communicate: use approved internal incident communications; show correct static maintenance/outage status; do not promise an unverified restoration time.

**5. **Recover: execute module, provider, database or site-recovery runbook; verify health, data integrity, RPO/RTO and affected workflows.

**6. **Reconcile: process durable outbox events, late callbacks, ambiguous payments/claims, queued jobs and approved downtime records idempotently.

**7. **Close/review: record timeline, actual impact, data loss if any, cause, approvals, user communication, corrective actions and runbook changes.

## 14.3 Web-first outage rule

**APPROVED INITIAL RELEASE RULE  **Clinical and administrative writes require live server connectivity. The application must clearly distinguish saved, pending, failed and unavailable states. Emergency departments follow hospital-approved downtime documentation/workflows and reconcile records after service returns with original event time, entry time, author and evidence. Offline browser/kiosk synchronization is out of initial scope.

# 15. Operations Ownership and RACI

| **Activity** | **Government hosting / platform** | **DevOps / release** | **DBA / data platform** | **Application / module owner** | **Security / privacy** | **Hospital IT / operations** |
| --- | --- | --- | --- | --- | --- | --- |
| Compute / Kubernetes / network | A/R | C | I | C | C | I |
| Image build and promotion | C | A/R | I | R (code owner) | C | I |
| Schema/migration design | I | R (pipeline execution) | A/R (DB control) | R (module changes) | C | I |
| Backup / restore / DB failover | A (service owner) | C | R | C (app validation) | C | I |
| Secrets / key management | A/R (platform controls) | C | C | I | R/C (policy) | I |
| Application monitoring / incident | A (platform coordination) | R | R (DB signals) | R (module diagnosis) | C | R (local reporting) |
| Clinical downtime procedure | I | I | C | C | C | A/R with hospital clinical leadership |
| Provider adapter / reconciliation | C | C | C | A/R (integration/module owner) | C | I |
| Security incident | R (containment coordination) | C | C | C | A/R | R (local escalation) |
| Hospital network/device readiness | C | I | I | C | C | A/R |

R = Responsible; A = Accountable; C = Consulted; I = Informed. This RACI is [PROPOSED] for approval. Named government teams, on-call contacts, escalation hierarchy and support SLAs remain TBD.

# 16. Infrastructure Verification and Acceptance Plan

| **Test ID** | **Scenario** | **Execution** | **Pass criteria** | **Trace** |
| --- | --- | --- | --- | --- |
| INF-T01 | Stateless app node loss | Terminate one web replica/node under load. | At least one healthy production replica remains; load balancer stops routing to failed instance; user sessions and committed records remain usable. | NFR-AVL-001 |
| INF-T02 | Horizontal scale-out | Increase simulated concurrent users/requests. | Additional stateless replicas become ready; throughput improves without shared-state loss or session affinity dependency. | NFR-AVL-001/ PERF-001..005 |
| INF-T03 | Primary DB failover | Kill/fail primary DB node. | Fencing/quorum and promotion work; application reconnects; transaction integrity holds; measured recovery evidence. | NFR-AVL-002/003 |
| INF-T04 | Geo site-loss recovery | Make primary site unavailable. | DR site is promoted only after split-brain protection; web/workers reconnect; actual RPO/RTO measured and approved. | NFR-AVL-002/003 |
| INF-T05 | Independent backup restore | Delete/corrupt a synthetic record or restore selected clean point in isolated environment. | Restore from protected backup/WAL works; application-level integrity and tenant isolation pass. | NFR-AVL-002/SEC-002 |
| INF-T06 | Ransomware/replication contamination | Simulate compromised primary/credentials in controlled exercise. | Independent backup remains recoverable; restore process does not automatically reintroduce contaminated state. | NFR-AVL-002/SEC-002 |
| INF-T07 | Redis rebuild | Flush or disable Redis. | Authoritative state remains intact; cache/queue display rebuilds from PostgreSQL; no duplicate tokens/stock/billing actions. | NFR-AVL-004 |
| INF-T08 | TLS and storage encryption | Inspect browser/service traffic, DB/backup configuration and key roles. | All required links encrypted; database volumes/backups encrypted; key access separation/rotation evidenced. | NFR-SEC-001/002 |
| INF-T09 | Secret leakage scan | Scan repo, container, logs and client bundles. | No credentials/tokens/private keys in source, image, logs, UI or synthetic data. | NFR-SEC-003 |
| INF-T10 | Tenant isolation including RLS pool reuse | Run positive/negative queries, unique reads, bulk/nested writes, workers/webhooks/raw SQL with reused pooled connections. | Cross-hospital access denied; transaction-local tenant context cannot leak between pooled requests. | NFR-SEC-004/005 |
| INF-T11 | Provider outage | Disable simulated identity/payer/SMS/PACS/LIS provider. | Affected provider work remains pending/retryable; unrelated clinical workflows and discharge continue. | NFR-AVL-005 |
| INF-T12 | Module-specific outage | Make one module unavailable. | Only that module’s static maintenance page shown; unrelated modules work where dependency graph permits. | NFR-AVL-006 |
| INF-T13 | Central infrastructure outage | Disable shared DB or core platform dependency. | System-wide static outage page loads without DB; no false-success write; downtime procedure is invoked. | NFR-AVL-007 |
| INF-T14 | Observability completeness | Trigger web, DB, Redis, worker and provider synthetic failures. | Central logs/metrics/traces/health checks/alerts identify component, severity, correlation and recovery state without PHI. | NFR-OPS-001 |
| INF-T15 | Release/rollback rehearsal | Promote same image digest through staging and a production-like deployment; execute migration and rollback. | Reproducible release, migration gate, health-check stop/rollback and compatible schema behaviour evidenced. | NFR-OPS-002 |
| INF-T16 | Load/peak/soak benchmark | Run workload model for tertiary, DHQ, THQ and emergency burst. | Approved capacity baseline records p50/p95 waits/latency, throughput, saturation and scaling/DB headroom; no unsupported SLA claim. | NFR-PERF-001..005 |
| INF-T17 | Backup credential/key recovery | Simulate unavailable primary admin credential/key access. | Dual-control recovery retrieves approved keys/backup access without bypassing audit. | NFR-SEC-002 |
| INF-T18 | Hospital site connectivity loss | Disconnect representative hospital network. | Clear unavailable message; no false saved state; clinical downtime procedures and later reconciliation are validated. | NFR-AVL-007 / NFR-USE-003 |

**EXIT EVIDENCE  **E7 is accepted only when the logical design is approved, the target infrastructure plan is costed/procured by the authorized government team, the workload model is measured, and failover/restore/security/release/incident tests have signed evidence. A written target without a successful drill is not proof.

# 17. Open Decisions and Government Approvals

| **ID** | **Decision required** | **Owner** | **Gate** |
| --- | --- | --- | --- |
| INF-TBD-01 | Primary and DR data-centre sites; approved geography, data sovereignty, physical security and government hosting authority. | Government Hosting / Programme Sponsor | Before infrastructure procurement. |
| INF-TBD-02 | Kubernetes cluster layout, control-plane ownership, worker-node pools, failure domains, namespace policy and network plugin. | Cloud Platform / Kubernetes Lead | Before cluster build. |
| INF-TBD-03 | Network topology, IP/VLAN/subnet plan, DNS, load balancer, ingress, firewall, WAF/DDoS, VPN/private links and provider egress. | Government Network / Security Authority | Before connectivity testing. |
| INF-TBD-04 | PostgreSQL HA implementation, synchronous commit mode, standby placement, fencing/quorum, connection endpoint and failover authority. | DBA / Data Platform Lead | Before production DB setup. |
| INF-TBD-05 | Geographic DR replication mode, bandwidth/latency, replica apply delay, promotion policy and failback sequence. | DBA / Hosting Authority | Before DR build. |
| INF-TBD-06 | Backup tooling, frequency, base/WAL schedule, independent storage, immutable/offline policy, retention and restore-key custody. | DBA / Backup Operations / Records Authority | Before production data. |
| INF-TBD-07 | KMS/HSM/secret manager product, key ownership, rotation interval, escrow/recovery and dual-control procedure. | Government Security / Key Custodian | Before secrets/production deployment. |
| INF-TBD-08 | Exact compatible patch versions, Node/PostgreSQL/Prisma drivers, base images, Kubernetes patch and support policy. | Technical Lead / DevOps | At engineering kickoff. |
| INF-TBD-09 | Web/worker CPU/memory requests/limits, replica ranges, autoscaling metrics, DB sizing, storage/IOPS and network capacity. | Performance Lead / Hosting Authority | After pilot workload model. |
| INF-TBD-10 | Telemetry stack/vendor, log/metric/trace retention, sampling, access roles, SIEM integration, alert routing and on-call schedule. | Platform Operations / Security | Before operational acceptance. |
| INF-TBD-11 | Incident severity definitions, response/escalation contacts, comms channels, status page ownership and post-incident review process. | Provincial IT Operations / Programme Governance | Before pilot go-live. |
| INF-TBD-12 | Approved hospital downtime documentation, author/time evidence, reconciliation authority and clinical emergency procedure. | Hospital Director/MS / Clinical Safety / IT | Before clinical UAT. |
| INF-TBD-13 | Production environment separation and DR readiness model (warm/standby capacity, DNS/certificates, secret replication and access). | Hosting Authority / DevOps / Security | Before DR acceptance. |
| INF-TBD-14 | Release window/change board, image signing/attestation requirements, migration approval and rollback authority. | DevOps / Technical Governance | Before release pipeline sign-off. |
| INF-TBD-15 | Service support ownership, maintenance windows, platform/DB support SLAs and maintenance budget. | Government Operating Owner / Finance | Before provincial handover. |
| INF-TBD-16 | Exact performance target values for throughput/latency after pilot measurement; workload growth assumptions by facility tier. | Programme Owner / Performance Lead | Before G1/G2 load capacity baseline. |

# 18. Production Readiness and Go-Live Checklist

| **Gate** | **Required evidence** |
| --- | --- |
| Architecture approval | E7 logical topology, security boundaries, database/DR design and deployment units approved by architecture board. |
| Hosting/procurement | Primary and DR sites, data-centre capacity, Kubernetes, network, storage, database, cache and backup services approved and ready. |
| Security | TLS, storage/backup encryption, KMS/secrets, privileged access, tenant guard/RLS, logging minimization and security monitoring verified. |
| Database resilience | Primary/standby failover, geographic DR and independent backup restore passed; measured RPO/RTO recorded and approved. |
| Application deployment | At least two stateless production web replicas; workers and migrate deployed with correct service identities, probes and resource controls. |
| CI/CD | Same image digest promotion; scans/tests; reviewed expand/contract migrations; release/rollback rehearsal passed. |
| Observability | Logs/metrics/traces/health checks/alerts cover web, PostgreSQL, Redis, workers, integrations and module/system health. |
| Capacity | Representative workload baseline and peak/burst/soak test; resource headroom and scaling policy approved. |
| Incident response | Named incident commander/on-call contacts, DB failover/DR, backup restore, provider outage, module outage, central outage and downtime runbooks. |
| Hospital readiness | Pilot hospital connectivity and representative user workflow; configuration/UAT/training/Director-MS approval complete. |
| Documentation/handover | Runbooks, recovery credentials/key procedure, change history, architecture records, vendor contacts and support budget handed to operating owner. |

**PRODUCTION STATUS  **No production go-live is implied by completing this document. The architecture’s G1 feature-development gate and later G2/G4 readiness gates remain separately binding; actual infrastructure must pass the acceptance tests above.

# Appendix A. SRS Traceability

| **SRS ID** | **Requirement summary** | **E7 coverage** | **SRS ID** | **Requirement summary** | **E7 coverage** |
| --- | --- | --- | --- | --- | --- |
| NFR-SEC-001 | TLS on all browser-to-server and service-to-service communication. | §6 Network; §10 Security; INF-T08. | NFR-SEC-002 | Database volumes and backups encrypted at rest with managed keys, rotation and separation of duties. | §9 Backup/DR; §10 Key management; INF-T08/17. |
| NFR-SEC-003 | Passwords securely hashed; secrets in approved secret store, never source control. | §10 Security; §11 CI/CD; INF-T09. | NFR-SEC-004 | Server-side authorization and tenant guard protect all read/write paths, including workers, webhooks and raw SQL. | §8.2 Data/tenant controls; §10 Security; INF-T10. |
| NFR-SEC-005 | PostgreSQL RLS provides added tenant isolation; transaction-local pool context prevents leakage. | §8.2 PostgreSQL controls; INF-T10. | NFR-SEC-006 | Break-glass temporary/reasoned/limited/expired/reviewed. | §10 Security and audit. |
| NFR-SEC-007 | No real patient/identity data, secrets or identifiable logs in consumer AI or synthetic environments. | §5 Environments; §10 Security; INF-T09. | NFR-AVL-001 | Stateless horizontally scalable app nodes; at least two production replicas. | §4/§7 Compute; INF-T01/02. |
| NFR-AVL-002 | PostgreSQL primary/standby HA, geographic DR and independent protected backups. | §8/§9 Data and DR; INF-T03/04/05/06. | NFR-AVL-003 | RPO <= 5 min and RTO <= 60 min targets until tested and approved. | §9 Recovery targets; INF-T03/04. |
| NFR-AVL-004 | Redis rebuildable from PostgreSQL and not authoritative. | §8.3 Redis; INF-T07. | NFR-AVL-005 | Temporary integration failure does not block clinical workflow; durable retries/reconciliation. | §4 Deployable units; §14 Incidents; INF-T11. |
| NFR-AVL-006 | Module-specific outage static page while unrelated modules continue where dependencies allow. | §14 Degraded operations; INF-T12. | NFR-AVL-007 | Central infrastructure outage static system page and approved downtime procedures. | §14 Degraded operations; INF-T13/18. |
| NFR-PERF-001 | Scale to more hospitals without per-hospital deployment or hard-coded tenant limit. | §2/§3 centralized topology; §13 sizing. | NFR-PERF-002 | Workload model covers tertiary, DHQ, THQ, shift changes and emergency bursts. | §13 capacity and load sizing; INF-T16. |
| NFR-PERF-003 | Queue displays/dashboard refresh use cache/pub-sub or equivalent, not uncontrolled DB polling. | §8.3 Redis; §12 observability. | NFR-PERF-004 | Record p50/p95 waiting times and workflow latency by queue/hospital. | §12 metrics; §13 sizing. |
| NFR-PERF-005 | Exact latency/throughput targets TBD until pilot workload/hardware/network capacity baseline. | §13 sizing; INF-T16. | NFR-MNT-001 | Strict TypeScript, module boundaries, reviewed migrations and automated CI gates. | §11 CI/CD; INF-T15. |
| NFR-MNT-002 | Configuration versioned/auditable/permission controlled; policies not hard-coded. | §5 environments; §11 release. | NFR-MNT-003 | Errors do not expose patient identifiers, credentials, secrets or stack traces. | §10/§12 security/logging. |
| NFR-OPS-001 | Centralized logs, metrics, tracing, health checks and alerting for web, DB, Redis, workers and integrations. | §12 observability; INF-T14. | NFR-OPS-002 | Staged release, rollback and migration discipline. | §11 CI/CD; INF-T15. |

# Appendix B. Infrastructure Runbook Index

**RB-01 - Primary PostgreSQL node failover**

**Owner: **DBA / platform on-call  **Minimum contents: **Fencing, quorum, standby promotion, connection reconnection, transaction validation, actual RPO/RTO and return-to-primary.

**RB-02 - Geographic DR site activation and failback**

**Owner: **Incident commander + DBA + hosting  **Minimum contents: **Site-loss declaration, primary fencing, DR promotion, DNS/endpoints, workers, provider callback reconciliation and failback.

**RB-03 - Independent backup / point-in-time restore**

**Owner: **DBA + backup operator + security  **Minimum contents: **Isolated restore, key recovery, WAL selection, data integrity, tenant isolation, app verification and evidence.

**RB-04 - Ransomware / suspected logical corruption**

**Owner: **Security incident lead + DBA  **Minimum contents: **Containment, evidence preservation, credential rotation, clean backup choice, restore validation and safe cutover.

**RB-05 - Redis unavailable / rebuild**

**Owner: **Platform on-call  **Minimum contents: **Confirm PostgreSQL truth, reset/rebuild cache, rehydrate displays, verify tokens and ensure no duplicate business actions.

**RB-06 - Worker-outbox backlog / dead letter**

**Owner: **Integration owner + platform  **Minimum contents: **Stop unsafe retry storm, inspect attempt/provider state, idempotent retry, reconcile ambiguous calls and clear backlog.

**RB-07 - Module-specific maintenance mode**

**Owner: **Module owner + IT Support  **Minimum contents: **Set module health, static page, confirm unaffected dependencies, open IT ticket, restore and regression test.

**RB-08 - Central platform / network outage**

**Owner: **Incident commander + network/hosting  **Minimum contents: **Static system page, emergency downtime guidance, infrastructure restoration, queued event reconciliation and post-incident review.

**RB-09 - Production release / rollback**

**Owner: **Release manager + DevOps + module owner  **Minimum contents: **Release approval, backup checkpoint, migrate, promote digest, health gates, stop/rollback and post-release validation.

**RB-10 - Key/secret rotation or compromise**

**Owner: **Security + key custodian + platform  **Minimum contents: **Revoke old secret, issue replacement, rotate cert/key, update runtime injection, validate callers and retain audit evidence.

# Appendix C. Source References

| **Source document** | **Sections used** |
| --- | --- |
| Architecture v1.5 | §3.1 overall topology; §§3.2–3.4 deployment style, stack and deployable units; §3.6 module health/maintenance presentation; §16.1–16.9 authentication, authorization, tenant isolation, encryption, audit and security monitoring; §§17.1–17.4 HA/DR/degraded operations/downtime; §§18.1–18.3 hospital onboarding and resilience test; §19 roadmap and gates; Appendix D ADRs; Appendix E E7. |
| SRS v0.1 | §3.3–3.4 operating environment/technology constraints; §9.1 security; §9.2 availability/recovery; §9.3 performance/scalability; §9.4 maintainability/usability/operations (NFR-SEC, NFR-AVL, NFR-PERF, NFR-MNT, NFR-OPS). |
| Database ERD & Data Dictionary v0.1 | Canonical global/tenant entities and hospitalId classification; migration/schema controls; audit/outbox entities; RLS/tenant context and transaction invariants. |
| Roles & Permissions Matrix v0.1 | Infrastructure/platform operation and module-health access boundaries; privileged role/MFA and no automatic clinical chart access; monitor/DC aggregate read-only restrictions. |
| API & Module Contracts v0.1 | §2 runtime topology; §2.2 deployable units; shared domain layer; worker/webhook command path; §12 CI and migration tests; provider outage/retry/idempotency rules. |
| Master Module Specifications v0.1 | M15 IT Helpdesk and Module Health; M18 Integrations/Outbox; M19 Audit/Security/Reports; module outage, go-live and recovery acceptance. |
| Configuration Catalogue v0.1 | Provider environment/secret reference settings; ModuleHealthStatus; hospital configuration/go-live gates; outstanding network, retention, telemetry and SLA decisions. |

KP-HMS-INF-001  |  v0.1  |  11 November 2026  |  Page