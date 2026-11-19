<!-- Text conversion of KP_HealthConnect_Patient_Dashboard_V1.0_V1.1_Documentation.docx (PDM-ARCH-001, 15 Nov 2026). BINDING for routes and high-level flows; the V1.2 decision log wins for rules and formats (D-62). The architecture image in Appendix A was not extractable as text. -->
**KP HEALTHCONNECT**

# Patient Dashboard Module

Architecture, API & Data-Flow Documentation

**CONTROLLED DOCUMENT • V1.0 BASELINE + V1.1 REVIEW**

A source-faithful technical reference prepared from the team-approved Patient Dashboard architecture image. The approved image and its stated behaviors are preserved without redesign.

| **DOCUMENT CONTROL**   | **VALUE**                                                                                                         |
|------------------------|-------------------------------------------------------------------------------------------------------------------|
| Document ID            | PDM-ARCH-001 (documentation reference only)                                                                       |
| Module                 | Patient Dashboard                                                                                                 |
| Project                | KP HealthConnect                                                                                                  |
| Baseline               | V1.0 — architecture shown in supplied approved diagram                                                            |
| Documentation revision | V1.1 — transcription, explanation, traceability and issue marking                                                 |
| Prepared on            | 15 November 2026                                                                                                  |
| Audience               | Architecture lead, technical lead, backend/frontend developers, QA, security reviewers                            |
| Approval status        | Architecture diagram: approved as reported by the requester; this documentation/review: pending team confirmation |

| **CHANGE POLICY** No route, database table, business rule, component, or flow in the supplied picture is changed. Issues highlight unclear or absent specification details only; they are not confirmed software defects. |
|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|

**SOURCE OF TRUTH**

The exact original image is reproduced in Appendix A. Where prose and image could be interpreted differently, the image governs until the team explicitly approves a correction.

# Document Control & Version History

| **Version** | **Designation**                | **Content / decision**                                                                                                             | **Status**                                        |
|-------------|--------------------------------|------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------|
| V1.0        | Approved architecture baseline | The supplied patient dashboard diagram: UI modules, API methods/routes, backend checks, PostgreSQL entities and operational notes. | Source baseline; no edits                         |
| V1.0-ISS    | Issue register against V1.0    | Numbered clarification items visible through a documentation review. No item is asserted to be a confirmed defect.                 | Open for team triage                              |
| V1.1        | Documentation revision         | Readable specification, endpoint index, flow walkthroughs, rule matrix, evidence-to-issue traceability and review checklist.       | Prepared for review; no implemented fixes claimed |

## Status and reading guidance

“Approved” refers only to the architecture picture, based on the requester’s report. V1.1 denotes improved documentation of the same baseline, not an approved update to the software or diagram.

Issue labels use the form V1.0-ISS-01. “Open / clarification” means a reviewer should confirm the missing detail. “Not depicted” means the image does not settle the question; the documentation deliberately does not infer a design decision.

## Scope boundaries

- Included: seven frontend areas, all 16 displayed API operations, NestJS/Node.js controller and patient-services flow, five error branches, eight PostgreSQL tables, rate limiting, cancellation, ownership, list behavior and audit notes.

- Not added: API gateway placement, Swagger/OpenAPI schemas, microservice boundaries, event messaging, deployment topology, identity provider implementation or new fields not visible in the image.

- Centralized authentication is known as a project-level requirement from the team context, but its integration details are not shown in this specific approved diagram and are marked for review rather than invented.

# 1. Architecture Overview (V1.0)

The diagram presents a three-column logical view: a Next.js / React Native patient frontend, a NestJS / Node.js backend with patient controllers and services, and a PostgreSQL database.

| **Layer** | **As shown in the diagram** | **Primary responsibility**                                                                                                            |
|-----------|-----------------------------|---------------------------------------------------------------------------------------------------------------------------------------|
| Frontend  | Next.js / React Native      | Patient-facing dashboard, profile, appointments, medical records, prescriptions, notifications and session controls.                  |
| Backend   | NestJS / Node.js            | Patient controllers; throttle, JWT guard, input checking, ownership checking, business rules, patient services and response handling. |
| Data      | PostgreSQL                  | Patient, doctor, appointment, medical record, prescription, notification, refresh-token and audit-log data.                           |

## Request processing order

1\. A patient action reaches the matching patient controller.

2\. Rate-limit gate: on failure, return HTTP 429 and Retry-After.

3\. JWT validity gate: on failure, return HTTP 401 and redirect the user to login.

4\. Input validity gate: check UUID, request body and query; on failure, return HTTP 400 with field errors.

5\. Resource ownership gate: use the requested id together with patient_id obtained from JWT; on failure, return HTTP 404 without revealing resource existence.

6\. Business-rule gate: for applicable booking or cancellation operations, a failure returns HTTP 409.

7\. Patient services perform pagination/filtering/sorting and applicable audit logging; the illustrated successful return is HTTP 200/201 with data + meta.

| **INTERPRETATION GUARDRAIL** The drawing is a logical module view. It does not, by itself, establish whether these parts run as one service or multiple deployable microservices. |
|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|

# 2. Frontend Modules & Full API Index

The following routes are transcribed from the image. A route’s “/” is expanded under the prefix displayed for its frontend module. This endpoint list does not add DTO fields or response contracts.

## 2.1 Dashboard home

| **ID** | **Method** | **Path**                       | **Diagram behavior**                        |
|--------|------------|--------------------------------|---------------------------------------------|
| API-01 | GET        | /api/patient/dashboard/summary | Dashboard statistics, next visit and alerts |

## 2.2 Profile

| **ID** | **Method** | **Path**             | **Diagram behavior**                     |
|--------|------------|----------------------|------------------------------------------|
| API-02 | GET        | /api/patient/profile | View patient details                     |
| API-03 | PATCH      | /api/patient/profile | Update phone/address; CNIC locked; 5/min |

## 2.3 Appointments

| **ID** | **Method** | **Path**                             | **Diagram behavior**             |
|--------|------------|--------------------------------------|----------------------------------|
| API-04 | GET        | /api/patient/appointments            | List with page, filter and sort  |
| API-05 | GET        | /api/patient/appointments/:id        | View own appointment only        |
| API-06 | POST       | /api/patient/appointments            | Book a slot; 10/min              |
| API-07 | PATCH      | /api/patient/appointments/:id/cancel | Apply cancellation rules; 10/min |

## 2.4 Medical records

| **ID** | **Method** | **Path**                 | **Diagram behavior**            |
|--------|------------|--------------------------|---------------------------------|
| API-08 | GET        | /api/patient/records     | List with page, filter and sort |
| API-09 | GET        | /api/patient/records/:id | View own medical record only    |

## 2.5 Prescriptions

| **ID** | **Method** | **Path**                       | **Diagram behavior**            |
|--------|------------|--------------------------------|---------------------------------|
| API-10 | GET        | /api/patient/prescriptions     | List with page, filter and sort |
| API-11 | GET        | /api/patient/prescriptions/:id | View own prescription only      |

## 2.6 Notifications

| **ID** | **Method** | **Path**                            | **Diagram behavior**            |
|--------|------------|-------------------------------------|---------------------------------|
| API-12 | GET        | /api/patient/notifications          | List with page, filter and sort |
| API-13 | PATCH      | /api/patient/notifications/:id/read | Mark one as read; 30/min        |
| API-14 | PATCH      | /api/patient/notifications/read-all | Mark all as read; 30/min        |

## 2.7 Session

| **ID** | **Method** | **Path**                  | **Diagram behavior**         |
|--------|------------|---------------------------|------------------------------|
| API-15 | POST       | /api/patient/auth/refresh | Get new access token; 10/min |
| API-16 | POST       | /api/patient/auth/logout  | Revoke refresh token         |

**Total extracted operations:** 16 across 7 frontend groups. All patient-related routes use the /api/patient prefix shown in the diagram.

# 3. Filters, Pagination & Response Metadata

These rules apply to list endpoints where the diagram explicitly says page / filter / sort. Input checks are handled before the service layer.

| **Dimension**          | **V1.0 documented rule**                                         |
|------------------------|------------------------------------------------------------------|
| Pagination             | page defaults to 1; limit defaults to 10; maximum limit is 50.   |
| Sort syntax            | sort=field:asc\|desc, with whitelisted fields only.              |
| Appointments filters   | status, doctor_id, from, to.                                     |
| Medical-record filters | type, doctor_id, from, to.                                       |
| Prescription filters   | doctor_id, from, to.                                             |
| Notification filters   | is_read, from, to.                                               |
| List response metadata | data + meta; meta includes page, limit, total and pages.         |
| Ownership scoping      | List results are restricted by patient_id obtained from the JWT. |

The exact allowed sort-field names, data types of each filter, and serialized response schemas are not supplied in the image; they are tracked in the V1.0 issue register.

# 4. Authentication, Authorization & Rate Limits

## 4.1 Authentication and ownership

- JWT guard validates the token and loads patient context. The diagram’s PATIENTS row says patient id is the patient_id used in the JWT.

- The ownership rule uses patient_id from the JWT, never a patient identifier supplied by the client.

- For resource lookup, the displayed predicate is equivalent to WHERE id = :id AND patient_id = jwt.sub; if not found or not owned, return the same HTTP 404.

- Lists for appointments, records, prescriptions and alerts/notifications use the same patient_id scoping principle.

- Medical-record files are accessed using short-lived signed URLs. The image does not specify link expiry or the signing service.

## 4.2 Throttling (as pictured)

| **Route / category**                       | **Limit**              | **Response on excess** |
|--------------------------------------------|------------------------|------------------------|
| Global default                             | 100 requests/minute/IP | 429 + Retry-After      |
| PATCH /api/patient/profile                 | 5/minute               | 429 + Retry-After      |
| POST /api/patient/appointments             | 10/minute              | 429 + Retry-After      |
| PATCH /api/patient/appointments/:id/cancel | 10/minute              | 429 + Retry-After      |
| PATCH /api/patient/notifications/\*        | 30/minute              | 429 + Retry-After      |
| POST /api/patient/auth/refresh             | 10/minute              | 429 + Retry-After      |

The flow labels throttling “per patient / IP,” while the global note says “per IP.” The precise key and precedence of these limits are not detailed in the source image (V1.0-ISS-05).

# 5. Appointment Cancellation Rules

The approved diagram explicitly states the following cancellation behavior. This section restates it without adding exceptions or a new time policy.

1\. The patient must own the appointment.

2\. Appointment status must be booked, otherwise return HTTP 409 Conflict.

3\. Cancellation is allowed up to 24 hours before scheduled_at.

4\. Past appointments or visits that have already started cannot be cancelled.

5\. When cancellation succeeds, set status = cancelled and record cancelled_at and reason.

6\. Keep the appointment row, free the time slot and write an audit log.

7\. A repeated cancellation returns HTTP 409 with no further change.

## 5.1 Documented cancellation decision trace

| **Decision point** | **Condition**                                     | **Behavior shown**                                        |
|--------------------|---------------------------------------------------|-----------------------------------------------------------|
| Owner?             | Appointment does not belong to JWT patient        | 404; no existence disclosure                              |
| Status?            | Status is not booked                              | 409; do not cancel                                        |
| Time rule?         | Past/started or outside the stated 24-hour cutoff | 409; do not cancel                                        |
| Accepted           | Ownership, status and time gates pass             | Mark cancelled; record timestamp/reason; free slot; audit |
| Repeat             | Already cancelled                                 | 409; no further change                                    |

For team review: the exact interpretation at the 24-hour boundary, clock/time-zone basis and cancellation request-body format are not shown in the source (V1.0-ISS-07).

# 6. PostgreSQL Data Reference (V1.0)

These are the eight tables and fields printed in the approved image; the tables are a conceptual inventory, not an invented CREATE TABLE script or migration specification.

| **Table**       | **Displayed fields / source description**                                                        | **Displayed index / storage note**                                             |
|-----------------|--------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------|
| PATIENTS        | From registration module. id = patient_id used in the JWT.                                       | No other fields/indexes displayed.                                             |
| DOCTORS         | id, full_name, specialty                                                                         | No index displayed.                                                            |
| APPOINTMENTS    | id, patient_id, doctor_id, scheduled_at, status, reason, cancel_reason, cancelled_at, created_at | Index: (patient_id, scheduled_at); unique doctor + slot.                       |
| MEDICAL_RECORDS | id, patient_id, doctor_id, type, file_url, record_date                                           | Index: (patient_id, record_date); file_url served via short-lived signed link. |
| PRESCRIPTIONS   | id, patient_id, doctor_id, medicines, issued_at                                                  | medicines stored as JSONB; index: (patient_id, issued_at).                     |
| NOTIFICATIONS   | id, patient_id, title, body, is_read, created_at                                                 | Index: (patient_id, is_read, created_at).                                      |
| REFRESH_TOKENS  | id, patient_id, token_hash, expires_at, revoked                                                  | Hash only; index: patient_id.                                                  |
| AUDIT_LOGS      | id, patient_id, action, resource_id, ip, created_at                                              | Records booking, cancellation and profile edits.                               |

## 6.1 Relationships and access constraints visible from the image

- APPOINTMENTS, MEDICAL_RECORDS, PRESCRIPTIONS, NOTIFICATIONS, REFRESH_TOKENS and AUDIT_LOGS each include patient_id; several also include doctor_id.

- The lookup and listing examples scope patient-accessible resources by JWT patient_id, rather than trusting client-provided identifiers.

- The picture does not show a formal ERD with relationship cardinalities, foreign-key actions, data types or migrations. None are asserted by this document.

# 7. Error and Success Behavior

| **Gate**         | **Fail condition**             | **Diagram status / behavior**                  |
|------------------|--------------------------------|------------------------------------------------|
| Rate limit       | Allowed request count exceeded | 429 Too Many Requests; Retry-After header      |
| JWT guard        | Token invalid                  | 401 Unauthorized; redirect to login            |
| Input validation | Invalid UUID, body or query    | 400 Bad Request; field-level errors listed     |
| Ownership        | Resource missing or not owned  | 404 Not Found; never expose existence          |
| Business rules   | Booking/cancellation conflict  | 409 Conflict; e.g., cancellation window passed |
| Service success  | All applicable checks pass     | 200 / 201; data + meta                         |

The figure provides the status-code categories and response concept. It does not provide exact JSON bodies for error responses, and it does not distinguish which success operations return 200 versus 201.

# 8. End-to-End Flow Walkthroughs

## 8.1 Load dashboard

Patient opens dashboard → GET /api/patient/dashboard/summary → throttle → JWT → input/authorization checks as applicable → patient services → PostgreSQL-backed summary → HTTP 200 with data + meta. The dashboard shows stats, next visit and alerts.

## 8.2 Update profile

Patient edits phone/address → PATCH /api/patient/profile → 5/min limit → JWT → input validation → correct patient context → profile update → AUDIT_LOGS entry. CNIC is locked in the UI/module description.

## 8.3 Book an appointment

Patient selects a slot → POST /api/patient/appointments → 10/min → JWT → validation → booking business rules → APPOINTMENTS created if accepted → audit booking. The database panel calls out unique doctor + slot.

## 8.4 Cancel appointment

Patient requests PATCH /api/patient/appointments/:id/cancel → 10/min → JWT → valid id/body → ownership → status/time rules → update appointment, free slot and log. Conflict is HTTP 409; missing/not-owned appointment is HTTP 404.

## 8.5 Read a medical record

GET /api/patient/records or /:id → JWT and ownership-scoped access → MEDICAL_RECORDS → file_url made available as a short-lived signed link, per the diagram.

## 8.6 Read prescriptions

GET /api/patient/prescriptions or /:id → patient-scoped query → PRESCRIPTIONS; medicines are stored as JSONB.

## 8.7 Notifications

GET /api/patient/notifications returns patient-scoped list; PATCH /:id/read marks one as read and PATCH /read-all marks all as read. Notification PATCH routes are shown at 30/min.

## 8.8 Refresh and logout

POST /api/patient/auth/refresh issues a new access token (10/min). POST /api/patient/auth/logout revokes a refresh token. Only token_hash is stored per the REFRESH_TOKENS note.

# 9. V1.0 Issue Register — Review Items

| **ISSUE CLASSIFICATION** These are V1.0 documentation/specification gaps or interface ambiguities revealed by the picture. They are NOT verified bugs, and they do NOT authorize technical changes. All statuses remain Open / needs team clarification until explicitly decided. |
|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|

### V1.0-ISS-01 \| Auth boundary \[OPEN\]

**Evidence in V1.0:** JWT guard and /auth routes shown; project’s centralized auth integration is not drawn.

**V1.1 documentation action:** Confirm responsibility and integration contract; do not relocate routes from the approved diagram.

Suggested review role: Architecture / Auth • Disposition: open clarification • Implementation change: none

### V1.0-ISS-02 \| API DTOs \[OPEN\]

**Evidence in V1.0:** Routes and operations shown but request-body/response-field schemas are absent.

**V1.1 documentation action:** Record exact DTO examples and required/optional fields in API specification.

Suggested review role: Backend / API • Disposition: open clarification • Implementation change: none

### V1.0-ISS-03 \| Error envelopes \[OPEN\]

**Evidence in V1.0:** HTTP codes and data + meta are shown; precise error JSON schema is not.

**V1.1 documentation action:** Confirm status-specific response shape, error code and trace correlation fields if used.

Suggested review role: Backend / QA • Disposition: open clarification • Implementation change: none

### V1.0-ISS-04 \| Scope of ownership gate \[OPEN\]

**Evidence in V1.0:** “Ownership check every route” and id + patient_id are shown; operation-by-operation applicability is not described.

**V1.1 documentation action:** Clarify how ownership is enforced for list, create, summary and session operations.

Suggested review role: Backend / Security • Disposition: open clarification • Implementation change: none

### V1.0-ISS-05 \| Throttle details \[OPEN\]

**Evidence in V1.0:** Global IP limit; backend says per patient/IP; route limits listed, but key/precedence not defined.

**V1.1 documentation action:** Confirm limiter identifiers, grouping and overlapping-limit behavior.

Suggested review role: Backend / Security • Disposition: open clarification • Implementation change: none

### V1.0-ISS-06 \| Booking concurrency \[OPEN\]

**Evidence in V1.0:** Unique doctor+slot is depicted, but transaction/conflict behavior on competing bookings is not detailed.

**V1.1 documentation action:** Confirm atomic booking behavior and exact conflict response contract.

Suggested review role: Backend / DB • Disposition: open clarification • Implementation change: none

### V1.0-ISS-07 \| Cancellation cutoff \[OPEN\]

**Evidence in V1.0:** 24-hour boundary, started visit and reason field are described without time-base or exact DTO.

**V1.1 documentation action:** Confirm equality at cutoff, timezone/time source and cancellation request fields.

Suggested review role: Backend / Product • Disposition: open clarification • Implementation change: none

### V1.0-ISS-08 \| Signed-link contract \[OPEN\]

**Evidence in V1.0:** MEDICAL_RECORDS has file_url and short-lived signed links, without generation/TTL details.

**V1.1 documentation action:** Confirm link issuer, lifetime and renewal/download behavior.

Suggested review role: Backend / Security • Disposition: open clarification • Implementation change: none

### V1.0-ISS-09 \| Session lifecycle \[OPEN\]

**Evidence in V1.0:** Refresh and logout routes plus hashed tokens shown, without token-rotation/reuse handling details.

**V1.1 documentation action:** Confirm refresh validation, expiry, revocation and response contract.

Suggested review role: Auth / Security • Disposition: open clarification • Implementation change: none

### V1.0-ISS-10 \| Query whitelist \[OPEN\]

**Evidence in V1.0:** Filters and sort syntax shown; allowed sort fields and exact filter types not listed.

**V1.1 documentation action:** Supply whitelist and input formats for each list endpoint.

Suggested review role: Backend / QA • Disposition: open clarification • Implementation change: none

### V1.0-ISS-11 \| Notification bulk semantics \[OPEN\]

**Evidence in V1.0:** PATCH /read-all shown without transactional/idempotent result details.

**V1.1 documentation action:** Confirm success body, repeat-call behavior and failure handling.

Suggested review role: Backend / QA • Disposition: open clarification • Implementation change: none

### V1.0-ISS-12 \| Audit coverage \[OPEN\]

**Evidence in V1.0:** Audit logs cover booking/cancel/profile; other event coverage not described.

**V1.1 documentation action:** Confirm the audit event catalog and required actor/context fields.

Suggested review role: Architecture / Security • Disposition: open clarification • Implementation change: none

# 10. V1.1 Documentation Revision Summary

V1.1 does not replace, edit or reinterpret the approved architecture. It organizes the same information into a controlled technical handoff, marks items that must be decided separately, and leaves all unverified issue dispositions open.

| **Change ID** | **V1.1 documentation addition**                              | **V1.0 source preservation**                           |
|---------------|--------------------------------------------------------------|--------------------------------------------------------|
| DOC-01        | Controlled version history and status notes                  | Diagram remains the baseline.                          |
| DOC-02        | Complete 16-operation API inventory and module mapping       | No new route or verb added.                            |
| DOC-03        | Backend decision path and HTTP error matrix                  | Original five fail gates + 200/201 success retained.   |
| DOC-04        | Database table and index inventory                           | Only eight displayed tables and shown attributes used. |
| DOC-05        | Cancellation, rate-limit, pagination and ownership summaries | No additional business rule asserted.                  |
| DOC-06        | V1.0 issue register and V1.1 reviewer handoff                | Open issues not represented as implemented fixes.      |
| DOC-07        | Reproduced original architecture image                       | Source image unmodified.                               |

## 10.1 What changes from V1.0 to V1.1?

Documentation clarity and review traceability only. There is no approved API/schema/behavior change recorded in this document, and no issue has been marked “Resolved.”

## 10.2 How issue closure should be recorded

For each V1.0-ISS item, the responsible reviewer should record the decision, evidence (for example an API contract or approved implementation reference), date and approval. If a decision truly changes an approved behavior, it requires a separate architecture change request and new approval; a documentation revision alone cannot make that change.

# 11. Team Handoff & Verification Checklist

The following review checklist is derived from the approved image and is suitable for development/QA comparison. It is not a statement that the system has already passed tests.

| **Review item**          | **Verification focus**                                                                                                         | **Result**   |
|--------------------------|--------------------------------------------------------------------------------------------------------------------------------|--------------|
| API completeness         | Verify the 16 listed operations are represented in the implementation/API specification, including the exact method and route. | Not verified |
| JWT and isolation        | Verify patient context is read from JWT and foreign patient resources remain indistinguishable from missing resources (404).   | Not verified |
| Validation               | Verify malformed UUIDs, bodies and query values produce 400 with field errors.                                                 | Not verified |
| Throttling               | Verify global and specified per-operation limits, 429 status and Retry-After.                                                  | Not verified |
| Appointment cancellation | Check owner, status, 24-hour cutoff, started/past visits, repeat cancellation, slot release and audit entry.                   | Not verified |
| Pagination               | Verify page=1, limit=10, max=50 and data + meta for list responses.                                                            | Not verified |
| Filtering / sorting      | Verify the listed filters work and sort is restricted to whitelisted fields.                                                   | Not verified |
| Medical files            | Verify own-record access and short-lived signed file links.                                                                    | Not verified |
| Session                  | Verify access-token refresh behavior and refresh-token revocation on logout; only token hashes stored.                         | Not verified |
| Audit                    | Verify booking, cancellation and profile edits generate AUDIT_LOGS records.                                                    | Not verified |
| Open issues              | Assign reviewers and record decisions for V1.0-ISS-01 through V1.0-ISS-12 before asserting completeness.                       | Not verified |

**APPENDIX A \| ORIGINAL APPROVED V1.0 DIAGRAM (UNMODIFIED)**

<img src="media/image1.jpeg" style="width:9.35in;height:7.39234in" />
