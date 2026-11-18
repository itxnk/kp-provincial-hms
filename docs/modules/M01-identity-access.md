<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M01 — Identity, Authentication, Authorization and Tenancy

**Accountable owner: **Identity & Platform Security Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Provide one trusted identity and authorization foundation for all portals, staff deployments and hospital scopes. |
| In scope | Staff authentication; patient-portal authentication integration; account status; MFA; session freshness/revocation; Role/Permission catalogues; UserRoleAssignment; scope resolution; hospital route-to-tenant resolution; server-side authorization; tenant-scoped data access. |
| Out of scope / boundaries | Clinical patient identity matching (M03); clinical care decisions; hospital operating workflows; unrestricted patient-chart access for admins. |
| Actors | All staff roles; Patient Portal principal; guardian context; service principals; Provincial Super Admin for privileged assignments; Hospital Admin for delegated local staff deployments; identity/security services. |
| Screens / user surfaces | Staff login/MFA/recovery; patient OTP login; account/profile admin; role and permission assignment; staff deployment and transfer administration; active sessions/security events; access denied/session expired views. |
| Canonical data ownership | GlobalUser, UserCredential, Role, Permission, RolePermission, UserRoleAssignment, StaffDeployment, StaffSpecialtyQualification, OneTimeCodeChallenge; AuditEvent and SecurityAlert. |
| Primary workflow | Authenticate actor -> load current account/session version -> resolve requested route and scope -> load current role assignments -> verify active StaffDeployment where required -> check permission and resource relationship -> execute query/command -> audit outcome. Role/scope change triggers session invalidation or fresh policy evaluation. |
| Business rules / validations | MFA required for privileged roles. Patient CNIC/B-Form alone never authenticates. Province scope has no hospitalId; hospital scope must reference one hospital. Current assignment/deployment—not stale JWT role claims—is authoritative. Initial Super Admin one active appointment, controlled handover; Provincial Monitors two initially, Hospital Admin/Monitor one initial per hospital, all admin/monitor counts expandable. |
| Permissions / authorization | iam.account.authenticate; iam.role.assignment.manage; iam.permission.catalogue.manage; tenant.context.resolve; session.revoke; privileged actions require current scope and MFA. [PROPOSED permission identifiers; reconcile with Roles Matrix.]. |
| Commands / queries [PROPOSED] | [PROPOSED] authenticateStaff; verifyPatientOtp; getCurrentPrincipal; getActiveAssignments; assignRole; revokeRoleAssignment; deployStaff; transferStaff; revokeSessions. |
| Events [PROPOSED] | [PROPOSED] user.account.activated; role.assignment.changed; staff.deployment.changed; session.revoked; security.alert.created. |
| Failure / degraded behaviour | Invalid/expired session denies protected access. Unknown hospital slug returns 404. Stale or revoked assignment blocks server-side even if page was previously open. Identity-provider outage does not block emergency patient treatment (M03/M05 provisional path). |
| Acceptance / verification | [SOURCE] IAM-001..012. Verify MFA, scope validation, expandable role assignment, Super Admin delegation, Hospital Admin own-hospital isolation, DC/monitor denial, stale session revocation, and audit metadata. Negative tests against direct Server Action invocation and cross-tenant IDs. |
| Open decisions / owner | [TBD] Government SSO/password policy if later adopted; privileged Super Admin replacement authority; exact district-level role catalogue; patient OTP provider limits and expiry; exact permission code freeze. |
| SRS traceability | IAM-001..012; ORG-006; AUD-005; BR-005..006; NFR-SEC-001..007 |
