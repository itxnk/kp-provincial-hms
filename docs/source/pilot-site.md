KP PROVINCIAL HMS  |  PILOT SITE BASELINE

**PILOT SITE**
**BASELINE**

**KP Provincial Hospital Management System**

E9 engineering deliverable • tertiary pilot selection • clinical and operational baseline • data • connectivity • devices • hospital configuration

**DOCUMENT STATUS  **Version 0.1 — pilot site baseline dossier and survey pack. The controlling architecture requires selection of one tertiary pilot and named clinical, product and IT owners. The available project documents name LRH, KTH and MMC as tertiary examples but do not record an approved pilot selection or verified site inventory. This document therefore provides the selection decision and site survey forms; it does not claim that any candidate has been surveyed or approved.

**Document ID: **KP-HMS-SITE-001

**Version / date: **v0.1 / 11 November 2026

**Deliverable: **Architecture Appendix E — E9 Pilot Site Baseline

**Controlling architecture: **KP Provincial HMS Final Architecture v1.5, 10 November 2026

**Requirements baseline: **KP Provincial HMS SRS v0.1

**Supporting baselines: **Master Module Specifications v0.1; Configuration Catalogue v0.1; Testing & Traceability Plan v0.1; E7 Infrastructure & Deployment Design v0.1

**Pilot site status: **NOT SELECTED — decision required

**Survey status: **NOT STARTED — site evidence required

**Primary audience: **Programme Sponsor, Hospital Director/MS, clinical owners, product owner, hospital IT, department heads, QA and government data/IT authorities

# Document Control and Interpretation

| **Control** | **Definition** |
| --- | --- |
| Purpose | Select and establish one tertiary pilot baseline by recording the facility’s actual organization, current workflows, data sources, connectivity, devices, staffing, physical resources, enabled services, policy ownership and readiness. [SOURCE: Architecture E9] |
| What this document is | A site selection worksheet, on-site survey checklist, evidence register and baseline dossier template. It is designed to be completed jointly by programme and hospital owners. [PROPOSED format] |
| What this document is not | It is not a claim that LRH, KTH, MMC or any other hospital has been selected, audited, technically assessed, approved or promised as the pilot. No actual hospital inventory or measured performance values are provided in the available sources. |
| Candidate names | Architecture v1.5 names Lady Reading Hospital (LRH), Khyber Teaching Hospital (KTH) and Mardan Medical Complex (MMC) as tertiary examples. They are candidate references only, not a ranked or approved shortlist. |
| Source labels | [SOURCE] stated in architecture/SRS or prior approved design; [PROJECT DECISION] confirmed in project discussions; [TO BE SURVEYED] site facts not yet collected; [TBD] policy/authority/value requires an owner decision; [PROPOSED] site survey/control method for approval. |
| No invented values | All names, counts, capabilities, workflows, device models, network speeds, data volumes, owners, dates and performance measures for the selected site must be sourced from site evidence. Blank/TBD is preferable to an assumption. |
| Privacy | Use aggregate metadata and approved inventories. No real patient CNIC/B-Form, names, clinical records, credentials or identifiable logs may be copied into this document or consumer AI tools. Any necessary data inspection must remain inside the authorized hospital/government environment. |
| Acceptance | The completed baseline supports E9 sign-off and E10 synthetic-data design. It does not itself authorize data migration, production access, clinical policy changes or hospital go-live. |

# 1. Source hierarchy and baseline rules

Architecture v1.5 Appendix E defines E9: select one tertiary pilot; name clinical/product/IT owners; map current workflows, data, connectivity, devices and hospital configuration.

Architecture v1.5 §18 defines the onboarding process: registry; real departments/services; wards/beds/theatres/PACU/labs/imaging/pharmacies/stores/assets; roles/staff; schedules/capacity/queues/fees/stock/SLA/notifications; any legacy migration under separate approval; synthetic test data; independent testing; end-user testing; defects/training; Director/MS and provincial approval.

SRS ORG-001..ORG-008 governs registry, unlimited hospital expansion, actual capability enablement, resource configuration, scoped assignments, technical/end-user tests, training, activation and evidence retention.

Configuration Catalogue v0.1 governs the 41 service templates, site readiness evidence, scope/authority and configuration status. A global template does not mean a service is provided at this hospital.

Master Module Specifications v0.1 UC-13 requires each new hospital to be configured and individually tested by testers and role-based end users before activation.

E8 requires site-specific UAT for every enabled service and role. Passing at the pilot does not automatically accept another hospital.

The platform is centrally hosted and multi-tenant: no hospital-specific code branch, separate deployment or separate module/hospital database. Site-specific differences are approved configuration data.

**PILOT SITE STATUS  **Until a candidate is formally selected and named owners accept their roles, E9 remains a template/decision pack. Do not label a candidate “pilot ready” based on the architecture example list alone.

# Contents

2. E9 Deliverable and Completion Criteria

3. Pilot Hospital Selection

4. Governance and Named Site Owners

5. Official Hospital Profile

6. Department and Service Capability Baseline

7. Staffing, Roles and Workforce Baseline

8. Physical Resources, Equipment and Asset Baseline

9. ICT Connectivity and Device Survey

10. Existing Systems and Data Inventory

11. Current-State Workflow Mapping

12. Operational Volume and Performance Baseline

13. Integrations and External Dependencies

14. Policy, Privacy and Clinical Governance Dependencies

15. Configuration and Data Mapping to HMS

16. Pilot Test and User Acceptance Readiness

17. Site Risks, Gaps and Decisions

18. Survey Method and Evidence Standards

19. E9 Completion and Approval Gate

Appendix A. Candidate Selection Worksheet

Appendix B. Complete 41-Service Survey Register

Appendix C. Current Workflow Capture Sheet

Appendix D. Resource and Device Inventory Templates

Appendix E. Data Source Inventory Template

Appendix F. Connectivity Test Sheet

Appendix G. Named Owner and UAT Role Register

Appendix H. E9 Open Decision Register

Appendix I. Source References

# 2. E9 Deliverable and Completion Criteria

| **E9 requirement** | **Required output** | **Completion evidence** |
| --- | --- | --- |
| Select one tertiary pilot | One formally named government tertiary hospital; selection decision and rationale. | Signed pilot selection record; no alternative candidate remains implicitly active. |
| Name clinical owners | Named Clinical Lead / Clinical Safety owner and departmental champions. | Names, titles, departments, authority, contacts and written acceptance of role. |
| Name product owner | Named product/business owner authorized to resolve workflow requirements and manage scope. | Signed assignment, decision authority, availability and escalation path. |
| Name IT owner | Named hospital IT lead and technical/network contacts. | Signed assignment, local IT contacts, infrastructure survey access and support escalation. |
| Map current workflows | Observed current-state workflows, exceptions, queues, documents, hand-offs and current approval points. | Workflow sheets with interview/observation evidence and department validation. |
| Map data | Systems/registers, data classes, owners, identifiers, formats, quality, volumes and migration relevance. | Data inventory with source/evidence and privacy/legal decision status. |
| Map connectivity | WAN/LAN, internet, coverage, measured latency/packet loss/bandwidth, redundancy and outage process. | Site IT/network survey and test results signed by site IT owner. |
| Map devices | Workstations, printers, barcode/label scanners, tablets, network/UPS and specialty equipment required for workflows. | Physical asset inventory with location, condition, owner and service relevance. |
| Map hospital configuration | Actual departments, 41-service enablement, people, schedules, capacity, queues, beds, theatres, machines, pharmacies, fees and assets. | Completed site configuration matrix, evidence and approvals. |
| Prepare testing/UAT | Role-specific tests and end-user representatives for all enabled services. | Signed UAT participant matrix, test data needs, test windows and site-specific acceptance plan. |

## 2.1 E9 exit criteria

One pilot hospital is selected from an approved candidate decision; its official registry identity is confirmed by the authorized health authority.

Clinical, product and IT owners are named, with department champions and decision rights recorded.

All enabled/disabled service capabilities are classified against the 41-service global registry, with evidence and accountable department owner.

Current-state workflows are mapped for the pilot’s enabled clinical and administrative services, including exceptions and downtime paths.

Data, connectivity, devices, staffing and physical-resource inventories are completed to a level sufficient to configure the hospital and design E10 data fixtures.

Policy/legal/provider dependencies are assigned; no site-specific clinical or finance rule is silently invented.

Site-specific E8 test/UAT coverage is defined, role-based end-user participants are identified, and training/acceptance gates are agreed.

The site baseline is reviewed and signed by pilot sponsor, Hospital Director/MS, clinical lead, product owner, IT owner and programme owner.

# 3. Pilot Hospital Selection

Architecture v1.5 identifies LRH, KTH and MMC as tertiary teaching-hospital examples. E9 requires selection of one tertiary pilot. The current documents do not record a selected candidate, selection score or formal sponsor commitment.

| **Candidate referenced in architecture** | **Candidate status** | **What must be verified before selection** |
| --- | --- | --- |
| Lady Reading Hospital (LRH), Peshawar | EXAMPLE ONLY — not selected | Sponsor commitment; clinical/product/IT owner availability; services and resource capability; staff participation; network/device readiness; data access authority; pilot support capacity. |
| Khyber Teaching Hospital (KTH), Peshawar | EXAMPLE ONLY — not selected | Same evidence categories; do not infer readiness from tertiary status or name appearance. |
| Mardan Medical Complex (MMC), Mardan | EXAMPLE ONLY — not selected | Same evidence categories; confirm site willingness, scope, data governance and technical support. |
| Other government tertiary hospital | Only if formally proposed and approved | Must meet the same tertiary classification, sponsor, clinical governance, product/IT ownership and survey criteria. |

## 3.1 Selection criteria worksheet

| **Criterion** | **Evidence required** | **Score / notes** |
| --- | --- | --- |
| Executive sponsorship | A named programme/hospital sponsor can authorize participation, access and decisions. | [TO BE SCORED] |
| Clinical leadership | Clinical Safety/Clinical Informatics owner and department champions can review protocols and participate in UAT. | [TO BE SCORED] |
| Product ownership | A named operational/product owner can validate workflows, scope and acceptance. | [TO BE SCORED] |
| Hospital IT readiness | IT owner can provide network/device/system inventories and support integration/testing. | [TO BE SCORED] |
| Representative service breadth | Site can support a representative subset of the 41 services and core patient journey. Actual services must be surveyed. | [TO BE SCORED] |
| End-user participation | Reception, ER, doctors, nurses, lab, radiology, pharmacy, IPD, OT, billing, HR, Works and IT users can participate where enabled. | [TO BE SCORED] |
| Data governance readiness | Authorized data owner, privacy/legal authority and controlled access to aggregate data inventory. | [TO BE SCORED] |
| Connectivity/device feasibility | Network and workstations can be surveyed and tested; gaps can be remediated or explicitly risk-accepted. | [TO BE SCORED] |
| Operational change capacity | Training, go-live support, downtime procedures and hypercare can be provided. | [TO BE SCORED] |
| Risk and dependency profile | Critical blockers and external provider/data dependencies are visible and have accountable owners. | [TO BE SCORED] |

**SELECTION RULE [PROPOSED]  **Do not rank LRH/KTH/MMC without evidence. A selection score may be applied only after the programme approves weights and collects comparable evidence. The signed decision must state the selected facility, rationale, exclusions, sponsor and effective date.

# 4. Governance and Named Site Owners

The architecture and E8 explicitly require named clinical, product and IT owners. The table below is intentionally unfilled; role titles are not substitutes for the names and decision authority needed for site execution.

| **Owner role** | **Named person / title** | **Decision / evidence responsibility** | **Reporting line** |
| --- | --- | --- | --- |
| Pilot Site Sponsor | [NAME / TITLE TO BE RECORDED] | Authorize pilot participation, resolve escalations, support resourcing and obtain hospital leadership commitment. | Programme / Hospital leadership |
| Hospital Director / MS | [NAME / TITLE TO BE RECORDED] | Site executive/clinical operational sign-off; approve local readiness and recommend activation. | Hospital management |
| Clinical Lead / Clinical Safety owner | [NAME / TITLE TO BE RECORDED] | Approve clinical workflow oracles, clinical policy dependencies, simulation outcomes and safety acceptance. | Clinical governance |
| Product Owner | [NAME / TITLE TO BE RECORDED] | Own site workflows, requirements clarification, scope, priority, acceptance and change requests. | Programme product team |
| Hospital IT Lead | [NAME / TITLE TO BE RECORDED] | Own systems, devices, LAN/WAN, network survey, account/device support and site technical coordination. | Hospital IT |
| Medical Records / Data Owner | [NAME / TITLE TO BE RECORDED] | Inventory source systems/registers, data quality, access permissions, retention and migration decision inputs. | Medical Records / authorized data controller |
| Privacy / Security contact | [NAME / TITLE TO BE RECORDED] | Approve data collection, confidentiality, secure access and incident escalation. | Government security/privacy authority |
| Department Champions | [NAMES / DEPARTMENTS TO BE RECORDED] | Validate each enabled service and provide staff/resource/process evidence. | Department heads |
| Finance Lead | [NAME / TITLE TO BE RECORDED] | Provide fee/cashier/reconciliation baseline and delegated finance authority. | Hospital Finance |
| HR / Workforce Lead | [NAME / TITLE TO BE RECORDED] | Provide staff deployment, qualification, roster, leave and attendance baseline. | Hospital HR |
| Works / Biomedical Lead | [NAME / TITLE TO BE RECORDED] | Provide asset/resource condition, maintenance divisions, tickets and operational holds. | Works / Biomedical |
| QA / UAT Lead | [NAME / TITLE TO BE RECORDED] | Prepare site test evidence, role-based UAT, defect closure and readiness reporting. | Programme QA |
| Integration / Provider Lead | [NAME / TITLE TO BE RECORDED] | Inventory local systems and coordinate official partner/provider specifications and test access. | Integration team / provider counterparts |

## 4.1 Decision rights and boundaries

Hospital Admin configures the assigned hospital within delegated authority; cannot override provincial policy or create clinical protocols.

Qualified clinical owners approve clinical triage, direct-access diagnostics, test reference ranges, critical thresholds, imaging preparation, admission/bed eligibility, medicine and OT priority rules.

Provincial Finance Authority sets province-wide fee policy; Hospital Admin manages local fees only where formally delegated; Finance Supervisor maker-checker controls adjustments/refunds.

DC and monitors remain aggregate/read-only; no patient-identifiable clinical chart access and no operational/configuration actions.

Super Admin manages platform/hospital registry and admin assignments; Super Admin status does not grant unrestricted patient clinical record access.

IT Support and infrastructure operators do not gain clinical record access by virtue of technical support duties.

# 5. Official Hospital Profile

Complete from official hospital registry/notification and verify with the hospital’s authorized administrative office. Do not invent official names, codes, tier, district or status.

| **Profile field** | **Value / evidence** |
| --- | --- |
| Official hospital name | [TO BE VERIFIED] |
| Official hospital/facility code (if issued) | [TO BE VERIFIED] |
| Hospital tier | TERTIARY (selection criterion) — official classification evidence required |
| District / administrative jurisdiction | [TO BE VERIFIED] |
| Physical address / site boundaries | [TO BE VERIFIED] |
| Authorized hospital owner / accountable authority | [TO BE NAMED] |
| Official route slug (proposed only; not reserved) | [TO BE CREATED AFTER REGISTRY APPROVAL] |
| Hospital registry hospitalId | Generated UUID — create only through approved registry process |
| Operational status | CONFIGURING / TESTING / READY_FOR_APPROVAL until all gates pass |
| Normal operating calendar / timezone | [TO BE SURVEYED / APPROVED] |
| Department/service operating hours | [TO BE SURVEYED PER SERVICE] |
| Hospital main contact / emergency contact | [TO BE VERIFIED IN SECURE INTERNAL REGISTER] |
| Survey date(s) / survey team | [TO BE COMPLETED] |
| Official source documents / verification evidence | [DOCUMENT REFERENCES TO BE ATTACHED] |

**REGISTRY MODEL  **hospitalId and URL slug are unique registry values. A proposed slug in this survey is not an active tenant. Registry creation/status transitions are controlled by authorized Super Admin and onboarding approval (SRS ORG-001..ORG-003).

# 6. Department and Service Capability Baseline

For each of the 41 global templates, the pilot site must record whether it operates the service and what evidence proves the capability. Only actual and authorized services may be enabled. A disabled/unavailable service must not be selectable or bookable at the pilot.

## 6.1 Capability status definitions

| **Status** | **Use when** | **Required evidence** |
| --- | --- | --- |
| TO_SURVEY | No site evidence has been collected yet. | No configuration decision is implied. |
| ENABLED | The hospital actually operates the service and is ready/configured for HMS workflows. | Department owner, staff, qualification, equipment/room, operating hours, catalogue and required policy approvals. Evidence reference. |
| NOT_PROVIDED | The hospital does not provide this service. | Department/management confirmation; referral destination if applicable. |
| PLANNED | Service is intended for future capability but not currently operational. | Approved plan and target condition; keep disabled until accepted. |
| SUSPENDED | Service temporarily unavailable. | Reason, effective date, affected bookings/referrals and authorization. |
| NOT_APPLICABLE | Not applicable to this facility or pilot scope. | Reason and reviewer approval; must not be an unexplained blank. |

## 6.2 Service capability evidence required

Clinical specialty: active qualified doctor deployments, specialty/qualification mapping, clinic schedule/capacity, room/equipment, queue, referral route and actual operating hours.

Surgical specialty: surgeons, anaesthesia/nursing, theatre and recovery resources, specialty equipment, procedure catalogue, sterile sets and appropriate post-operative bed class.

Laboratory: test catalogue, specimen collection/handling, trained staff, equipment/method, units/reference ranges/critical thresholds and verification arrangements.

Radiology: actual modality and working machine, trained technologist/radiologist, preparation/safety checklist, PACS/RIS linkage or approved manual route, maintenance status.

Pharmacy/stores/CSSD: locations, formulary, stock/batch capability, trained staff, supply/receipt path, sterilization equipment, indicators and quarantine arrangements.

Non-clinical support: responsible team, hours, equipment/resources, request/incident workflow, escalation and relevant audit/finance controls.

## 6.3 Pilot site 41-service capability survey register

| **#** | **Service group** | **Global service template** | **Pilot status** | **Owner / evidence ref** |
| --- | --- | --- | --- | --- |
| 1 | Medical and allied | Cardiology | TO_SURVEY | Owner / evidence TBD |
| 2 | Medical and allied | Pulmonology | TO_SURVEY | Owner / evidence TBD |
| 3 | Medical and allied | Gastroenterology / Hepatology | TO_SURVEY | Owner / evidence TBD |
| 4 | Medical and allied | Nephrology | TO_SURVEY | Owner / evidence TBD |
| 5 | Medical and allied | Neurology | TO_SURVEY | Owner / evidence TBD |
| 6 | Medical and allied | Paediatrics / Neonatology | TO_SURVEY | Owner / evidence TBD |
| 7 | Medical and allied | General Medicine | TO_SURVEY | Owner / evidence TBD |
| 8 | Medical and allied | Endocrinology / Diabetology | TO_SURVEY | Owner / evidence TBD |
| 9 | Medical and allied | Dermatology | TO_SURVEY | Owner / evidence TBD |
| 10 | Medical and allied | Psychiatry | TO_SURVEY | Owner / evidence TBD |
| 11 | Medical and allied | Medical Oncology | TO_SURVEY | Owner / evidence TBD |
| 12 | Surgical and allied | General Surgery | TO_SURVEY | Owner / evidence TBD |
| 13 | Surgical and allied | Orthopaedics | TO_SURVEY | Owner / evidence TBD |
| 14 | Surgical and allied | Obstetrics / Gynaecology | TO_SURVEY | Owner / evidence TBD |
| 15 | Surgical and allied | Neurosurgery | TO_SURVEY | Owner / evidence TBD |
| 16 | Surgical and allied | Urology | TO_SURVEY | Owner / evidence TBD |
| 17 | Surgical and allied | ENT | TO_SURVEY | Owner / evidence TBD |
| 18 | Surgical and allied | Ophthalmology | TO_SURVEY | Owner / evidence TBD |
| 19 | Surgical and allied | Anaesthesia & Critical Care | TO_SURVEY | Owner / evidence TBD |
| 20 | Surgical and allied | Cardiac Surgery | TO_SURVEY | Owner / evidence TBD |
| 21 | Surgical and allied | Plastic & Reconstructive Surgery | TO_SURVEY | Owner / evidence TBD |
| 22 | Surgical and allied | Paediatric Surgery | TO_SURVEY | Owner / evidence TBD |
| 23 | Surgical and allied | Dental & Maxillofacial | TO_SURVEY | Owner / evidence TBD |
| 24 | Diagnostic and therapeutic support | Pathology & Laboratory Medicine | TO_SURVEY | Owner / evidence TBD |
| 25 | Diagnostic and therapeutic support | Radiology & Imaging | TO_SURVEY | Owner / evidence TBD |
| 26 | Diagnostic and therapeutic support | Blood Bank & Transfusion | TO_SURVEY | Owner / evidence TBD |
| 27 | Diagnostic and therapeutic support | Dialysis Unit | TO_SURVEY | Owner / evidence TBD |
| 28 | Diagnostic and therapeutic support | Endoscopy Suite | TO_SURVEY | Owner / evidence TBD |
| 29 | Diagnostic and therapeutic support | Physiotherapy & Rehabilitation | TO_SURVEY | Owner / evidence TBD |
| 30 | Diagnostic and therapeutic support | Central Sterile Services Department (CSSD) | TO_SURVEY | Owner / evidence TBD |
| 31 | Non-clinical support | Stores & Supply Chain | TO_SURVEY | Owner / evidence TBD |
| 32 | Non-clinical support | Dietary & Clinical Nutrition | TO_SURVEY | Owner / evidence TBD |
| 33 | Non-clinical support | Quality Assurance & Infection Control | TO_SURVEY | Owner / evidence TBD |
| 34 | Non-clinical support | Mortuary | TO_SURVEY | Owner / evidence TBD |
| 35 | Non-clinical support | Ambulance & Patient Transport | TO_SURVEY | Owner / evidence TBD |
| 36 | Non-clinical support | Laundry & Housekeeping | TO_SURVEY | Owner / evidence TBD |
| 37 | Non-clinical support | Security & Access Control | TO_SURVEY | Owner / evidence TBD |
| 38 | Non-clinical support | EPI / Immunisation | TO_SURVEY | Owner / evidence TBD |
| 39 | Non-clinical support | Medical Records & Medico-Legal | TO_SURVEY | Owner / evidence TBD |
| 40 | Non-clinical support | HIMS / IT Support | TO_SURVEY | Owner / evidence TBD |
| 41 | Non-clinical support | Finance & Accounts | TO_SURVEY | Owner / evidence TBD |

# 7. Staffing, Roles and Workforce Baseline

Capture current authorized and deployed workforce, not merely sanctioned posts. The canonical model is one global staff identity with one or more dated hospital StaffDeployment records. A transfer updates deployments; it must not create duplicate staff accounts.

| **Workforce group** | **Capture details** | **Current verified baseline** |
| --- | --- | --- |
| Consultants / specialists | By specialty, active deployment, qualification, OPD/OT/on-call schedule, leave/availability, capacity basis. | [COUNT / DATA SOURCE TBD] |
| Medical Officers / TMOs | By department, role, active status, shifts, OPD/ER coverage and supervisor. | [COUNT / DATA SOURCE TBD] |
| Nursing staff | By ward/department, qualification, shift, skill/certification, coverage and charge nurse. | [COUNT / DATA SOURCE TBD] |
| Reception / registration staff | By counter/shift, assisted registration responsibilities, training and access scope. | [COUNT / DATA SOURCE TBD] |
| Laboratory staff | Collectors, technicians, supervisors, verifiers; qualification and bench/method coverage. | [COUNT / DATA SOURCE TBD] |
| Radiology staff | Technologists, radiologists/reporters, modality-specific competency and schedules. | [COUNT / DATA SOURCE TBD] |
| Pharmacy / stores / CSSD | Pharmacists, dispensers, storekeepers, CSSD staff and authorized verifiers. | [COUNT / DATA SOURCE TBD] |
| Finance / cashier | Billing officers, cashiers, supervisors and maker-checker approval roles per shift. | [COUNT / DATA SOURCE TBD] |
| HR / Works / IT / support | HR officers, attendance support, maintenance divisions, IT support, security and housekeeping. | [COUNT / DATA SOURCE TBD] |
| Hospital management | Director/MS, Hospital Admin, Hospital Monitor and approved department leads. | [ASSIGNMENTS TBD] |

## 7.1 Staff and role data fields

| **Record / canonical name** | **Site baseline fields to capture** |
| --- | --- |
| GlobalUser | Existing unique staff identifier source, identity matching method, account status, credential source, duplicate risk; do not copy identity numbers into this document. |
| StaffDeployment | hospitalId, staffDeploymentId, department, jobTitleCode/role, specialty, employmentStatus, effectiveFrom/effectiveTo and supervisor. |
| StaffSpecialtyQualification | Specialty/qualification code, issuing authority, verification evidence, expiry date where applicable, modality/procedure scope. |
| DoctorSchedule | OPD/OT/ON_CALL/OTHER pattern, local day/time, effective dates, session locations, planned exceptions and approving role. |
| DoctorCapacity | PATIENTS_PER_SESSION / CONSULTATION_MINUTES / DAILY_LIMIT; value and approved clinical/operational authority. |
| Roster / ShiftAssignment | Coverage demand, shift times, skill requirements, leave/availability, rest rules and human approver. |

**NO ASSUMED STAFF COUNTS  **The architecture does not provide the pilot hospital’s sanctioned, present or available staff counts. Collect actual values from HR and department owners, distinguish sanctioned posts from active deployments, and confirm qualifications before activation.

# 8. Physical Resources, Equipment and Asset Baseline

| **Resource family** | **Required baseline attributes** |
| --- | --- |
| Wards / beds | Ward, bed code, class (general/ICU/CCU/NICU/HDU/isolation or site-approved classes), floor/room, asset linkage, current operational status, cleaning/maintenance holds and eligibility restrictions. |
| Theatres / recovery | OtTheatre, OT session pattern, procedure room, PACU/recovery slot, theatre equipment, sterile set availability, post-op bed classes and support services. |
| Laboratory | Sections/benches, analyzers, specimen collection areas, barcode/label printers, centrifuges, storage, backup/manual process and maintenance state. |
| Radiology | Each modality: X-ray, ultrasound, fluoroscopy, CT, MRI where actually operated; equipment ID, model, serial asset reference (secure inventory), room, uptime, service contract, PACS/RIS connection. |
| Pharmacy / stores | Central and sub-pharmacy locations; ER/OPD/ward points if operated; stock locations, cold storage where applicable, batch/expiry tracking capability and secure access. |
| CSSD | Collection point, decontamination, cleaning/packing area, sterilizers/autoclaves, load logging, indicators, pack traceability and failed-load quarantine. |
| Blood bank / dialysis / endoscopy etc. | Actual stations/machines, capacity, emergency availability, staff cover, safety requirements and local workflow. |
| Works / biomedical assets | Asset registry source, division (Biomedical, Electrical, Plumbing/Medical Gas, HVAC, Civil/Carpentry as configured), operational condition, maintenance holds and responsible owner. |
| Patient-facing / clerical | Reception counters, triage workstations, OPD desks, billing/cashier counters, report collection areas and patient display screens. |

## 8.1 Resource inventory worksheet

| **Field** | **Value / evidence** |
| --- | --- |
| Resource ID / asset tag | [TO BE COMPLETED FROM SITE INVENTORY] |
| Resource type / canonical category | [TO BE COMPLETED FROM SITE INVENTORY] |
| Department / location | [TO BE COMPLETED FROM SITE INVENTORY] |
| Make / model / year (if applicable) | [TO BE COMPLETED FROM SITE INVENTORY] |
| Operational status / condition | [TO BE COMPLETED FROM SITE INVENTORY] |
| Maintenance hold / open ticket | [TO BE COMPLETED FROM SITE INVENTORY] |
| Available capacity / operational hours | [TO BE COMPLETED FROM SITE INVENTORY] |
| Network / power requirements | [TO BE COMPLETED FROM SITE INVENTORY] |
| Asset owner / custodian | [TO BE COMPLETED FROM SITE INVENTORY] |
| Evidence reference / last verification date | [TO BE COMPLETED FROM SITE INVENTORY] |

# 9. ICT Connectivity and Device Survey

## 9.1 Network / connectivity

| **Connectivity item** | **Evidence to collect** | **Baseline** |
| --- | --- | --- |
| Primary WAN / internet provider | Provider, circuit type, service reference, contract/SLA and contact. | [TO BE SURVEYED] |
| Secondary / redundant link | Whether available, path diversity and failover behavior. | [TO BE SURVEYED] |
| Measured throughput | Upload/download at agreed locations and times; test method/tool and timestamp. | [MEASURE — DO NOT ESTIMATE] |
| Latency / jitter / packet loss | Measured to approved central HMS test endpoint, by location/time. | [MEASURE — DO NOT ESTIMATE] |
| LAN / Wi-Fi coverage | VLANs, subnets, switch/AP coverage, dead zones and guest/clinical/administrative separation. | [TO BE SURVEYED] |
| Firewall / egress policy | Required outbound provider endpoints, ports, TLS inspection and change authority. | [TO BE SURVEYED] |
| Power continuity | UPS coverage, generator support, network closet and workstation protection. | [TO BE SURVEYED] |
| Outage history | Frequency/duration of network interruptions and current escalation/downtime process. | [SITE DATA REQUIRED] |
| Central hosting reachability | Approved DNS/TLS route, VPN/private network where used, proxy restrictions and certificate chain. | [TO BE VERIFIED IN TEST ENVIRONMENT] |

## 9.2 Device inventory

| **Device family** | **Required survey fields** |
| --- | --- |
| Desktop / workstation | Reception, triage, ER, doctors, nursing stations, lab, radiology, pharmacy, IPD, OT, finance, HR and IT. OS/browser/age/condition/peripheral compatibility. |
| Display / patient queue screen | Location, resolution, visibility, privacy position and network connection; show no sensitive patient information. |
| Printer | Location/type, driver compatibility, paper/label use, network/power and fallback. The system remains paperless by default; printers may be needed for approved operational or downtime artifacts. |
| Barcode / specimen scanner | Location, barcode standards, connection type and compatibility with specimen/medicine/asset labels. |
| Label printer | Specimen, prescription/medicine/sterile pack/asset labels as applicable; size, format, network and test readiness. |
| Tablet / mobile device | Ward rounds, bedside use, Wi-Fi coverage, device management, screen lock and approved use cases. |
| UPS / power and network equipment | Switches, routers, APs, UPS, generator linkage and maintenance responsibility. |
| Existing kiosk / self-service equipment | Inventory only if present. Physical kiosks are not in the initial HMS build scope; they are not a pilot dependency unless formally approved as a scope change. |
| Biometric / identity devices | Inventory only if a formally approved requirement exists; record device/data boundary and legal approval. Do not assume biometric capture is part of initial release. |
| Other specialty devices | Lab analyzers, imaging modality workstations, PACS workstations, pharmacy scales, OT equipment interfaces etc.; record system interface availability. |

**WEB-FIRST / NO OFFLINE CLINICAL WRITES  **The initial system is a responsive web application. Physical kiosks are excluded from the initial build. If central connectivity is lost, users follow the hospital-approved downtime procedure; the browser must not claim a clinical or financial write was saved when it was not.

# 10. Existing Systems and Data Inventory

Inventory systems and records; do not assume that every existing record will be migrated. Any legacy data migration requires separate approval for source, legal basis, mapping, cleansing, reconciliation, retention and patient identity resolution (Architecture §18).

| **Data domain / source** | **Information to inventory** |
| --- | --- |
| Patient registration / identity register | Patient demographics, CNIC/B-Form handling, provisional identity, duplicates, guardians and identity verification source. |
| OPD / clinical records | Encounter logs, folder/medical record indexes, consultation notes, diagnoses, vitals, prescriptions, referrals and amendments. |
| ER records | Triage registers, temporary/unidentified patient records, emergency interventions, Code Blue/event logs and reconciliation. |
| Laboratory system/registers | Test catalogue, orders, specimens, result values/units/ranges, verification, critical alerts, turnaround timestamps and reports. |
| Radiology / PACS / RIS | Procedure catalogue, appointment/worklists, study identifiers, PACS references, radiologist reports and amendments; images remain in PACS. |
| IPD / bed / discharge records | Admissions, ward/bed movements, transfers, nursing records, discharge summaries and bed cleaning/turnover evidence. |
| OT / surgery records | Surgical requests, waiting lists, urgency/readiness, session dates, surgeons, theatres, anesthesia, equipment, PACU and outcome history. |
| Pharmacy / stores / CSSD | Medicine/formulary master, suppliers, locations, stock batches, expiry, issues/dispenses, adjustments, sterilization loads and pack logs. |
| HR / staff / roster | Staff master, active deployments, departments, credentials/qualifications, rosters, leave, attendance and transfers. |
| Finance / billing | Fee catalogues, versions, invoices, charge lines, cash/payment receipts, refunds, payer claims and daily reconciliation. |
| Works / IT / complaints | Asset registry, maintenance tickets/worklogs, IT support tickets, complaints, correction requests and escalation records. |
| Reporting / audit | Existing statistics, metric definitions, reporting extracts, access logs, retention policy and evidence source. |

## 10.1 Source system/data factsheet

| **Field** | **Site evidence / source** |
| --- | --- |
| System/register name and purpose | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| System owner / custodian | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Vendor / product / version (if digital) | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Manual register/form type (if paper) | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Data domain and date range | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Approximate record count / volume (aggregate) | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Identifiers / numbering conventions | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Export format / API / report capability | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Data quality / duplicate / missingness findings | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Backup / recovery arrangement | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Retention / legal basis / access authority | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |
| Migration relevance (none / evaluate / approved) | [TO BE COMPLETED — AGGREGATE / NON-IDENTIFYING DETAILS] |

## 10.2 Data handling and migration restrictions

Do not copy patient-level data into this site baseline. Record only aggregate counts, field catalogues, system owner and format information unless a separately approved secure data assessment requires more.

Never place actual CNIC/B-Form, patient names, phone numbers, addresses, diagnosis, prescriptions, clinical notes, identifiable screenshots, credentials or production logs in this document or any AI prompt.

Patient key is `patientId` UUID; CNIC or B-Form is a separate identity attribute. Do not design a site import around CNIC as the technical primary key.

Normal registration requires CNIC or B-Form, but emergency treatment can start with a temporary emergency identity; later reconciliation must preserve orders, results, timestamps and audit.

Any legacy migration plan must define patient identity matching, duplicate review, source-of-truth, data cleansing, reconciliation totals, retention, legal basis and sign-off before a migration rehearsal.

# 11. Current-State Workflow Mapping

This section records what actually happens at the selected site today. Architecture descriptions and prior project decisions define the intended HMS workflow, but do not prove the current process at a specific hospital. Interview and observe users, capture exceptions, collect approved aggregate evidence, and have each department owner validate the map.

| **Workflow / ID** | **People to observe** | **Current-state facts to capture** | **Approved HMS target / decision** |
| --- | --- | --- | --- |
| WF-01 Normal registration / assisted registration | Reception, registration, patient/guardian | Where patient starts; identity documents; duplicate search; forms/folder; token; older persons/children or users needing help; corrections and escalation. | HMS target: patientId UUID; normal registration requires CNIC/B-Form; receptionist-assisted registration supported. |
| WF-02 Emergency / unidentified patient | ER reception, triage nurse, clinician | Arrival, triage, first treatment, temporary registration, parallel receptionist workflow, stabilization and identity reconciliation. | HMS target: care must not wait for registration/verification; receptionist can register during treatment or after stabilization. |
| WF-03 OPD department and doctor choice | Reception, patient, clinic coordinator, doctor | Department selection, specialty display, doctor list, duty schedule, current queue, booking limits and manual preferences. | HMS target: show doctor type/specialty; balance eligible workload; preserve patient preference; at capacity offer next duty or another doctor. |
| WF-04 Emergency interruption of OPD | ER clinician, shared doctor, OPD nurse/reception | How shared doctors/resources are interrupted; waiting patients informed; rescheduling/restart decisions. | HMS target: configurable 15–20 minute reassessment interval; not a maximum delay or automatic OPD resumption. |
| WF-05 Consultation and clinical decision | Doctor, nurse, records staff | Note creation, diagnosis, orders, referral, admission decision, discharge and corrections. | HMS target: clinician authorizes clinical decisions; OPD-to-IPD links original encounter; records amended, never silently overwritten. |
| WF-06 Laboratory access/order | Doctor, collection staff, lab technician | Order sources, self-request cases, specimen collection, labels, rejection/recollection, worklist and report release. | HMS target: clinician order by default; direct-access only for explicitly approved tests with a valid approval reference. |
| WF-07 Radiology / X-ray access | Doctor, receptionist, radiology staff, radiologist | Walk-in X-ray practices, appointment practice for modalities, safety/preparation, study IDs, PACS and report delivery. | HMS target: clinician order by default; direct-access only for approved procedure; X-ray worklist vs scheduled modality as configured. |
| WF-08 IPD admission / bed allocation | Doctor, admission desk, bed manager, ward nurse | Admission order, bed class, bed availability source, bed turnover, overflow, transfer and cleaning checks. | HMS target: clinician decides admission; atomic bed assignment; maintenance/cleaning/occupancy constraints; original OPD/ER encounter retained. |
| WF-09 OT scheduling / waiting list | Surgeon, scheduler, anesthesia, OT nurse, PACU | Request, urgency, waiting list, date allocation, resource checks, cancellations, changes and approvals. | HMS target: transparent clinical priority/waiting rules; all surgeon/theatre/anesthesia/equipment/PACU/bed constraints; cancelled slot reoffered to next eligible patient. |
| WF-10 Pharmacy / medicine supply | Prescriber, pharmacist, storekeeper, ward staff | Prescription arrival, queue, batch/expiry control, dispense, returns, sub-pharmacy stock and receipts. | HMS target: signed medicine order; pharmacist validation; stock ledger and dispense transaction; queue separate from dispense state. |
| WF-11 Fees, billing and cash | Billing officer, cashier, finance supervisor, patient | Current fee source, free/exempt services, counter flow, receipts, refund/adjustment, daily reconciliation and payer handling. | HMS target: versioned fees and prospective changes; old invoices immutable; maker-checker for adjustments/refunds. |
| WF-12 Complaints / patient record correction | Patient support, medical records, billing, clinicians | Complaint intake, routing, correction request and resolution ownership. | HMS target: support routes only; identity, clinical, diagnostic and financial correction is performed by the owning authority. |
| WF-13 Maintenance / fault reporting | Nurse, reporter, Works dispatcher, technician, verifier | How faults are reported; asset identification; division; response; worklogs; inspection and return to service. | HMS target: any authorized staff can report; ticket routes by division; safety-critical resource held; verified repair before release. |
| WF-14 HR / staff schedule | HR officer, department head, staff, management | Staff source, deployment/transfer, leave, attendance, OPD/OT duties, roster creation and approvals. | HMS target: one global identity and dated deployment; schedules configurable/versioned; human approval gate and fairness transparency. |
| WF-15 IT support / module outage | IT Support, local staff, central IT | Login/device/network/printer/HMS helpdesk; outage communication; local workaround and recovery. | HMS target: module-specific static maintenance page; unaffected modules continue where dependencies allow; system-wide page for central failure. |
| WF-16 Cross-hospital patient history | Registration and treating clinicians | How records are requested/shared, identity matching, referral and who can amend source records. | HMS target: same patientId across hospitals; separate hospital-specific encounters; authorized clinician reads relevant history; another site cannot rewrite source encounter. |
| WF-17 Management monitoring / reporting | Hospital management, monitors, DC, provincial offices | Existing reports, KPI definitions, refresh frequency, access to patient data and approval rights. | HMS target: DC/monitors aggregate/read-only; no patient-identifiable clinical data or operational actions. |
| WF-18 Downtime / connectivity loss | ER, ward, IT, records, finance | What happens when power/network/system is unavailable; emergency handling; manual records; reconciliation after recovery. | HMS target: no false saved status; approved downtime procedure; clinical writes require live server in initial release; later reconciliation retains original event and entry timestamps. |

## 11.1 Current-state observation record

| **Observation field** | **Record** |
| --- | --- |
| Workflow ID / department | [TO BE CAPTURED] |
| Observation date / shift | [TO BE CAPTURED] |
| Start event / trigger | [TO BE CAPTURED] |
| Actors and role hand-offs | [TO BE CAPTURED] |
| Forms / registers / applications used | [TO BE CAPTURED] |
| Queue / wait / service timestamps | [TO BE CAPTURED] |
| Decision and approval points | [TO BE CAPTURED] |
| Exception / escalation paths | [TO BE CAPTURED] |
| Pain points / duplicate entry / lost information | [TO BE CAPTURED] |
| Aggregate counts / measured durations | [TO BE CAPTURED] |
| Department owner validation | [TO BE CAPTURED] |
| Evidence reference / interviewer | [TO BE CAPTURED] |

# 12. Operational Volume and Performance Baseline

Capture a representative observation period approved by the pilot sponsor and QA/performance lead. The exact period and numeric targets are not specified in the source documents; do not invent them. Use counts, timestamps and aggregate measures, not patient identifiers.

| **Metric family** | **Baseline measures to collect** |
| --- | --- |
| Patient registration | Registrations/day by shift; assisted registrations; duplicate/identity exceptions; incomplete registration; peak-hour concurrency. |
| Emergency | Arrivals by acuity/time; temporary identity cases; stabilization-to-registration lag; emergency/OPD interruptions; reassessment and wait. |
| OPD | Appointments and walk-ins per department/doctor/session; queue volume; median/p95 waits; cancellations/no-shows; doctor capacity and consultation duration. |
| Laboratory | Orders/test count by test group; specimens/day; rejection/recollection; order-to-collection; collection-to-result; verification and critical-result acknowledgement. |
| Radiology | Orders by modality; daily studies; walk-in vs appointment; machine downtime; order-to-study; report turnaround; PACS/RIS dependency. |
| IPD / beds | Admissions, discharges, transfers; bed count/class; occupancy; bed cleaning/turnover time; bed shortage/overflow; blocked/maintenance beds. |
| OT | Surgical requests; waiting-list volumes/age; completed/cancelled cases; session utilization; delays due to surgeon/theatre/anesthesia/equipment/PACU/bed. |
| Pharmacy / stores | Prescriptions/dispenses; stockout events; expiry/wastage; returns/adjustments; sub-pharmacy transfer volumes; CSSD loads and failed cycles. |
| Finance | Bills, receipts, fee categories, free/exempt cases, payment channels, refunds/adjustments, cashier shifts, reconciliation variances and payer cases. |
| HR / support | Staff deployed by group/shift; vacancies; leave/absence; maintenance tickets by division/priority; IT tickets; complaints and response/resolution. |
| System/IT | Concurrent users; available workstations; bandwidth/latency/packet loss; outage frequency/duration; device failure; printing and identity provider dependency. |

## 12.1 Measurement record

| **Field** | **Value / method** |
| --- | --- |
| Observation period start/end | [TO BE RECORDED] |
| Data source and owner | [TO BE RECORDED] |
| Metric definition / numerator / denominator | [TO BE RECORDED] |
| Daily/shift aggregation | [TO BE RECORDED] |
| Median / p95 method where relevant | [TO BE RECORDED] |
| Missing data / bias / known limitations | [TO BE RECORDED] |
| Reviewer / approval | [TO BE RECORDED] |
| Evidence reference | [TO BE RECORDED] |

# 13. Integrations and External Dependencies

| **Integration family** | **Current site evidence** | **HMS design boundary** | **Owner / status** |
| --- | --- | --- | --- |
| Identity verification | Current CNIC/B-Form capture/search/verification path; official provider counterpart, endpoint/specification/credentials/test access. | Architecture target is replaceable adapter; official verification enabled only after authorized partner specs, credentials and approvals. SIMULATED is not official. | [SITE / PROVIDER CONTACT TBD] |
| Sehat Card Plus / payer | Current eligibility/preauth/claim/settlement process; local liaison and case references. | Payer adapter/outbox and reconciliation; official contract pack/credentials/conformance required. Clinical care/discharge not blocked by provider outage. | [SITE / PROVIDER CONTACT TBD] |
| SMS / OTP / push | Current SMS provider, sender ID, recipient validation, templates and delivery reports. | Approved minimum-necessary message; no sensitive clinical content in ordinary SMS. | [SITE / PROVIDER CONTACT TBD] |
| PACS / DICOM / RIS | Vendor/system, modality inventory, study UID, report, network route, standards/profile and support. | PACS remains image store; HMS tracks references/status/reports. Actual profile confirmed with vendor/site. | [SITE / PROVIDER CONTACT TBD] |
| LIS / laboratory instruments | Existing LIS, instrument interfaces, lab catalogue, units, result format, verification and support. | HMS order/worklist/results contracts; external LIS integration only after agreed data mapping and official interface specs. | [SITE / PROVIDER CONTACT TBD] |
| Attendance / HR systems | Current attendance system/devices, employee identifiers, exports, legal/HR ownership. | Only approved integration scope; attendance device protocol/privacy needs separate approval. | [SITE / PROVIDER CONTACT TBD] |
| Other government systems | Any approved district/provincial referral, finance, records or reporting exchange. | No direct integration is assumed without an approved contract, legal/data-sharing authority and testing. | [SITE / PROVIDER CONTACT TBD] |

# 14. Policy, Privacy and Clinical Governance Dependencies

| **Policy domain** | **Decision / policy evidence required** | **Responsible authority** |
| --- | --- | --- |
| Identity and patient access | CNIC/B-Form normalization, child/guardian evidence, provisional identity, correction/merge, access history and disclosure. | Identity/legal/data authority; medical records lead. |
| Emergency/triage | Triage criteria, acuity escalation, Code Blue, temporary identity and OPD interruption/reassessment. | Qualified ER / Clinical Safety authority. |
| OPD / scheduling | Doctor eligibility, specialties, duty templates, capacity, workload calculation, waiting estimates, override, no-show and patient preference. | Hospital clinical/OPD leadership; Director/MS for delegated schedules. |
| Diagnostics | Lab test catalogue, specimen, units/reference ranges, critical thresholds, direct-access allowlist; radiology procedures, modality, preparation, MRI/contrast and direct access. | Lab Director / Radiology Lead / Clinical Safety. |
| IPD / bed | Bed classes, ICU/NICU/isolation suitability, admission/transfer, overflow, discharge and cleaning. | Clinical governance / Bed Management / Nursing. |
| OT / surgery | Urgency bands, readiness, duration estimates, theatre hours, surgeon/anesthesia/equipment/PACU/post-op bed constraints. | Surgery / Anaesthesia / OT Governance. |
| Pharmacy / CSSD | Formulary, controlled medicines, units, batch/expiry, sterilization/load parameters and failed-load quarantine. | Pharmacy & Therapeutics / CSSD / Infection Control. |
| Finance | Provincial fee policy, local delegation, exemptions, cashier variance, payment methods, maker-checker and refund limits. | Provincial Finance Authority / Hospital Finance / Audit. |
| Privacy / retention | Clinical, identity, audit, financial and medico-legal retention; guardian access; disclosure; data migration legal basis. | Government data controller / Legal / Records authority. |
| Downtime / safety | Emergency downtime records, power/network outage, reconciliation and escalation procedure. | Hospital Director/MS / Clinical Safety / IT. |

**NO POLICY BY ADMINISTRATIVE GUESS  **The Hospital Admin may configure only approved local settings. Clinical thresholds and direct-access lists, provincial fee policy, legal access and retention rules must come from the competent owner.

# 15. Configuration and Data Mapping to HMS

| **Domain** | **Canonical model anchors** | **Pilot baseline output** |
| --- | --- | --- |
| Hospital registry | Hospital.hospitalId / slug / official name / tier / district / status / authorized owner. | Unique official registry record; selected site only. |
| Departments/services | DepartmentTemplate + HospitalDepartment; 41-service registry; serviceHours; capabilityConfig. | Service status and evidence from Appendix B. |
| Workforce | GlobalUser + StaffDeployment + StaffSpecialtyQualification. | No duplicate accounts; dated assignments and verified credentials. |
| Doctors / schedules | DoctorSchedule, DoctorCapacity, OPDAppointment, queue policy. | Duty schedule, session capacity, consultation duration and approver. |
| Queues / emergency | Queue, QueueCounter, QueueTicket, QueueInterruptionPolicy. | Queue hours, service-date boundary, no-show policy, approved emergency reassessment setting. |
| Diagnostics | LaboratoryTest / LaboratoryOrder / Specimen; ImagingProcedureCatalog / ImagingResource / ImagingAvailability. | Actual catalogues, modalities, direct-access approval references and worklist/appointment mode. |
| IPD / OT | Ward, Bed, BedAssignment, OtTheatre, OtSession, ResourceReservation, PACU/RecoverySlot. | Actual resources, capacity, availability, cleaning and maintenance holds. |
| Pharmacy / stores / CSSD | Medicine/Formulary, PharmacyLocation, PharmacyStockBatch, StockLedger, Supplier, StoreIndent, SterilizationLoad, SterilePack. | Actual locations, formularies, batches, stores and CSSD capability. |
| Finance | FeeSchedule / FeeScheduleVersion / FeeLine / BillingLedger / Invoice / CashierShift / PayerClaim. | Province rate assignment plus formally delegated local exceptions. |
| IT / Works / health | Asset, MaintenanceTicket, ITSupportTicket, ModuleHealthStatus. | Asset divisions, support contacts, module maintenance message and current holds. |
| Onboarding/go-live | HospitalConfigurationVersion and HospitalGoLiveCheck. | Versioned site configuration and stage evidence; activation only after gate. |

## 15.1 Configuration version controls

The completed baseline is a controlled reference version. Changes to departments, staff, capacity, schedule, fees, service capability, queue rules or resources are submitted through the approved configuration lifecycle.

Capture actor, hospital scope, before/after, reason, source authority, approver, effective time, impact and audit reference for configuration changes.

A site service that is not actually provided remains disabled; deactivation prevents new bookings but must not erase historical encounters, reports, tickets, appointments or financial records.

If a required site setting has no approved typed field or versioned schema, raise a coordinated database/API change; do not add an undocumented JSON key or module-private setting.

# 16. Pilot Test and User Acceptance Readiness

This section turns the E8 plan into a site-specific test participation baseline. Exact users, sessions and dates must be agreed after selection. Every enabled service is tested from the actual user role and facility point of view.

| **Pilot UAT role** | **Minimum site-specific test journey** |
| --- | --- |
| Patient / guardian | Secure login, own record/released report, appointment, queue/token, receipt and complaint; guardian only with active approved relationship. |
| Reception / registration | Normal, duplicate-review, assisted registration, older adult/child assistance, emergency parallel/after registration and cross-hospital patient lookup. |
| ER nurse / clinician | Triage, escalation, Code Blue where configured, temporary identity, treatment before registration and OPD interruption/reassessment. |
| OPD doctor / clinic staff | Doctor/specialty/duty/capacity visibility, patient choice, appointment, encounter, clinical record and referral/order. |
| Laboratory collector / technician / verifier | Order, collection, barcode, specimen receipt/rejection, processing, result, verification, release and critical result. |
| Radiology technologist / radiologist | Order/direct-access rule, modality availability, preparation/safety, study reference, report signing and release. |
| Ward nurse / bed manager / admission officer | OPD-to-IPD, bed assignment, transfer, occupancy, maintenance hold, cleaning and discharge. |
| Surgeon / OT coordinator / anaesthesia / PACU | Surgical request, waiting list, priority, resource bundle, date change/cancellation and reoffer. |
| Pharmacist / stores / CSSD | Prescription validation, batch/expiry, stock movement, return/adjustment, transfer and sterilization load/release/quarantine. |
| Billing / cashier / finance supervisor | Fee schedule, effective date, bill, committed payment/receipt, refund/adjustment and reconciliation. |
| HR / roster / Works / IT | Staff deployment/transfer, roster review/approval, maintenance tickets, fault hold/verification, IT tickets and module health. |
| Hospital Admin / Director-MS | Hospital-local settings and users, approval workflows and readiness review; no automatic chart access. |
| Hospital Monitor / DC / Provincial Monitor | Aggregate dashboards and workflow status only; read-only and no identifiable patient detail or actions. |

## 16.1 Test case and evidence references

| **Reference** | **How to use at pilot site** |
| --- | --- |
| E2E-01..E2E-15 / WF-01..WF-18 | Use the 15 E8 end-to-end test scenarios and the 18 E9 current-state workflow sheets; prioritize the tests relevant to enabled site services and approved site policy. |
| AUTH-T01..AUTH-T16 | Role, patient privacy, tenant isolation, privileged access, monitor/DC and administrator boundaries. |
| CFG-T01..CFG-T15 | Hospital registry, capability activation, schedules, direct-access, fee authority, audit and go-live gate. |
| INF-T01..INF-T18 | Web/node loss, scale, database failover, geographic DR, restore, Redis, TLS/secrets, tenant guard, outage and load. |
| T-ORG-001..T-ORG-008 | Hospital registry, services, configuration, roles, testing, training and activation requirements. |
| TST-TBD-01 / 16 | Pilot site and owners; actual hospital capability/staff/room/equipment/hours baseline. |
| E8 UAT-<SITE>-nn | Site-specific role acceptance. Replace SITE only after official hospital slug/identifier is approved. |

**UAT ACCEPTANCE  **A site role cannot pass on a walkthrough alone. Record actual user role, scope, workflow, test data version, expected/actual outcome, defect, evidence, reviewer and sign-off. Passing UAT at the pilot does not approve another hospital.

# 17. Site Risks, Gaps and Decisions

| **ID** | **Risk / gap** | **Impact** | **Owner** | **Status / next action** |
| --- | --- | --- | --- | --- |
| SITE-R01 | Pilot facility not selected. | E9 baseline cannot be completed or owners assigned. | Programme Sponsor / Programme Board | Open — blocking E9 sign-off. |
| SITE-R02 | Clinical/product/IT owner names not confirmed. | No accountable site decision or survey owner. | Programme Sponsor / Hospital Director-MS | Open — blocking Phase 0 exit. |
| SITE-R03 | Actual department/service capability not verified. | Risk of enabling unavailable service or making patient selection misleading. | Department Heads / Hospital Admin | Open — survey required. |
| SITE-R04 | No staff/qualification/deployment inventory. | Doctor availability, workflow role or service coverage may be unsafe/unusable. | HR / Clinical Leads | Open — survey required. |
| SITE-R05 | Physical resources and maintenance state unknown. | Beds, theatres, PACU, machines or CSSD resources may be wrongly configured. | Bed Manager / OT / Biomedical / Works | Open — survey required. |
| SITE-R06 | Network/connectivity and device readiness unknown. | Site may not reliably access central hosted application. | Hospital IT / Network authority | Open — test required. |
| SITE-R07 | Legacy data source, legal basis and quality unknown. | Unsafe or unlawful migration; identity duplicates; unreliable historic linkage. | Data Owner / Legal / Records authority | Open — decision required. |
| SITE-R08 | Clinical protocols / direct-access values remain TBD. | Incorrect triage, diagnostic or scheduling expectation. | Clinical Safety / Lab / Radiology / OT | Open — clinical approval required. |
| SITE-R09 | Fee/finance local delegation unknown. | Unauthorized or incorrect charges/refunds. | Provincial Finance / Hospital Finance | Open — approval required. |
| SITE-R10 | UAT representatives and training/support resources unknown. | System may be technically available but not operationally adopted. | Hospital Director-MS / Product Owner | Open — name participants. |
| SITE-R11 | Provider contracts/certification not available. | Official identity/payer/PACS/LIS integration cannot be claimed. | Integration Lead / Government providers | Use SIMULATED until approval. |
| SITE-R12 | Site volumes and performance baseline unmeasured. | No credible sizing/performance target. | Product Owner / QA / DevOps | Measure before acceptance. |

## 17.1 Change and decision log

| **Field** | **Entry** |
| --- | --- |
| Decision / issue ID | [TO BE COMPLETED] |
| Description / affected module/service | [TO BE COMPLETED] |
| Proposed change / options | [TO BE COMPLETED] |
| Source evidence / policy reference | [TO BE COMPLETED] |
| Decision owner / approver | [TO BE COMPLETED] |
| Decision / rationale | [TO BE COMPLETED] |
| Effective date / version | [TO BE COMPLETED] |
| Impact to staff/patient/workflow/tests | [TO BE COMPLETED] |
| Audit/change reference | [TO BE COMPLETED] |

# 18. Survey Method and Evidence Standards

| **Step** | **Method / control** |
| --- | --- |
| Pre-survey preparation | Confirm candidate sponsor, hospital visit authorization, named owners, survey team, approved scope and confidentiality/data-handling rules. |
| Kickoff | Explain E9 deliverable, one-tertiary-pilot objective, no assumed selection, no unauthorized patient data collection and how decisions are recorded. |
| Department interviews | Interview department head and frontline users; map work as actually performed, including night/weekend/emergency exceptions. |
| Walkthrough/observation | Observe reception, ER, OPD, lab, radiology, IPD, OT, pharmacy, stores, finance, HR, Works and IT where enabled. Capture hand-offs, queues, screens, forms and resource locations. |
| Systems/data inventory | Review only authorized system metadata, data dictionaries, aggregate counts and sample-free exports. Do not copy identifiable records into this document. |
| Network/device survey | Hospital IT performs measurements using approved tools/endpoints and records date, location, method and result. |
| Capability validation | Compare each of the 41 service templates against actual staff, qualifications, rooms, equipment, hours, catalogue and authority. |
| Department confirmation | Department champion reviews and signs workflow/service/resource entries for correctness. |
| Consolidation and decision | Product owner reconciles workflow findings; clinical/finance/legal owners decide policy gaps; programme sponsor signs candidate/site baseline. |
| Version and storage | Store the completed site baseline and evidence references in the approved project repository/records store with controlled access and version number. |

## 18.1 Evidence record

| **Evidence field** | **Record** |
| --- | --- |
| Evidence ID | [TO BE RECORDED] |
| Survey item / workflow / service | [TO BE RECORDED] |
| Source or document type | [TO BE RECORDED] |
| Collected by / department contact | [TO BE RECORDED] |
| Date/time and location | [TO BE RECORDED] |
| Verification status | [TO BE RECORDED] |
| Confidentiality class / storage location | [TO BE RECORDED] |
| Finding / decision reference | [TO BE RECORDED] |
| Reviewer / sign-off | [TO BE RECORDED] |

**EVIDENCE QUALITY  **Every site fact must be attributable to a source, person or measurement. A blank field is “not yet surveyed”, not “not available”. A “not provided” service requires department/management confirmation. A policy exception requires competent authority approval.

# 19. E9 Completion and Approval Gate

| **Acceptance gate** | **Required evidence** | **Status** |
| --- | --- | --- |
| Site selected | One tertiary pilot officially chosen from a recorded candidate decision. | [PENDING] |
| Owners named | Sponsor, clinical lead, product owner and IT lead; department champions and data/finance/HR/Works contacts named. | [PENDING] |
| Official profile verified | Hospital code/name/tier/district/authorized owner/slug request supported by source evidence. | [PENDING] |
| Service capability matrix complete | 41 rows classified with owner/evidence; only actual authorized service enabled. | [PENDING] |
| Staff/resource/device inventory complete | Staff deployments/qualifications, wards/beds/OT/PACU/diagnostics/pharmacy/stores/CSSD/assets/devices mapped. | [PENDING] |
| Current workflows mapped | Enabled clinical/admin workflows observed, exceptions and current-state metrics evidenced. | [PENDING] |
| Data and connectivity mapped | Data sources/quality/legal decisions and measured network/device baseline complete. | [PENDING] |
| Policy gaps assigned | Clinical/finance/legal/provider/SLA decisions named with owners and due gates. | [PENDING] |
| E8 site test/UAT plan prepared | Roles, workflows, evidence, test window and defect closure requirements agreed. | [PENDING] |
| E9 reviewed and signed | Hospital Director/MS, clinical lead, product owner, IT owner, pilot sponsor and programme owner accept baseline. | [PENDING] |

**NO AUTOMATIC ACTIVATION  **E9 completion is not hospital activation. A hospital enters operational status only after configuration, technical testing, end-user testing, defect closure, training, Director/MS sign-off and authorized provincial approval under SRS ORG-007 and Architecture §18.

## 19.1 Approval record

| **Approval role / field** | **Name / signature / date** |
| --- | --- |
| Pilot site / official facility name | [TO BE COMPLETED] |
| Pilot sponsor | [NAME / SIGN / DATE] |
| Hospital Director / MS | [NAME / SIGN / DATE] |
| Clinical Lead / Clinical Safety owner | [NAME / SIGN / DATE] |
| Product Owner | [NAME / SIGN / DATE] |
| Hospital IT Lead | [NAME / SIGN / DATE] |
| Data / Medical Records Owner | [NAME / SIGN / DATE] |
| QA / UAT Lead | [NAME / SIGN / DATE] |
| Programme Owner / authorized approver | [NAME / SIGN / DATE] |

# Appendix A. Candidate Selection Worksheet

Use one copy of this form for each candidate. The candidate names below originate from Architecture v1.5 examples; selection requires formal evidence and approval.

## Lady Reading Hospital (LRH)

| **Field** | **Candidate evidence / decision** |
| --- | --- |
| Official facility / district / code | [TO BE VERIFIED] |
| Sponsor and Director/MS commitment | [TO BE DOCUMENTED] |
| Clinical / Product / IT owners | [NAMES TO BE DOCUMENTED] |
| Service breadth / enabled capabilities | [SITE SURVEY REQUIRED] |
| Workforce / department champions | [SITE SURVEY REQUIRED] |
| Data owner / data access authority | [SITE SURVEY REQUIRED] |
| Connectivity / devices / infrastructure | [SITE SURVEY REQUIRED] |
| Training / UAT / hypercare capacity | [SITE SURVEY REQUIRED] |
| Risks / mitigations / decision dependencies | [TO BE DOCUMENTED] |
| Candidate decision / rationale / date | [NOT YET APPROVED] |

## Khyber Teaching Hospital (KTH)

| **Field** | **Candidate evidence / decision** |
| --- | --- |
| Official facility / district / code | [TO BE VERIFIED] |
| Sponsor and Director/MS commitment | [TO BE DOCUMENTED] |
| Clinical / Product / IT owners | [NAMES TO BE DOCUMENTED] |
| Service breadth / enabled capabilities | [SITE SURVEY REQUIRED] |
| Workforce / department champions | [SITE SURVEY REQUIRED] |
| Data owner / data access authority | [SITE SURVEY REQUIRED] |
| Connectivity / devices / infrastructure | [SITE SURVEY REQUIRED] |
| Training / UAT / hypercare capacity | [SITE SURVEY REQUIRED] |
| Risks / mitigations / decision dependencies | [TO BE DOCUMENTED] |
| Candidate decision / rationale / date | [NOT YET APPROVED] |

## Mardan Medical Complex (MMC)

| **Field** | **Candidate evidence / decision** |
| --- | --- |
| Official facility / district / code | [TO BE VERIFIED] |
| Sponsor and Director/MS commitment | [TO BE DOCUMENTED] |
| Clinical / Product / IT owners | [NAMES TO BE DOCUMENTED] |
| Service breadth / enabled capabilities | [SITE SURVEY REQUIRED] |
| Workforce / department champions | [SITE SURVEY REQUIRED] |
| Data owner / data access authority | [SITE SURVEY REQUIRED] |
| Connectivity / devices / infrastructure | [SITE SURVEY REQUIRED] |
| Training / UAT / hypercare capacity | [SITE SURVEY REQUIRED] |
| Risks / mitigations / decision dependencies | [TO BE DOCUMENTED] |
| Candidate decision / rationale / date | [NOT YET APPROVED] |

## Other approved tertiary hospital

| **Field** | **Candidate evidence / decision** |
| --- | --- |
| Official facility / district / code | [TO BE VERIFIED] |
| Sponsor and Director/MS commitment | [TO BE DOCUMENTED] |
| Clinical / Product / IT owners | [NAMES TO BE DOCUMENTED] |
| Service breadth / enabled capabilities | [SITE SURVEY REQUIRED] |
| Workforce / department champions | [SITE SURVEY REQUIRED] |
| Data owner / data access authority | [SITE SURVEY REQUIRED] |
| Connectivity / devices / infrastructure | [SITE SURVEY REQUIRED] |
| Training / UAT / hypercare capacity | [SITE SURVEY REQUIRED] |
| Risks / mitigations / decision dependencies | [TO BE DOCUMENTED] |
| Candidate decision / rationale / date | [NOT YET APPROVED] |

## A.1 Comparative decision record

| **Criterion** | **LRH** | **KTH** | **MMC** |
| --- | --- | --- | --- |
| Executive sponsor readiness | [TBD] | [TBD] | [TBD] |
| Clinical/product/IT owners | [TBD] | [TBD] | [TBD] |
| Service capability coverage | [TBD] | [TBD] | [TBD] |
| Data/governance readiness | [TBD] | [TBD] | [TBD] |
| Connectivity/device readiness | [TBD] | [TBD] | [TBD] |
| UAT/training/hypercare readiness | [TBD] | [TBD] | [TBD] |
| Critical risks and remediation | [TBD] | [TBD] | [TBD] |
| Decision / approval | [PENDING] | [PENDING] | [PENDING] |

# Appendix B. Complete 41-Service Survey Register

Copy/extend this register when completing the site baseline. Status must be one of TO_SURVEY, ENABLED, NOT_PROVIDED, PLANNED, SUSPENDED or NOT_APPLICABLE_WITH_APPROVAL. Each ENABLED status requires department owner and evidence.

| **#** | **Group** | **Service** | **Status** | **Owner / evidence** |
| --- | --- | --- | --- | --- |
| 1 | Medical and allied | Cardiology | [STATUS] | [OWNER / EVIDENCE] |
| 2 | Medical and allied | Pulmonology | [STATUS] | [OWNER / EVIDENCE] |
| 3 | Medical and allied | Gastroenterology / Hepatology | [STATUS] | [OWNER / EVIDENCE] |
| 4 | Medical and allied | Nephrology | [STATUS] | [OWNER / EVIDENCE] |
| 5 | Medical and allied | Neurology | [STATUS] | [OWNER / EVIDENCE] |
| 6 | Medical and allied | Paediatrics / Neonatology | [STATUS] | [OWNER / EVIDENCE] |
| 7 | Medical and allied | General Medicine | [STATUS] | [OWNER / EVIDENCE] |
| 8 | Medical and allied | Endocrinology / Diabetology | [STATUS] | [OWNER / EVIDENCE] |
| 9 | Medical and allied | Dermatology | [STATUS] | [OWNER / EVIDENCE] |
| 10 | Medical and allied | Psychiatry | [STATUS] | [OWNER / EVIDENCE] |
| 11 | Medical and allied | Medical Oncology | [STATUS] | [OWNER / EVIDENCE] |
| 12 | Surgical and allied | General Surgery | [STATUS] | [OWNER / EVIDENCE] |
| 13 | Surgical and allied | Orthopaedics | [STATUS] | [OWNER / EVIDENCE] |
| 14 | Surgical and allied | Obstetrics / Gynaecology | [STATUS] | [OWNER / EVIDENCE] |
| 15 | Surgical and allied | Neurosurgery | [STATUS] | [OWNER / EVIDENCE] |
| 16 | Surgical and allied | Urology | [STATUS] | [OWNER / EVIDENCE] |
| 17 | Surgical and allied | ENT | [STATUS] | [OWNER / EVIDENCE] |
| 18 | Surgical and allied | Ophthalmology | [STATUS] | [OWNER / EVIDENCE] |
| 19 | Surgical and allied | Anaesthesia & Critical Care | [STATUS] | [OWNER / EVIDENCE] |
| 20 | Surgical and allied | Cardiac Surgery | [STATUS] | [OWNER / EVIDENCE] |
| 21 | Surgical and allied | Plastic & Reconstructive Surgery | [STATUS] | [OWNER / EVIDENCE] |
| 22 | Surgical and allied | Paediatric Surgery | [STATUS] | [OWNER / EVIDENCE] |
| 23 | Surgical and allied | Dental & Maxillofacial | [STATUS] | [OWNER / EVIDENCE] |
| 24 | Diagnostic and therapeutic support | Pathology & Laboratory Medicine | [STATUS] | [OWNER / EVIDENCE] |
| 25 | Diagnostic and therapeutic support | Radiology & Imaging | [STATUS] | [OWNER / EVIDENCE] |
| 26 | Diagnostic and therapeutic support | Blood Bank & Transfusion | [STATUS] | [OWNER / EVIDENCE] |
| 27 | Diagnostic and therapeutic support | Dialysis Unit | [STATUS] | [OWNER / EVIDENCE] |
| 28 | Diagnostic and therapeutic support | Endoscopy Suite | [STATUS] | [OWNER / EVIDENCE] |
| 29 | Diagnostic and therapeutic support | Physiotherapy & Rehabilitation | [STATUS] | [OWNER / EVIDENCE] |
| 30 | Diagnostic and therapeutic support | Central Sterile Services Department (CSSD) | [STATUS] | [OWNER / EVIDENCE] |
| 31 | Non-clinical support | Stores & Supply Chain | [STATUS] | [OWNER / EVIDENCE] |
| 32 | Non-clinical support | Dietary & Clinical Nutrition | [STATUS] | [OWNER / EVIDENCE] |
| 33 | Non-clinical support | Quality Assurance & Infection Control | [STATUS] | [OWNER / EVIDENCE] |
| 34 | Non-clinical support | Mortuary | [STATUS] | [OWNER / EVIDENCE] |
| 35 | Non-clinical support | Ambulance & Patient Transport | [STATUS] | [OWNER / EVIDENCE] |
| 36 | Non-clinical support | Laundry & Housekeeping | [STATUS] | [OWNER / EVIDENCE] |
| 37 | Non-clinical support | Security & Access Control | [STATUS] | [OWNER / EVIDENCE] |
| 38 | Non-clinical support | EPI / Immunisation | [STATUS] | [OWNER / EVIDENCE] |
| 39 | Non-clinical support | Medical Records & Medico-Legal | [STATUS] | [OWNER / EVIDENCE] |
| 40 | Non-clinical support | HIMS / IT Support | [STATUS] | [OWNER / EVIDENCE] |
| 41 | Non-clinical support | Finance & Accounts | [STATUS] | [OWNER / EVIDENCE] |

# Appendix C. Current Workflow Capture Sheet

## WF-01 — Registration and assisted registration

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-02 — Emergency / unidentified patient

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-03 — OPD choice and doctor capacity

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-04 — Emergency interruption of OPD

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-05 — Consultation and clinical decision

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-06 — Laboratory ordering and access

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-07 — Radiology / X-ray access

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-08 — IPD admission and bed allocation

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-09 — OT scheduling and waiting list

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-10 — Pharmacy / medication dispensing

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-11 — Billing / cashier / fees

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-12 — Complaints / corrections

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-13 — Maintenance / fault reporting

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-14 — HR / doctor schedules / roster

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-15 — IT support / module outage

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-16 — Cross-hospital history

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-17 — Monitoring / reporting / privacy

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

## WF-18 — Connectivity outage / downtime

| **Capture field** | **Site-specific notes / evidence** |
| --- | --- |
| Current process steps / hand-offs | [TO BE CAPTURED] |
| Actors / roles / departments | [TO BE CAPTURED] |
| Forms / registers / applications | [TO BE CAPTURED] |
| Start and end states / timestamps | [TO BE CAPTURED] |
| Exception / emergency / after-hours path | [TO BE CAPTURED] |
| Queue/wait/volume evidence | [TO BE CAPTURED] |
| Current data source / owner | [TO BE CAPTURED] |
| Approved target workflow / difference | [TO BE CAPTURED] |
| Department owner confirmation / date | [TO BE CAPTURED] |

# Appendix D. Resource and Device Inventory Templates

## D.1 Physical resource inventory

| **Field** | **Entry** |
| --- | --- |
| Resource ID / asset tag | [TO BE COMPLETED] |
| Resource type / template | [TO BE COMPLETED] |
| Department / ward / room | [TO BE COMPLETED] |
| Class / capacity / unit | [TO BE COMPLETED] |
| Operational status / condition | [TO BE COMPLETED] |
| Operational schedule / availability | [TO BE COMPLETED] |
| Maintenance hold / ticket | [TO BE COMPLETED] |
| Staff / qualification dependency | [TO BE COMPLETED] |
| Network / power dependency | [TO BE COMPLETED] |
| Owner / custodian / evidence | [TO BE COMPLETED] |

## D.2 Device / workstation inventory

| **Field** | **Entry** |
| --- | --- |
| Device ID / asset tag | [TO BE COMPLETED] |
| Device class / use case | [TO BE COMPLETED] |
| Location / department / user role | [TO BE COMPLETED] |
| Make / model / OS / browser / version | [TO BE COMPLETED] |
| Condition / age / support status | [TO BE COMPLETED] |
| Connectivity (LAN/Wi-Fi/VLAN) / power/UPS | [TO BE COMPLETED] |
| Peripherals / drivers / barcode/label format | [TO BE COMPLETED] |
| Device management / patch policy | [TO BE COMPLETED] |
| Replacement / remediation need | [TO BE COMPLETED] |
| Test result / owner / evidence | [TO BE COMPLETED] |

# Appendix E. Data Source Inventory Template

| **Field** | **Entry** |
| --- | --- |
| Data source ID / name | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Domain / source owner | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Digital / paper / vendor | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Date range / aggregate record count | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Identifier / numbering scheme | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Field catalogue / format / export | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Data quality / duplicate / missingness | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Retention / legal basis / access approval | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Integration / migration relevance | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |
| Data handling restrictions / reviewer | [TO BE COMPLETED — NON-IDENTIFYING DETAILS] |

**DATA PRIVACY  **Do not attach patient-level extracts, real CNIC/B-Form, clinical records or identifiable screenshots. Reference the authorized secure source and report aggregate statistics only.

# Appendix F. Connectivity Test Sheet

| **Field** | **Measurement / result** |
| --- | --- |
| Test ID / location / department | [TO BE MEASURED / RECORDED] |
| Date / time / tester | [TO BE MEASURED / RECORDED] |
| Network path / provider / circuit | [TO BE MEASURED / RECORDED] |
| Test endpoint (approved non-production) | [TO BE MEASURED / RECORDED] |
| Download / upload result and method | [TO BE MEASURED / RECORDED] |
| Latency / jitter / packet loss | [TO BE MEASURED / RECORDED] |
| Wi-Fi signal / coverage / roaming | [TO BE MEASURED / RECORDED] |
| Failover / backup link test | [TO BE MEASURED / RECORDED] |
| Power / UPS / outage behavior | [TO BE MEASURED / RECORDED] |
| Result / issue / remediation / evidence | [TO BE MEASURED / RECORDED] |

# Appendix G. Named Owner and UAT Role Register

| **Role / user group** | **Named participant / department / date** |
| --- | --- |
| Pilot Sponsor | [NAME / CONTACT / APPROVAL] |
| Clinical Lead / Clinical Safety | [NAME / DEPARTMENT / APPROVAL] |
| Product Owner | [NAME / CONTACT / APPROVAL] |
| Hospital IT Lead | [NAME / CONTACT / APPROVAL] |
| Registration / Reception representative | [NAME / SHIFT / APPROVAL] |
| ER nurse / clinician representative | [NAME / ROLE / APPROVAL] |
| OPD doctor / clinic coordinator | [NAME / DEPARTMENT / APPROVAL] |
| Lab collection / technician / verifier | [NAMES / ROLES / APPROVAL] |
| Radiology technologist / radiologist | [NAMES / ROLES / APPROVAL] |
| IPD nurse / bed manager / admission officer | [NAMES / ROLES / APPROVAL] |
| Surgeon / OT coordinator / anesthesia / PACU | [NAMES / ROLES / APPROVAL] |
| Pharmacist / stores / CSSD | [NAMES / ROLES / APPROVAL] |
| Billing / cashier / finance supervisor | [NAMES / ROLES / APPROVAL] |
| HR / Works / IT Support | [NAMES / ROLES / APPROVAL] |
| Patient / guardian UAT coordinator | [NAME / CONSENT / SAFEGUARDING PLAN] |
| Hospital Monitor / management viewer | [NAME / READ-ONLY SCOPE / APPROVAL] |

# Appendix H. E9 Open Decision Register

| **ID** | **Decision / evidence required** | **Owner** | **Gate** |
| --- | --- | --- | --- |
| E9-TBD-01 | Select one tertiary pilot hospital from approved candidate set; record rationale. | Programme Sponsor / Programme Board | Before E9 sign-off. |
| E9-TBD-02 | Name Pilot Sponsor, Clinical Lead, Product Owner and Hospital IT Lead. | Programme Sponsor / Hospital Director-MS | Before Phase 0 exit. |
| E9-TBD-03 | Confirm official name, facility code, tier, district, authorized owner and registry facts. | Hospital Administration / Health Department | Before registry creation. |
| E9-TBD-04 | Complete 41-service capability status and department champions. | Hospital Director-MS / Department Heads | Before configuration baseline approval. |
| E9-TBD-05 | Inventory staffing, specialties, qualifications, deployments, schedules and shift coverage. | HR / Clinical Leads | Before doctor/service configuration. |
| E9-TBD-06 | Inventory wards, beds, theatres, PACU, diagnostics, pharmacies, stores, CSSD and assets. | Hospital Operations / Works / Biomedical | Before resource configuration. |
| E9-TBD-07 | Measure WAN/LAN/Wi-Fi connectivity, latency, bandwidth, packet loss and redundancy. | Hospital IT / Network Authority | Before technical site test. |
| E9-TBD-08 | Inventory workstation/browser/printer/barcode/label/mobile/power requirements. | Hospital IT / Department Leads | Before device readiness sign-off. |
| E9-TBD-09 | Inventory data sources, quality, aggregate volumes, retention and legal/migration basis. | Medical Records / Data Owner / Legal | Before data import or migration. |
| E9-TBD-10 | Capture current workflows and exceptions by enabled department. | Product Owner / Department Champions | Before detailed site configuration/UAT. |
| E9-TBD-11 | Capture operational volumes and representative performance observation period. | Product Owner / QA / Hospital IT | Before workload and performance baseline. |
| E9-TBD-12 | Confirm clinical protocols, direct-access approvals and emergency/OPD reassessment settings. | Clinical Safety / Specialty Leads | Before clinical simulation/UAT. |
| E9-TBD-13 | Confirm fees, exemptions, local delegation and payment/cashier workflows. | Provincial Finance / Hospital Finance | Before finance UAT. |
| E9-TBD-14 | Confirm integration counterpart contacts and actual site systems. | Integration Lead / Providers / Hospital IT | Before provider conformance. |
| E9-TBD-15 | Name UAT participants; training and hypercare availability. | Hospital Director-MS / Product Owner | Before UAT / go-live. |
| E9-TBD-16 | Approve downtime, incident escalation and support ownership. | Hospital Director-MS / Clinical / IT | Before pilot readiness gate. |

# Appendix I. Source References

| **Source** | **Sections / decisions used** |
| --- | --- |
| Architecture v1.5 | §1 context/scope and tertiary examples; §4 patient/clinical workflows; §5 workforce; §6 Works/maintenance; §13 finance; §14 integrations; §15 privacy/reporting; §18 hospital onboarding/testing/go-live; §19 phased delivery and gates; Appendix E E9; Appendix F 41-service registry. |
| SRS v0.1 | ORG-001..ORG-008; IAM-004..IAM-012; PAT-001..PAT-018; ENC/ER/OPD/QUE/LAB/RAD/IPD/OT/PHR/HR/MNT/IT/FIN/CMP/REP/INT/AUD/BR/NFR groups as applicable; §11 acceptance/verification; TBD register. |
| Master Module Specifications v0.1 | M02 hospital registry/onboarding; M03 patient identity; M04/M05 clinical and emergency; M06 OPD; M07 queue; M08/M09 diagnostics; M10 IPD; M11 OT; M12 pharmacy/stores/CSSD; M13 HR; M14 Works; M15 IT; M16 finance; M17 complaints; M18 integrations; M19 reporting; UC-01..UC-15; §28 hospital activation. |
| Configuration Catalogue v0.1 | §§2-3 scope and authority; §4 configuration register; §5 hospital readiness baseline; §6 41 service capability registry; §15 onboarding/go-live; §16 CFG-T01..CFG-T15. |
| Testing & Traceability Plan v0.1 | 252 SRS mappings; §9 E2E; §§10-16 authorization, API, database, clinical simulation, configuration, infrastructure, performance and UAT; TST-TBD-01/16; §19 G0-G6. |
| Infrastructure & Deployment Design v0.1 | Central hosting, connectivity boundary, hospital network loss, web-first/no offline clinical writes, operational responsibilities and INF-T18. |
| Approved project decisions | Emergency-first treatment, receptionist assistance, patientId/cross-hospital encounters, OPD choice and workload balancing, 15–20 minute reassessment, OPD-to-IPD, diagnostic authorization, OT governance, maintenance reporting, privacy, expansion and synthetic data. |

KP-HMS-SITE-001  |  v0.1  |  11 November 2026  |  Page