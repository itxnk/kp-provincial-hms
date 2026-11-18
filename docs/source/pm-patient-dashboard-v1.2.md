<!-- Text conversion of the PM's KP_HealthConnect_Patient_Dashboard_Implementation_Decision_Log_V1.2_EN.docx (PDM-ARCH-001-V1.2, 16 Nov 2026). BINDING for business rules, response formats and edge cases of the Patient Dashboard module (D-62). -->
**KP HealthConnect**

Patient Dashboard Module

**Implementation Decision Log — V1.2**

**STATUS: READY FOR DEVELOPMENT**

# Document Control

| **Document ID** | PDM-ARCH-001-V1.2                                        |
|-----------------|----------------------------------------------------------|
| **Module**      | Patient Dashboard                                        |
| **Based on**    | Approved Architecture V1.0 + Documentation V1.1          |
| **Purpose**     | Close all outstanding issues with clear, final decisions |
| **Audience**    | Backend, Frontend, and QA teams                          |
| **Status**      | Implementation Ready                                     |
| **Date**        | 16 November 2026                                         |

# Important Note for the Development Team

**This document contains the final decisions for the Patient Dashboard module.** No outstanding issues remain to be decided. Implement the module strictly according to this document. Any proposed change to a decision must first be approved by the Architecture / Tech Lead.

# 1. Standard API Response Format (Closes ISS-02 and ISS-03)

All API responses must follow the formats below.

## Success Response

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<thead>
<tr class="header">
<th>{<br />
"success": true,<br />
"message": "Optional success message",<br />
"data": {},<br />
"meta": {<br />
"page": 1,<br />
"limit": 10,<br />
"total": 100,<br />
"pages": 10<br />
}<br />
}</th>
</tr>
</thead>
<tbody>
</tbody>
</table>

## Error Response

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<thead>
<tr class="header">
<th>{<br />
"success": false,<br />
"message": "Human-readable error message",<br />
"errors": [<br />
{<br />
"field": "phone",<br />
"message": "Phone number is invalid"<br />
}<br />
],<br />
"statusCode": 400<br />
}</th>
</tr>
</thead>
<tbody>
</tbody>
</table>

- The meta object must be included only in list endpoints.

- Single-resource endpoints must not include the meta object.

# 2. Rate Limiting Rules (Closes ISS-05)

| **Type / Endpoint**            | **Limit**               | **Rate-Limit Key** |
|--------------------------------|-------------------------|--------------------|
| Global                         | 100 requests per minute | IP address         |
| PATCH /profile                 | 5 requests per minute   | Patient ID         |
| POST /appointments             | 10 requests per minute  | Patient ID         |
| PATCH /appointments/:id/cancel | 10 requests per minute  | Patient ID         |
| PATCH /notifications/\*        | 30 requests per minute  | Patient ID         |
| POST /auth/refresh             | 10 requests per minute  | Patient ID         |

**Enforcement order:** Check the IP-based limit first, followed by the Patient ID-based limit.

**When a limit is exceeded:** Return HTTP 429 Too Many Requests with a Retry-After header.

# 3. Appointment Booking Concurrency (Closes ISS-06)

- Add a database-level unique constraint on (doctor_id, scheduled_at).

- Appointment booking must be performed inside a database transaction.

- If two patients attempt to book the same slot, only one booking may succeed.

- The other request must receive HTTP 409 Conflict with the message: "This slot is no longer available".

# 4. Appointment Cancellation Rules (Closes ISS-07)

The following cancellation rules are final:

- The patient must own the appointment. If the appointment does not belong to the authenticated patient, return 404 Not Found.

- The appointment status must be booked. Otherwise, return 409 Conflict.

- Cancellation is allowed only when scheduled_at - current_time is greater than or equal to 24 hours.

- Use UTC as the timezone and the server time as the current time.

- Past appointments and appointments that have already started cannot be cancelled.

On successful cancellation:

- Set status = cancelled.

- Set cancelled_at = now().

- Save the cancellation reason.

- Make the appointment slot available again.

- Create an audit log entry.

Attempting to cancel an appointment that is already cancelled must return HTTP 409 Conflict.

## Cancellation Request Body

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<thead>
<tr class="header">
<th>{<br />
"reason": "Optional cancellation reason"<br />
}</th>
</tr>
</thead>
<tbody>
</tbody>
</table>

# 5. Signed URLs for Medical Records (Closes ISS-08)

- Medical record files must be served using short-lived signed URLs.

- The signed URL expiry time is 15 minutes.

- A URL must expire 15 minutes after it is generated.

- The frontend must request a fresh signed URL whenever the user needs to view or download a file.

# 6. Refresh Token and Session Rules (Closes ISS-09)

| **Action**                | **Required Behaviour**                                            |
|---------------------------|-------------------------------------------------------------------|
| **Refresh token**         | Issue a new access token and a new refresh token.                 |
| **Old refresh token**     | Revoke immediately when the new token is issued (token rotation). |
| **Reuse of an old token** | On detection, revoke all sessions and force the user to log out.  |
| **Logout**                | Revoke the current refresh token.                                 |
| **Storage**               | Store only the token_hash in the database.                        |

# 7. Pagination, Filter, and Sort Whitelist (Closes ISS-10)

## Common Pagination Rules

- Default page = 1.

- Default limit = 10.

- Maximum limit = 50.

| **Resource**    | **Allowed Filters**         | **Allowed Sort Fields**          |
|-----------------|-----------------------------|----------------------------------|
| Appointments    | status, doctor_id, from, to | scheduled_at, created_at, status |
| Medical Records | type, doctor_id, from, to   | record_date, created_at          |
| Prescriptions   | doctor_id, from, to         | issued_at                        |
| Notifications   | is_read, from, to           | created_at, is_read              |

**Sort format:** sort=field:asc or sort=field:desc

# 8. Notifications — Mark All as Read (Closes ISS-11)

- PATCH /api/patient/notifications/read-all must be idempotent.

- If all notifications are already read, the endpoint must still return HTTP 200 OK.

- The response may include the number of notifications that were updated.

# 9. Audit Log Coverage (Closes ISS-12)

The following actions must always generate an audit log entry:

| **Action**         | **Resource Type** |
|--------------------|-------------------|
| Book Appointment   | appointment       |
| Cancel Appointment | appointment       |
| Update Profile     | profile           |
| Successful Login   | auth              |
| Logout             | auth              |
| Refresh Token      | auth              |

Each audit log entry must contain the following fields:

- patient_id

- action

- resource_id

- ip

- created_at

- user_agent (optional but recommended)

# 10. Additional Clarifications

## Profile Updates

- Only the phone number and address may be updated.

- Updating the CNIC is not allowed.

## Ownership Rule (Final)

- For every resource access, obtain patient_id from the JWT.

- Never trust a patient_id supplied by the client.

- If a resource does not exist or belongs to another patient, always return 404 Not Found.

## Controller Structure Recommendation

Although the architecture diagram groups some responsibilities, implement the following as separate controllers:

- DashboardController

- ProfileController

- AppointmentsController

- MedicalRecordsController

- PrescriptionsController

- NotificationsController

- AuthController

# Final Instruction for the Development Team

**Treat this V1.2 document as the source of truth for implementation.** Use the V1.0 architecture diagram and V1.1 documentation for routes and high-level flows. Use this V1.2 document for all business rules, response formats, and edge cases. No open decisions remain.
