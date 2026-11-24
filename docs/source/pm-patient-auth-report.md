<!-- Text conversion of the project manager's "Development Review Report, Module 01 - Patient Registration & Login System" (PDF supplied 2026-11-15).
     BINDING DIRECTION from the project manager: follow strictly. Where this conflicts with other source documents, this file wins (D-47).
     Note: the report's "Module 01" is NOT the repo's M01 (Identity). In this repo it is called PA (Patient Auth). See docs/ROADMAP-PATIENT-AUTH.md. -->

Development Review Report
Module 01 – Patient Registration & Login System
Project: KP HealthConnect – Provincial Hospital Management System​
Module: Patient Registration, OTP Verification, Password Setup & Login​
Review Status: Changes Required Before Final Implementation​
Priority: High​
Scope: Phase 1 – No NADRA Integration




1. Purpose of This Review

This is the first module being developed for the KP HealthConnect system. Its purpose is to
establish a secure and reliable patient registration and authentication process that can
support a centralized, multi-hospital healthcare management system.

The existing design has a good foundation. The proposed workflow is acceptable, but some
database, security, and business-logic changes are required before implementation is
finalized.

The development team should use this report as the revised implementation direction.

2. Confirmed Module Scope

The following functionality is included in Module 01:

   1.​ Patient registration using CNIC.
   2.​ CNIC lookup and duplicate checking within the system database.
   3.​ Patient information collection.
   4.​ Phone number verification through OTP.
   5.​ Password creation after successful OTP verification.
   6.​ Patient login using CNIC and password.
   7.​ Patient login using OTP.
   8.​ Forgot password and password recovery.
   9.​ Session creation, validation, refresh and logout.
   10.​Authentication security, rate limiting and account protection.

Out of scope for this module:

   ●​   NADRA API integration or verification.
   ●​   Patient Dashboard features and functionality.
   ●​   Doctor, nurse and other staff registration.
   ●​   Administrator authentication and staff management.
   ●​ Hospital clinical workflows.

The Patient Dashboard will be a separate module. For this module, the responsibility is only
to ensure that its routes and APIs can be accessed after successful authentication.

3. Required Changes to the Existing Design

3.1 CNIC Lookup and Duplicate Checking

Current design: The patient enters their CNIC first. If the CNIC already exists, registration
stops.

Required changes:

   ●​ Validate the CNIC format as exactly 13 digits after removing spaces and dashes.
   ●​ Store the CNIC in encrypted form.
   ●​ Add a separate cnic_hash column using HMAC-SHA256 for secure lookup and
      duplicate detection.
   ●​ Apply a database-level UNIQUE constraint to cnic_hash.
   ●​ Use POST for CNIC lookup instead of GET, so the CNIC is not exposed in the URL.
   ●​ Apply rate limiting to lookup requests.
   ●​ Do not reveal sensitive patient information or unnecessarily disclose whether a CNIC
      exists.

Important existing-patient scenario:

A patient record may already exist because it was created by hospital staff or through
another hospital.

In that situation, the system should eventually support a secure account-claiming process
rather than simply treating every existing CNIC as an error.

For example:

   ●​ If an existing patient record has no portal credentials, allow a secure
      account-claiming process.
   ●​ Send OTP only to the phone number already associated with the existing record.
   ●​ Do not allow a user to claim an existing patient record merely by entering its CNIC
      and supplying a different phone number.
   ●​ If the registered phone number is unavailable or incorrect, provide a controlled
      hospital-assisted recovery process.

The account-claiming flow should be implemented only after its rules have been agreed
upon.

3.2 NADRA Integration – Excluded from Phase 1

NADRA integration is not available to the development team at this stage.

Therefore:
   ●​   Do not implement NADRA API calls.
   ●​   Do not make the registration process dependent on NADRA.
   ●​   Perform local CNIC format validation only.
   ●​   Perform duplicate checking against our own PostgreSQL database.
   ●​   Treat the entered CNIC as user-provided information, not NADRA-verified identity.
   ●​   Keep the architecture flexible enough to support a future NADRA integration.

Important: OTP verification confirms access to a phone number. It does not independently
prove ownership of a CNIC or establish the patient's legal identity.

3.3 Patient Phone Number

Current design: The phone column in PATIENTS is UNIQUE.

Required change: Remove the UNIQUE constraint from the patient phone number.

Reason:

   ●​ Family members may share one mobile number.
   ●​ Children may use a parent's phone number.
   ●​ A single phone number should not automatically prevent multiple patients from
      registering.

The phone number must still be validated and stored in a standardized format, preferably
+923XXXXXXXXX.

Phone ownership should be verified through OTP, but phone number uniqueness should not
be used as patient identity.

3.4 OTP Verification Security

Current design: OTP codes are stored in the otp_code column.

Required changes:

Never store OTP codes in plaintext.

The OTP_VERIFICATIONS table should include:

   ●​ id – UUID primary key.
   ●​ patient_id – Nullable foreign key where appropriate.
   ●​ phone – Destination phone number.
   ●​ otp_hash – Secure hash of the OTP.
   ●​ purpose – REGISTRATION, LOGIN or FORGOT_PASSWORD.
   ●​ attempts – Number of failed verification attempts.
   ●​ expires_at – OTP expiry timestamp.
   ●​ is_used – Whether the OTP has already been used.
   ●​ created_at – Creation timestamp.
   ●​ verified_at – Nullable verification timestamp.

Required behavior:

   ●​ OTP must contain exactly six digits.
   ●​ OTP expiry: 5 minutes.
   ●​ Maximum 3 incorrect attempts per OTP.
   ●​ Resend cooldown: 60 seconds.
   ●​ Maximum 3 OTP sends per hour per phone number, subject to approved
      configuration.
   ●​ An OTP must be usable only once.
   ●​ An OTP issued for registration must not be usable for login or password recovery.
   ●​ Invalidate previous OTPs when a replacement is issued.

Store a secure OTP hash and compare it during verification. Do not log OTP values.

3.5 Registration and Password Setup

The registration workflow should remain:

   1.​ Patient enters CNIC.
   2.​ Backend performs format validation and database lookup.
   3.​ If no existing record is found, the full registration form appears.
   4.​ Patient submits the registration details.
   5.​ Backend validates all submitted information.
   6.​ If valid, create a pending patient record.
   7.​ Send OTP to the provided phone number.
   8.​ Patient submits the OTP.
   9.​ Backend verifies the OTP.
   10.​Backend returns a short-lived, single-use setup token.
   11.​Patient creates and confirms a password.
   12.​Backend hashes the password using Argon2id.
   13.​Patient account becomes ACTIVE.
   14.​Patient is redirected to the login screen.

Important: The setup-password endpoint must require the setup token returned after
successful OTP verification. It must not accept an ordinary patient ID or trust a frontend-only
verification flag.

Registration must not automatically create an authenticated login session.

3.6 Patient Account Status

The current design uses only is_active = true/false.

Replace this with a status field:

status
Suggested values:

   ●​ PENDING – Registration started but not completed.
   ●​ ACTIVE – Registration and password setup completed.
   ●​ DISABLED – Account disabled by an authorized process.

Pending registrations that are abandoned should be cleaned up after 24 hours, subject to
the approved retention policy.

The backend must reject login attempts for accounts that are not ACTIVE.

3.7 Login and Account Lockout

The login process should support:

Option 1: CNIC + Password

   ●​   Patient enters CNIC and password.
   ●​   Backend checks account status and lockout status.
   ●​   Backend verifies the password using Argon2id.
   ●​   If credentials are correct, create an authenticated session.
   ●​   If credentials are incorrect, increment the failed-attempt counter.

Option 2: Login with OTP

   ●​ Patient enters CNIC.
   ●​ Backend sends OTP to the phone number already registered against the patient
      record.
   ●​ Patient verifies OTP.
   ●​ Backend creates an authenticated session.

Required security behavior:

   ●​ Five failed password attempts trigger a 15-minute lockout, subject to final security
      configuration.
   ●​ Apply rate limits by account and IP.
   ●​ Use generic error responses to avoid exposing whether a CNIC exists.
   ●​ Apply appropriate restrictions to OTP login as well.
   ●​ Do not allow disabled or pending accounts to authenticate.

Avoid implementing lockout in a way that allows an attacker to repeatedly lock another
patient's account without additional protections.

3.8 Forgot Password

The existing document includes password recovery, and this should remain part of Module
01.

Required flow:
   1.​ Patient enters CNIC and phone number.
   2.​ Backend checks the submitted information against the existing patient record.
   3.​ If matched, send OTP to the registered phone number.
   4.​ Use the same external response whether the information matches or not.
   5.​ Patient verifies OTP.
   6.​ Backend returns a short-lived, single-use password-reset token.
   7.​ Patient creates and confirms a new password.
   8.​ Backend saves the new Argon2id hash.
   9.​ Revoke existing sessions and refresh tokens.
   10.​Clear the applicable account lockout.

Password reset must not use the registration setup token interchangeably. Tokens should be
scoped to their purpose.

4. Revised Database Design

The development team should update the proposed schema as follows.

A. PATIENTS

     Field                     Requirement
id              UUID, Primary Key
cnic_encrypte
              Encrypted CNIC
d
cnic_hash     HMAC-SHA256, UNIQUE
full_name     Required
phone         Standardized Pakistani number, NOT UNIQUE
date_of_birth DATE
gender        Approved values
address       TEXT
status        PENDING / ACTIVE / DISABLED
created_at    Timestamp
updated_at    Timestamp

B. USER_CREDENTIALS

        Field              Requirement
id                    UUID, Primary Key
patient_id            Foreign Key, UNIQUE
password_hash         Argon2id hash
failed_login_attempts Integer, default 0
lock_until            Nullable timestamp
last_login            Nullable timestamp
created_at            Timestamp
updated_at            Timestamp

One patient should have no more than one patient login credential record in this module.
C. OTP_VERIFICATIONS

  Field                         Requirement
id          UUID, Primary Key
patient_id Nullable Foreign Key
phone       OTP destination
otp_hash Secure OTP hash
purpose REGISTRATION / LOGIN / FORGOT_PASSWORD
attempts Integer
expires_at Expiry timestamp
is_used Boolean
created_a
            Timestamp
t
verified_at Nullable timestamp

D. SESSION / REFRESH TOKEN MANAGEMENT

The team should also define how sessions and refresh tokens are stored and revoked.

If using refresh tokens, store only their secure hashes in the database. Implement rotation,
expiry and revocation.

The final session design must support:

   ●​   Login.
   ●​   Token refresh.
   ●​   Logout.
   ●​   Password reset session revocation.
   ●​   Revocation of compromised or expired sessions.

E. AUDIT_LOGS

Add an audit logging mechanism for important authentication events, such as:

   ●​   Registration started/completed.
   ●​   OTP verification success/failure.
   ●​   Password creation.
   ●​   Login success/failure.
   ●​   Account lockout.
   ●​   Password reset.
   ●​   Logout and session revocation.

Never write plaintext CNICs, passwords, OTPs or access tokens into audit logs.

5. Proposed API Endpoints

The existing proposed endpoints should be retained with the following security and
implementation requirements.
Method                Endpoint                                  Purpose
POST     /api/v1/patients/lookup             CNIC lookup
POST     /api/v1/patients/register           Create pending patient registration
                                             Verify registration OTP and issue setup
POST     /api/v1/otp/verify
                                             token
POST     /api/v1/otp/resend                  Resend OTP
POST     /api/v1/auth/set-password           Set initial password
POST     /api/v1/auth/login                  CNIC and password login
         /api/v1/auth/login/otp/req
POST                                         Request login OTP
         uest
         /api/v1/auth/login/otp/ver
POST                                         Verify login OTP
         ify
         /api/v1/auth/forgot-passwo
POST                                         Request password recovery
         rd
         /api/v1/auth/reset-passwor
POST                                         Reset password
         d
POST     /api/v1/auth/refresh                Refresh session
POST     /api/v1/auth/logout                 End session

All endpoints must use HTTPS and server-side validation.

The backend must enforce authorization and authentication. Frontend validation alone is not
sufficient.

6. Frontend Requirements

The frontend team should implement the following screens:

   1.​ Patient Registration – CNIC-first form.
   2.​ OTP Verification – Six-digit OTP entry and resend timer.
   3.​ Set Password – New password and confirmation.
   4.​ Patient Login – CNIC/password and OTP login options.
   5.​ Forgot Password – OTP-based password recovery.
   6.​ Password Reset – New password and confirmation.

Additional requirements:

   ●​   Display clear validation messages.
   ●​   Disable repeated submissions while a request is processing.
   ●​   Display OTP expiry and resend countdown.
   ●​   Never store passwords or OTPs in browser local storage.
   ●​   For web, use appropriately secured cookies for session handling.
   ●​   For React Native, use platform-secure storage for tokens.
   ●​   Do not rely only on frontend route protection.
7. Backend and Security Requirements

The backend team must ensure:

   ●​   Argon2id password hashing.
   ●​   Encrypted CNIC storage and keyed HMAC lookup.
   ●​   OTP hashing and purpose-specific verification.
   ●​   Rate limiting on lookup, registration, login and OTP endpoints.
   ●​   Account lockout and failed-attempt tracking.
   ●​   Single-use setup and reset tokens.
   ●​   Secure session and refresh-token management.
   ●​   Server-side validation of all incoming data.
   ●​   Generic responses for sensitive account lookup and recovery operations.
   ●​   HTTPS and restricted CORS.
   ●​   No sensitive data in application logs.
   ●​   Database constraints to prevent duplicate patient records.
   ●​   Transactions for registration and credential creation where appropriate.

For JWT-based sessions, use short-lived access tokens, refresh-token rotation and
revocation. Do not place CNIC, phone number, address or other unnecessary patient
information in JWT payloads.

8. Required Test Cases

The existing 18 test cases should be retained, with these additional scenarios:

                           Test                                 Expected Result
CNIC contains letters or invalid length               Registration rejected
Two simultaneous requests register the same CNIC Only one patient record created
                                                      Both can register if their CNICs are
Two patients share the same phone number
                                                      different
OTP is reused after successful verification           Rejected
OTP from another purpose is submitted                 Rejected
OTP exceeds maximum attempts                          OTP invalidated
Password setup without setup token                    Rejected
Expired setup token                                   Rejected
Existing patient tries to claim an account with a     Rejected or sent to controlled
different phone                                       recovery
Pending patient attempts login                        Rejected
Disabled patient attempts login                       Rejected
Password reset is completed                           Old sessions revoked
CNIC appears in application logs                      Must not happen
OTP appears in database as plaintext                  Must not happen
Patient tries to access protected API without a valid
                                                      Rejected
session

All existing test cases T1–T18 should also pass after the changes.
9. Implementation Priorities

Priority 1 – Must be completed before production-ready implementation

   ●​   Correct CNIC encryption and unique lookup.
   ●​   Remove phone uniqueness.
   ●​   Implement hashed OTP storage.
   ●​   Implement OTP attempt limits and expiry.
   ●​   Implement single-use setup/reset tokens.
   ●​   Correct registration validation order.
   ●​   Implement secure existing-patient handling.
   ●​   Implement account status management.
   ●​   Secure login and session management.

Priority 2 – Required supporting functionality

   ●​   Forgot password.
   ●​   OTP resend restrictions.
   ●​   Refresh-token rotation and logout.
   ●​   Audit logging.
   ●​   Pending registration cleanup.
   ●​   Consistent API error handling.

Priority 3 – Future enhancements

   ●​   NADRA integration, when authorized access becomes available.
   ●​   Guardian registration for children or patients without CNICs.
   ●​   Additional identity-verification methods.
   ●​   Integration with the wider hospital registration and clinical workflows.

10. Final Direction to the Development Team

The existing Patient Registration and Login workflow should be retained, but the changes
listed in this report must be incorporated into the implementation.

The team should not treat successful OTP verification as NADRA identity verification. For
this phase, CNIC validation and duplicate checking will be performed internally.

The patient record and patient login credentials must remain logically separate. A patient
record represents the individual in the healthcare system; credentials represent their ability
to authenticate to the patient-facing application.

This distinction is important for the future centralized system, where a patient may be
registered by hospital staff before creating their own online account.

Acceptance requirement: The module will be considered ready for review when the revised
database schema, frontend flow, backend APIs, security controls and test cases are
implemented and reviewed.
Please review these changes with the architecture and development teams before
finalizing the Module 01 implementation.
